require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const { connectDB } = require('./config/db');
const { initSnapshotCron } = require('./services/cronService');
const { getSupabase, throwIfError } = require('./services/supabase');
const { getSession } = require('./services/googleAuth');

// Route imports
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const passportRoutes = require('./routes/passportRoutes');
const matchingRoutes = require('./routes/matchingRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const ratingRoutes = require('./routes/ratingRoutes');
const recruiterRoutes = require('./routes/recruiterRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const interviewRoutes = require('./routes/interviewRoutes');
const statsRoutes = require('./routes/statsRoutes');
const activityRoutes = require('./routes/activityRoutes');
const projectRoutes = require('./routes/projectRoutes');
const meetingRoutes = require('./routes/meetingRoutes');
const { socketRoom } = require('./controllers/meetingController');

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT) || 5001;
const isVercel = process.env.VERCEL === '1';
const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter(Boolean)
  .map(value => value.startsWith('http') ? new URL(value).origin : `https://${value}`);
const FRONTEND_URL = process.env.FRONTEND_URL || vercelOrigins[0] || 'http://127.0.0.1:5173';
const allowedOrigins = [...new Set([FRONTEND_URL, ...vercelOrigins])];
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}

let databaseReady;
function initializeDatabase() {
  if (!databaseReady) {
    databaseReady = connectDB().catch(error => {
      databaseReady = null;
      throw error;
    });
  }
  return databaseReady;
}

// Setup Security Headers
app.use(helmet({
  contentSecurityPolicy: false, // The app currently relies on third-party avatar and editor assets.
  crossOriginEmbedderPolicy: false
}));

// CORS Configuration
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '64kb', parameterLimit: 100 }));

// Vercel functions are invoked on demand, so initialize Supabase once per warm instance.
app.use((req, res, next) => {
  initializeDatabase().then(() => next()).catch(next);
});

// Global Rate Limiting: 250 requests per 15 minutes per IP
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 350,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests from this IP, please try again later.' }
});
app.use('/api/', limiter);

// Socket.io Real-time connection
const io = new Server(server, {
  path: isVercel ? '/api/socket.io' : '/socket.io',
  maxHttpBufferSize: 1e6,
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

io.use(async (socket, next) => {
  try {
    await initializeDatabase();
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    const session = await getSession(token);
    if (!session) return next(new Error('Session expired'));
    const profile = throwIfError(await getSupabase().from('profiles').select('id,name').eq('id', session.user_id).single());
    socket.data.user = { id: profile.id, name: profile.name };
    return next();
  } catch (error) {
    return next(new Error('Realtime service unavailable'));
  }
});

app.set('io', io);

io.on('connection', (socket) => {
  // Client joins personal notification room
  socket.on('join:user', (userId) => {
    if (userId === socket.data.user.id) socket.join(`user_${socket.data.user.id}`);
  });

  // Client joins live session room
  socket.on('join:room', async ({ roomId } = {}) => {
    if (!roomId) return;
    try {
      const session = throwIfError(await getSupabase().from('session_requests')
        .select('id,from_user,to_user,status').eq('room_id', roomId).maybeSingle());
      if (!session || session.status !== 'accepted' || ![session.from_user, session.to_user].includes(socket.data.user.id)) return;
      socket.join(`room_${roomId}`);
      socket.to(`room_${roomId}`).emit('peer:joined', { user: socket.data.user, timestamp: new Date() });
    } catch (error) {
      socket.emit('room:error', { message: 'Could not join this session room' });
    }
  });

  socket.on('leave:room', ({ roomId } = {}) => {
    if (roomId && socket.rooms.has(`room_${roomId}`)) {
      socket.leave(`room_${roomId}`);
      socket.to(`room_${roomId}`).emit('peer:left', { user: socket.data.user, timestamp: new Date() });
    }
  });

  socket.on('join:meeting', async ({ meetingId, meetingType } = {}) => {
    if (!meetingId || !['session', 'interview'].includes(meetingType)) return;
    try {
      const table = meetingType === 'session' ? 'session_requests' : 'recruiter_interviews';
      const record = throwIfError(await getSupabase().from(table).select('*').eq('id', meetingId).maybeSingle());
      if (!record || record.status !== 'accepted') return;
      const members = meetingType === 'session' ? [record.from_user, record.to_user] : [record.recruiter_id, record.student_id];
      if (!members.includes(socket.data.user.id)) return;
      socket.join(socketRoom(meetingType, meetingId));
    } catch {
      socket.emit('meeting:error', { message: 'Could not connect to meeting updates' });
    }
  });

  socket.on('leave:meeting', ({ meetingId, meetingType } = {}) => {
    if (!meetingId || !['session', 'interview'].includes(meetingType)) return;
    const room = socketRoom(meetingType, meetingId);
    if (socket.rooms.has(room)) socket.leave(room);
  });

  socket.on('meeting:collab', payload => {
    if (!payload || typeof payload !== 'object' || !['session', 'interview'].includes(payload.meetingType) || typeof payload.meetingId !== 'string') return;
    const room = socketRoom(payload.meetingType, payload.meetingId);
    if (!socket.rooms.has(room)) return;
    let size = 0;
    try { size = Buffer.byteLength(JSON.stringify(payload)); } catch { return; }
    if (size > 64000) return;
    const kind = payload.kind;
    if (kind === 'shared-notes' && typeof payload.value === 'string' && payload.value.length <= 20000) socket.to(room).emit('meeting:collab', { kind, value: payload.value });
    if (kind === 'code' && payload.value && typeof payload.value.code === 'string' && payload.value.code.length <= 50000 && typeof payload.value.language === 'string') socket.to(room).emit('meeting:collab', { kind, value: payload.value });
  });

  socket.on('disconnect', () => {
    // Clean up
  });
});

// API Routes Mounting
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/passport', passportRoutes);
app.use('/api/matches', matchingRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/recruiter', recruiterRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/meetings', meetingRoutes);

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'DevSwap API',
    message: 'The API is running. Open the DevSwap frontend to use the app.',
    frontend: FRONTEND_URL,
    health: '/api/health'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'DevSwap API',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Global Error]', err);
  res.status(err.status || 500).json({
    message: (err.status && err.status < 500) ? err.message : 'Internal server error'
  });
});

// Start Server
async function start() {
  await initializeDatabase();
  initSnapshotCron();

  server.listen(PORT, () => {
    console.log(`[DevSwap Server] Running on http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('[Startup Error]', error.message);
    process.exitCode = 1;
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });
}

module.exports = { app, server, io, initializeDatabase };
