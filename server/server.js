require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const WebSocket = require('ws');
const { setupWSConnection } = require('y-websocket/bin/utils');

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

  socket.on('disconnect', () => {
    // Clean up
  });
});

// Yjs WebSocket Server on /yjs (rewritten to /api/yjs for Vercel Functions).
const yWss = new WebSocket.Server({ noServer: true });
yWss.on('connection', (conn, req) => {
  setupWSConnection(conn, req);
});

// Handle HTTP Upgrade for Yjs WebSocket and Socket.io
server.on('upgrade', async (request, socket, head) => {
  const url = new URL(request.url, 'http://localhost');
  const yjsPath = isVercel ? '/api/yjs/' : '/yjs/';
  if (!url.pathname.startsWith(yjsPath)) return; // Socket.io handles its own upgrades.
  try {
    await initializeDatabase();
    const token = url.searchParams.get('token');
    const roomId = decodeURIComponent(url.pathname.slice(yjsPath.length));
    if (!token || !roomId) throw new Error('Missing room credentials');
    const appSession = await getSession(token);
    if (!appSession) throw new Error('Invalid session');
    const session = throwIfError(await getSupabase().from('session_requests')
      .select('from_user,to_user,status').eq('room_id', roomId).maybeSingle());
    if (!session || session.status !== 'accepted' || ![session.from_user, session.to_user].includes(appSession.user_id)) {
      throw new Error('Not a session participant');
    }
    yWss.handleUpgrade(request, socket, head, ws => yWss.emit('connection', ws, request));
  } catch {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
  }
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
    console.log(`[DevSwap Yjs WS] WebSocket live on ws://localhost:${PORT}/yjs`);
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
