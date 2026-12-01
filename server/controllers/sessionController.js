const { randomBytes } = require('crypto');
const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { updateStudentReputation } = require('../services/matchingService');

const roomId = () => `devswap-${randomBytes(10).toString('hex')}`;
const WEEKDAYS = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
function validateScheduledTime(value) {
  if (!value || typeof value !== 'object') return null;
  const { date, day, time } = value;
  const timezone = String(value.timezone || 'UTC');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !WEEKDAYS.has(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''))) return null;
  const [year, month, dayOfMonth] = date.split('-').map(Number);
  const checkDate = new Date(Date.UTC(year, month - 1, dayOfMonth));
  if (checkDate.getUTCFullYear() !== year || checkDate.getUTCMonth() !== month - 1 || checkDate.getUTCDate() !== dayOfMonth) return null;
  const actualDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(checkDate);
  if (day !== actualDay) return null;
  let localParts;
  try {
    localParts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date());
  } catch { return null; }
  const local = Object.fromEntries(localParts.map(part => [part.type, part.value]));
  const today = `${local.year}-${local.month}-${local.day}`;
  const currentTime = `${local.hour}:${local.minute}`;
  if (date < today || (date === today && time < currentTime)) return null;
  return { date, day, time, timezone };
}
const mapSession = (row, profiles = {}) => ({
  ...row, _id: row.id, fromUser: profiles[row.from_user] || row.from_user,
  toUser: profiles[row.to_user] || row.to_user,
  topicsOffered: row.topics_offered, topicsRequested: row.topics_requested,
  proposedTime: row.proposed_time, roomId: row.room_id,
  meetUrl: row.meet_url || '',
  sharedNotes: row.shared_notes, codeSnippet: row.code_snippet,
  completedAt: row.completed_at, createdAt: row.created_at
});

function validMeetUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && url.hostname === 'meet.google.com' && !url.username && !url.password
      ? url.toString() : '';
  } catch { return ''; }
}

async function addNotification(db, userId, type, title, message, data, io) {
  try {
    const notification = throwIfError(await db.from('notifications').insert({ user_id: userId, type, title, message, data }).select('*').single());
    io?.to(`user_${userId}`).emit('notification:new', notification);
    return notification;
  } catch (error) {
    // Do not turn a successfully persisted session change into a false failure.
    console.error('[Session notification]', error.message);
    return null;
  }
}

async function requestSession(req, res) {
  try {
    const db = getSupabase();
    const { toUserId, topicsOffered = [], topicsRequested = [], proposedTime, message = '' } = req.body;
    if (!toUserId || toUserId === req.user._id) return res.status(400).json({ message: 'Choose another student for the session' });
    const schedule = validateScheduledTime(proposedTime);
    if (!schedule) return res.status(400).json({ message: 'Choose a valid future date, time, and time zone' });
    const offered = Array.isArray(topicsOffered) ? topicsOffered.map(value => String(value).trim()).filter(Boolean).slice(0, 8) : [];
    const requested = Array.isArray(topicsRequested) ? topicsRequested.map(value => String(value).trim()).filter(Boolean).slice(0, 8) : [];
    if (!offered.length || !requested.length) return res.status(400).json({ message: 'Add one topic you can teach and one topic you want to learn' });
    const target = throwIfError(await db.from('profiles').select('id,name,role').eq('id', toUserId).maybeSingle());
    if (!target || target.role !== 'STUDENT') return res.status(404).json({ message: 'Student not found' });
    const targetProfile = throwIfError(await db.from('profiles').select('bio').eq('id', toUserId).single());
    const isSample = String(targetProfile.bio || '').startsWith('[DEVSWAP_SAMPLE]');
    const demoMode = Boolean(isSample && req.body.demoMode === true && process.env.NODE_ENV !== 'production');
    if (isSample && !demoMode) return res.status(409).json({ message: 'Sample profiles are for preview only. Invite a real student to schedule a live session.' });
    const existing = throwIfError(await db.from('session_requests').select('id').in('status', ['pending', 'accepted'])
      .or(`and(from_user.eq.${req.user._id},to_user.eq.${toUserId}),and(from_user.eq.${toUserId},to_user.eq.${req.user._id})`).limit(1));
    if (existing.length) return res.status(409).json({ message: 'You already have an active request with this student' });

    const topics = requested.map(value => value.slice(0, 80));
    const session = throwIfError(await db.from('session_requests').insert({
      from_user: req.user._id, to_user: toUserId,
      topics_offered: offered.map(value => value.slice(0, 80)),
      topics_requested: topics,
      proposed_time: schedule,
      status: demoMode ? 'accepted' : 'pending',
      message: String(message || `Hi ${target.name}, would you like to pair on ${topics.join(', ') || 'a coding topic'}?`).slice(0, 1000),
      room_id: roomId(),
      checklist: [
        { text: `Review ${topics[0] || 'core concepts'}`, completed: false },
        { text: 'Work through a problem together', completed: false },
        { text: 'Discuss edge cases and complexity', completed: false },
        { text: 'Share feedback and next steps', completed: false }
      ]
    }).select('*').single());
    if (!demoMode) await addNotification(db, toUserId, 'SESSION_REQUEST', 'New peer session request', `${req.user.name} invited you to a teaching session.`, { sessionId: session.id, fromUserId: req.user._id }, req.app.get('io'));
    return res.status(201).json({ message: demoMode ? 'Demo room is ready' : 'Session request sent', demoMode, session: mapSession(session) });
  } catch (error) {
    console.error('[RequestSession Error]', error.message);
    return res.status(500).json({ message: 'Failed to create session request' });
  }
}

async function respondSession(req, res) {
  try {
    const db = getSupabase();
    const { action, proposedTime } = req.body;
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.to_user !== req.user._id) return res.status(403).json({ message: 'Only the invited student can respond' });
    if (session.status !== 'pending') return res.status(409).json({ message: 'This request is no longer pending' });
    if (!['accept', 'decline', 'reschedule'].includes(action)) return res.status(400).json({ message: 'Choose accept, decline, or reschedule' });
    const schedule = action === 'reschedule' ? validateScheduledTime(proposedTime) : (proposedTime ? validateScheduledTime(proposedTime) : null);
    if ((action === 'reschedule' || proposedTime) && !schedule) return res.status(400).json({ message: 'Choose a valid date, time, and time zone' });
    const meetUrl = validMeetUrl(req.body.meetUrl);
    if (req.body.meetUrl && !meetUrl) return res.status(400).json({ message: 'Meeting links must be secure Google Meet links' });
    const updates = action === 'accept' ? { status: 'accepted', ...(schedule ? { proposed_time: schedule } : {}), ...(meetUrl ? { meet_url: meetUrl, calendar_event_id: String(req.body.calendarEventId || '').slice(0, 512) } : {}) }
      : action === 'decline' ? { status: 'declined' } : { proposed_time: schedule };
    const updated = throwIfError(await db.from('session_requests').update(updates).eq('id', session.id).select('*').single());
    if (action !== 'reschedule') {
      const title = action === 'accept' ? 'Session request accepted' : 'Session request declined';
      const message = action === 'accept' ? `${req.user.name} accepted your session request.` : `${req.user.name} is unavailable for this request.`;
      await addNotification(db, session.from_user, action === 'accept' ? 'SESSION_ACCEPTED' : 'SESSION_DECLINED', title, message, { sessionId: session.id, roomId: session.room_id }, req.app.get('io'));
    }
    const [from, to] = await Promise.all([db.from('profiles').select('*').eq('id', session.from_user).single(), db.from('profiles').select('*').eq('id', session.to_user).single()]);
    return res.json({ message: `Session ${action}ed`, session: mapSession(updated, { [session.from_user]: mapProfile(throwIfError(from)), [session.to_user]: mapProfile(throwIfError(to)) }) });
  } catch (error) {
    console.error('[RespondSession Error]', error.message);
    return res.status(500).json({ message: 'Failed to update session' });
  }
}

async function updateSessionMeeting(req, res) {
  try {
    const db = getSupabase();
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (![session.from_user, session.to_user].includes(req.user._id)) return res.status(403).json({ message: 'You are not a participant in this session' });
    if (session.status !== 'accepted') return res.status(409).json({ message: 'Create a Meet link after the session is accepted' });
    const meetUrl = validMeetUrl(req.body?.meetUrl);
    if (!meetUrl) return res.status(400).json({ message: 'Add a secure Google Meet link' });
    if (session.meet_url && session.meet_url !== meetUrl) return res.status(409).json({ message: 'A Google Meet link is already attached to this session' });
    const updated = throwIfError(await db.from('session_requests').update({
      meet_url: meetUrl,
      calendar_event_id: String(req.body?.calendarEventId || '').slice(0, 512)
    }).eq('id', session.id).select('*').single());
    const peerId = session.from_user === req.user._id ? session.to_user : session.from_user;
    await addNotification(db, peerId, 'SESSION_MEET_READY', 'Your Google Meet is ready', `${req.user.name} added a Google Meet link to your session.`, { sessionId: session.id, roomId: session.room_id }, req.app.get('io'));
    req.app.get('io')?.to(`room_${session.room_id}`).emit('session:meeting', { meetUrl });
    return res.json({ message: 'Google Meet link saved', session: mapSession(updated) });
  } catch (error) {
    console.error('[UpdateSessionMeeting Error]', error.message);
    return res.status(500).json({ message: 'Could not save the Google Meet link' });
  }
}

async function getMySessions(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('session_requests').select('*')
      .or(`from_user.eq.${req.user._id},to_user.eq.${req.user._id}`).order('created_at', { ascending: false }));
    const ids = [...new Set(rows.flatMap(row => [row.from_user, row.to_user]))];
    const profiles = ids.length ? throwIfError(await db.from('profiles').select('id,name,email,avatar,college,grad_year,badges,reputation').in('id', ids)) : [];
    const profileMap = Object.fromEntries(profiles.map(profile => [profile.id, mapProfile(profile)]));
    const sessions = rows.map(row => mapSession(row, profileMap));
    const participantId = value => typeof value === 'string' ? value : value?._id;
    return res.json({
      incoming: sessions.filter(s => participantId(s.to_user) === req.user._id && s.status === 'pending'),
      outgoing: sessions.filter(s => participantId(s.from_user) === req.user._id && s.status === 'pending'),
      upcoming: sessions.filter(s => s.status === 'accepted'),
      past: sessions.filter(s => ['completed', 'declined', 'cancelled'].includes(s.status))
    });
  } catch (error) {
    console.error('[GetMySessions Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch sessions' });
  }
}

async function getSessionById(req, res) {
  try {
    const db = getSupabase();
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (![session.from_user, session.to_user].includes(req.user._id)) return res.status(403).json({ message: 'You are not a participant in this session' });
    if (!['accepted', 'completed'].includes(session.status)) return res.status(409).json({ message: 'The session room opens after the request is accepted' });
    const profiles = throwIfError(await db.from('profiles').select('id,name,email,avatar,college,grad_year,badges,reputation,handles').in('id', [session.from_user, session.to_user]));
    return res.json(mapSession(session, Object.fromEntries(profiles.map(profile => [profile.id, mapProfile(profile)]))));
  } catch (error) {
    console.error('[GetSessionById Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch session' });
  }
}

async function updateRoomState(req, res) {
  try {
    const db = getSupabase();
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (![session.from_user, session.to_user].includes(req.user._id)) return res.status(403).json({ message: 'You are not a participant in this session' });
    if (session.status !== 'accepted') return res.status(409).json({ message: 'The shared room is available after the request is accepted' });
    const updates = {};
    if (req.body.checklist !== undefined) updates.checklist = Array.isArray(req.body.checklist) ? req.body.checklist.slice(0, 30) : [];
    if (req.body.sharedNotes !== undefined) updates.shared_notes = String(req.body.sharedNotes).slice(0, 20000);
    if (req.body.codeSnippet !== undefined) updates.code_snippet = req.body.codeSnippet;
    const updated = throwIfError(await db.from('session_requests').update(updates).eq('id', session.id).select('*').single());
    req.app.get('io')?.to(`room_${session.room_id}`).emit('room:updated', { checklist: updated.checklist, sharedNotes: updated.shared_notes, codeSnippet: updated.code_snippet });
    return res.json({ message: 'Room updated', session: mapSession(updated) });
  } catch (error) {
    console.error('[UpdateRoomState Error]', error.message);
    return res.status(500).json({ message: 'Failed to update room state' });
  }
}

async function completeSession(req, res) {
  try {
    const db = getSupabase();
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (![session.from_user, session.to_user].includes(req.user._id)) return res.status(403).json({ message: 'You are not a participant in this session' });
    if (session.status !== 'accepted') return res.status(409).json({ message: 'Only accepted sessions can be completed' });
    const completed = throwIfError(await db.from('session_requests').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', session.id).select('*').single());
    const [fromReputation, toReputation] = await Promise.all([session.from_user, session.to_user].map(updateStudentReputation));
    req.app.get('io')?.to(`room_${session.room_id}`).emit('session:ended', { sessionId: session.id });
    return res.json({ message: 'Session marked as completed', session: mapSession(completed), reputation: { [session.from_user]: fromReputation, [session.to_user]: toReputation } });
  } catch (error) {
    console.error('[CompleteSession Error]', error.message);
    return res.status(500).json({ message: 'Failed to complete session' });
  }
}

module.exports = { requestSession, respondSession, getMySessions, getSessionById, updateSessionMeeting, updateRoomState, completeSession };
