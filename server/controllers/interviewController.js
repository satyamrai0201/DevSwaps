const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { persistCalendarMeeting, logMeetingAction } = require('../services/meetingWorkflowService');
const { getCalendarStatus } = require('../services/googleCalendarService');

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function validSchedule(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(String(value.date || '')) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value.time || ''))) return null;
  const [year, month, day] = value.date.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || WEEKDAYS[date.getUTCDay()] !== value.day) return null;
  const timezone = String(value.timezone || 'UTC');
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const today = `${parts.year}-${parts.month}-${parts.day}`;
    if (value.date < today || (value.date === today && value.time <= `${parts.hour}:${parts.minute}`)) return null;
  } catch { return null; }
  return { date: value.date, day: value.day, time: value.time, timezone };
}
async function notify(req, userId, type, title, message, interviewId) {
  try {
    const row = throwIfError(await getSupabase().from('notifications').insert({ user_id: userId, type, title, message, data: { interviewId } }).select('*').single());
    req.app.get('io')?.to(`user_${userId}`).emit('notification:new', row);
  } catch (error) { console.error('[Interview notification]', error.message); }
}

async function create(req, res) {
  try {
    const studentId = String(req.body.studentId || '');
    const proposedTime = validSchedule(req.body.proposedTime);
    if (!studentId || studentId === req.user._id || !proposedTime) return res.status(400).json({ message: 'Choose a student and valid future interview time' });
    if (!(await getCalendarStatus(req.user._id)).connected) return res.status(409).json({ code: 'GOOGLE_RECONNECT_REQUIRED', message: 'Connect Google Calendar before sending an interview invitation.' });
    const db = getSupabase();
    const student = throwIfError(await db.from('profiles').select('id,name,role,bio').eq('id', studentId).maybeSingle());
    if (!student || student.role !== 'STUDENT') return res.status(404).json({ message: 'Student not found' });
    if (String(student.bio || '').startsWith('[DEVSWAP_SAMPLE]')) return res.status(409).json({ message: 'Demo profiles cannot receive live interview requests' });
    const row = throwIfError(await db.from('recruiter_interviews').insert({ recruiter_id: req.user._id, organizer_id: req.user._id, student_id: studentId, proposed_time: proposedTime, status: 'requested', message: String(req.body.message || '').trim().slice(0, 1000) }).select('*').single());
    await notify(req, studentId, 'INTERVIEW_REQUEST', 'Interview invitation', `${req.user.company || req.user.name} invited you to an interview.`, row.id);
    return res.status(201).json({ interview: row, message: `Interview invitation sent to ${student.name}` });
  } catch (error) { console.error('[Interview create]', error.message); return res.status(500).json({ message: 'Could not send interview invitation' }); }
}

async function listRecruiter(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('recruiter_interviews').select('*').eq('recruiter_id', req.user._id).order('created_at', { ascending: false }).limit(100));
    const ids = [...new Set(rows.map(row => row.student_id))];
    const profiles = ids.length ? throwIfError(await db.from('profiles').select('id,name,avatar,college').in('id', ids)) : [];
    const mapped = new Map(profiles.map(profile => [profile.id, mapProfile(profile)]));
    return res.json({ interviews: rows.map(row => ({ ...row, _id: row.id, student: mapped.get(row.student_id) })) });
  } catch (error) { console.error('[Recruiter interviews]', error.message); return res.status(500).json({ message: 'Could not load interview invitations' }); }
}

async function listMine(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('recruiter_interviews').select('*').eq('student_id', req.user._id).order('created_at', { ascending: false }).limit(100));
    const ids = [...new Set(rows.map(row => row.recruiter_id))];
    const profiles = ids.length ? throwIfError(await db.from('profiles').select('id,name,email,avatar,company').in('id', ids)) : [];
    const mapped = new Map(profiles.map(profile => [profile.id, mapProfile(profile)]));
    return res.json({ interviews: rows.map(row => ({ ...row, _id: row.id, recruiter: mapped.get(row.recruiter_id) })) });
  } catch (error) { console.error('[Student interviews]', error.message); return res.status(500).json({ message: 'Could not load interview invitations' }); }
}

async function respond(req, res) {
  try {
    const db = getSupabase();
    const row = throwIfError(await db.from('recruiter_interviews').select('*').eq('id', req.params.id).maybeSingle());
    if (!row) return res.status(404).json({ message: 'Interview invitation not found' });
    const isRecruiter = row.recruiter_id === req.user._id;
    const isStudent = row.student_id === req.user._id;
    if (!isRecruiter && !isStudent) return res.status(403).json({ message: 'You are not part of this interview' });
    const action = String(req.body.action || '');
    const io = req.app.get('io');
    const otherId = isRecruiter ? row.student_id : row.recruiter_id;
    const acceptsCounter = row.status === 'rescheduled' && row.rescheduled_by !== req.user._id;
    if (action === 'reschedule') {
      if (!['requested','scheduled','rescheduled'].includes(row.status) || (row.status === 'requested' && !isStudent)) return res.status(409).json({ message: 'This invitation cannot be rescheduled now' });
      const schedule = validSchedule(req.body.proposedTime);
      if (!schedule) return res.status(400).json({ message: 'Choose a valid future date, time, and time zone' });
      const updated = throwIfError(await db.from('recruiter_interviews').update({ status: 'rescheduled', pending_time: schedule, rescheduled_by: req.user._id, updated_at: new Date().toISOString() }).eq('id', row.id).select('*').single());
      await logMeetingAction('interview', row.id, req.user._id, 'time_proposed', { time: schedule });
      await notify(req, otherId, 'INTERVIEW_RESCHEDULED', 'Interview time proposed', `${req.user.name} proposed a new interview time.`, row.id);
      return res.json({ interview: updated, message: 'New time proposed. The other person needs to confirm it.' });
    }
    if (action === 'accept') {
      const acceptsInitial = row.status === 'requested' && isStudent;
      if (!acceptsInitial && !acceptsCounter) return res.status(409).json({ message: 'There is no invitation or proposed time waiting for you' });
      const schedule = validSchedule(acceptsCounter ? row.pending_time : (req.body.proposedTime || row.proposed_time));
      if (!schedule) return res.status(400).json({ message: 'Choose a valid future date, time, and time zone' });
      let updated;
      try { updated = await persistCalendarMeeting({ type: 'interview', record: row, schedule, organizerId: row.recruiter_id, actorId: req.user._id, isReschedule: Boolean(acceptsCounter && row.calendar_event_id), io }); }
      catch (error) { return res.status(error.code === 'GOOGLE_RECONNECT_REQUIRED' ? 409 : 503).json({ code: error.code || 'CALENDAR_ERROR', message: error.message }); }
      await notify(req, otherId, 'INTERVIEW_SCHEDULED', 'Interview confirmed', `${req.user.name} confirmed the interview time.`, row.id);
      return res.json({ interview: updated, message: 'Interview confirmed and added to Google Calendar.' });
    }
    if (action !== 'decline') return res.status(400).json({ message: 'Choose accept, decline, or reschedule' });
    if (row.status === 'rescheduled' && !acceptsCounter) return res.status(409).json({ message: 'Only the other participant can decline this proposed time' });
    if (row.status !== 'requested' && row.status !== 'rescheduled') return res.status(409).json({ message: 'This interview can no longer be declined' });
    const nextStatus = row.status === 'rescheduled' ? (row.calendar_event_id ? 'scheduled' : 'requested') : 'declined';
    const updated = throwIfError(await db.from('recruiter_interviews').update({ status: nextStatus, pending_time: null, rescheduled_by: null, responded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id).select('*').single());
    await notify(req, otherId, 'INTERVIEW_DECLINED', nextStatus === 'declined' ? 'Interview declined' : 'Proposed time declined', `${req.user.name} declined the interview request or proposed time.`, row.id);
    return res.json({ interview: updated, message: nextStatus === 'declined' ? 'Interview invitation declined.' : 'Proposed time declined. The previous time remains scheduled.' });
  } catch (error) { console.error('[Interview respond]', error.message); return res.status(500).json({ message: 'Could not respond to interview invitation' }); }
}

module.exports = { create, listRecruiter, listMine, respond };
