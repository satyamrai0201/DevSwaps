const { randomBytes } = require('crypto');
const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { updateStudentReputation } = require('../services/matchingService');
const { persistCalendarMeeting, persistFallbackMeeting, logMeetingAction } = require('../services/meetingWorkflowService');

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
  meetUrl: row.meet_url || '', calendarEventId: row.calendar_event_id || '',
  organizerId: row.organizer_id || null, pendingTime: row.pending_time || null,
  rescheduledBy: row.rescheduled_by || null,
  sharedNotes: row.shared_notes, codeSnippet: row.meeting_code || row.code_snippet,
  completedAt: row.completed_at, createdAt: row.created_at
});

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
    if (isSample && process.env.DEMO_MODE !== 'true') return res.status(409).json({ message: 'Preview profiles are read-only. Invite a real student to schedule a live session.' });
    const existing = throwIfError(await db.from('session_requests').select('id').in('status', ['requested', 'scheduled', 'rescheduled', 'in_progress'])
      .or(`and(from_user.eq.${req.user._id},to_user.eq.${toUserId}),and(from_user.eq.${toUserId},to_user.eq.${req.user._id})`).limit(1));
    if (existing.length) return res.status(409).json({ message: 'You already have an active request with this student' });

    const topics = requested.map(value => value.slice(0, 80));
    const session = throwIfError(await db.from('session_requests').insert({
      from_user: req.user._id, to_user: toUserId,
      topics_offered: offered.map(value => value.slice(0, 80)),
      topics_requested: topics,
      proposed_time: schedule,
      status: 'requested',
      organizer_id: req.user._id,
      message: String(message || `Hi ${target.name}, would you like to pair on ${topics.join(', ') || 'a coding topic'}?`).slice(0, 1000),
      room_id: roomId()
    }).select('*').single());
    await addNotification(db, toUserId, 'SESSION_REQUEST', 'New peer session request', `${req.user.name} invited you to a teaching session.`, { sessionId: session.id, fromUserId: req.user._id }, req.app.get('io'));
    return res.status(201).json({ message: 'Session request sent', session: mapSession(session) });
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
    const participant = [session.from_user, session.to_user].includes(req.user._id);
    if (!participant) return res.status(403).json({ message: 'You are not part of this session' });
    if (!['accept', 'decline', 'reschedule'].includes(action)) return res.status(400).json({ message: 'Choose accept, decline, or reschedule' });
    const io = req.app.get('io');
    const isCounterAccept = session.status === 'rescheduled' && session.rescheduled_by !== req.user._id;
    if (action === 'reschedule') {
      if (!['requested','scheduled','rescheduled'].includes(session.status)) return res.status(409).json({ message: 'This session can no longer be rescheduled' });
      const isRequestRecipient = session.status === 'requested' && session.to_user === req.user._id;
      if (session.status === 'requested' && !isRequestRecipient) return res.status(403).json({ message: 'Only the invited student can counter-propose a time' });
      const schedule = validateScheduledTime(proposedTime);
      if (!schedule) return res.status(400).json({ message: 'Choose a valid future date, time, and time zone' });
      const updated = throwIfError(await db.from('session_requests').update({ status: 'rescheduled', pending_time: schedule, rescheduled_by: req.user._id, updated_at: new Date().toISOString() }).eq('id', session.id).select('*').single());
      await logMeetingAction('session', session.id, req.user._id, 'time_proposed', { time: schedule });
      const otherId = req.user._id === session.from_user ? session.to_user : session.from_user;
      await addNotification(db, otherId, 'SESSION_RESCHEDULED', 'New session time proposed', `${req.user.name} proposed a different session time.`, { sessionId: session.id }, io);
      return res.json({ message: 'New time proposed. The other person needs to confirm it.', session: mapSession(updated) });
    }
    if (action === 'accept') {
      const isInitialAccept = session.status === 'requested' && session.to_user === req.user._id;
      if (!isInitialAccept && !isCounterAccept) return res.status(409).json({ message: 'There is no request or proposed time waiting for your response' });
      const schedule = validateScheduledTime(isCounterAccept ? session.pending_time : (proposedTime || session.proposed_time));
      if (!schedule) return res.status(400).json({ message: 'Choose a valid future date, time, and time zone' });
      let updated;
      try { updated = await persistCalendarMeeting({ type: 'session', record: session, schedule, organizerId: session.from_user, actorId: req.user._id, isReschedule: Boolean(isCounterAccept && session.calendar_event_id), io }); }
      catch (error) {
        if (error.code === 'GOOGLE_RECONNECT_REQUIRED' && !session.calendar_event_id) {
          updated = await persistFallbackMeeting({ type: 'session', record: session, schedule, organizerId: session.from_user, actorId: req.user._id, io });
        } else return res.status(error.code === 'GOOGLE_RECONNECT_REQUIRED' ? 409 : 503).json({ code: error.code || 'CALENDAR_ERROR', message: error.message });
      }
      const otherId = req.user._id === session.from_user ? session.to_user : session.from_user;
      await addNotification(db, otherId, 'SESSION_SCHEDULED', 'Session confirmed', `${req.user.name} confirmed the session time.`, { sessionId: session.id, meetUrl: updated.meet_url }, io);
      return res.json({ message: updated.meet_url?.includes('meet.jit.si') ? 'Session confirmed with a meeting link.' : 'Session confirmed and added to Google Calendar.', session: mapSession(updated) });
    }
    if (session.status === 'rescheduled' && !isCounterAccept) return res.status(409).json({ message: 'Only the other participant can decline this proposed time' });
    if (session.status !== 'requested' && session.status !== 'rescheduled') return res.status(409).json({ message: 'This session can no longer be declined' });
    const nextStatus = session.status === 'rescheduled' ? (session.calendar_event_id ? 'scheduled' : 'requested') : 'declined';
    const updated = throwIfError(await db.from('session_requests').update({ status: nextStatus, pending_time: null, rescheduled_by: null, updated_at: new Date().toISOString() }).eq('id', session.id).select('*').single());
    const otherId = req.user._id === session.from_user ? session.to_user : session.from_user;
    const title = nextStatus === 'declined' ? 'Session request declined' : 'New time declined';
    await addNotification(db, otherId, 'SESSION_DECLINED', title, `${req.user.name} declined the session request or proposed time.`, { sessionId: session.id }, io);
    const [from, to] = await Promise.all([db.from('profiles').select('*').eq('id', session.from_user).single(), db.from('profiles').select('*').eq('id', session.to_user).single()]);
    return res.json({ message: `Session ${action}ed`, session: mapSession(updated, { [session.from_user]: mapProfile(throwIfError(from)), [session.to_user]: mapProfile(throwIfError(to)) }) });
  } catch (error) {
    console.error('[RespondSession Error]', error.message);
    return res.status(500).json({ message: 'Failed to update session' });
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
      incoming: sessions.filter(s => participantId(s.to_user) === req.user._id && (s.status === 'requested' || (s.status === 'rescheduled' && s.rescheduledBy !== req.user._id))),
      outgoing: sessions.filter(s => participantId(s.from_user) === req.user._id && (s.status === 'requested' || (s.status === 'rescheduled' && s.rescheduledBy !== req.user._id))),
      upcoming: sessions.filter(s => ['scheduled','in_progress','rescheduled'].includes(s.status)),
      past: sessions.filter(s => ['completed','declined','cancelled','no_show'].includes(s.status))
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
    if (!['scheduled', 'in_progress', 'completed', 'no_show'].includes(session.status)) return res.status(409).json({ message: 'Meeting details appear after the time is confirmed' });
    const profiles = throwIfError(await db.from('profiles').select('id,name,email,avatar,college,grad_year,badges,reputation,handles').in('id', [session.from_user, session.to_user]));
    return res.json(mapSession(session, Object.fromEntries(profiles.map(profile => [profile.id, mapProfile(profile)]))));
  } catch (error) {
    console.error('[GetSessionById Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch session' });
  }
}

async function completeSession(req, res) {
  try {
    const db = getSupabase();
    const session = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (![session.from_user, session.to_user].includes(req.user._id)) return res.status(403).json({ message: 'You are not a participant in this session' });
    if (!['scheduled','in_progress'].includes(session.status)) return res.status(409).json({ message: 'Only scheduled meetings can be completed' });
    const completed = throwIfError(await db.from('session_requests').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', session.id).select('*').single());
    const [fromReputation, toReputation] = await Promise.all([session.from_user, session.to_user].map(updateStudentReputation));
    req.app.get('io')?.to(`room_${session.room_id}`).emit('session:ended', { sessionId: session.id });
    return res.json({ message: 'Session marked as completed', session: mapSession(completed), reputation: { [session.from_user]: fromReputation, [session.to_user]: toReputation } });
  } catch (error) {
    console.error('[CompleteSession Error]', error.message);
    return res.status(500).json({ message: 'Failed to complete session' });
  }
}

module.exports = { requestSession, respondSession, getMySessions, getSessionById, completeSession };
