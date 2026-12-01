const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');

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
function safeMeetUrl(value) {
  try { const url = new URL(String(value || '')); return url.protocol === 'https:' && url.hostname === 'meet.google.com' ? url.toString() : ''; }
  catch { return ''; }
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
    const db = getSupabase();
    const student = throwIfError(await db.from('profiles').select('id,name,role,bio').eq('id', studentId).maybeSingle());
    if (!student || student.role !== 'STUDENT') return res.status(404).json({ message: 'Student not found' });
    if (String(student.bio || '').startsWith('[DEVSWAP_SAMPLE]')) return res.status(409).json({ message: 'Demo profiles cannot receive live interview requests' });
    const row = throwIfError(await db.from('recruiter_interviews').insert({ recruiter_id: req.user._id, student_id: studentId, proposed_time: proposedTime, message: String(req.body.message || '').trim().slice(0, 1000) }).select('*').single());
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
    if (row.student_id !== req.user._id) return res.status(403).json({ message: 'Only the invited student can respond' });
    if (row.status !== 'pending') return res.status(409).json({ message: 'This invitation has already been answered' });
    if (!['accept', 'decline'].includes(req.body.action)) return res.status(400).json({ message: 'Choose accept or decline' });
    const meetUrl = safeMeetUrl(req.body.meetUrl);
    if (req.body.meetUrl && !meetUrl) return res.status(400).json({ message: 'Meeting links must be secure Google Meet links' });
    const updated = throwIfError(await db.from('recruiter_interviews').update({ status: req.body.action === 'accept' ? 'accepted' : 'declined', ...(meetUrl ? { meet_url: meetUrl, calendar_event_id: String(req.body.calendarEventId || '').slice(0, 512) } : {}), responded_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id).select('*').single());
    const name = req.user.company || req.user.name;
    await notify(req, row.recruiter_id, req.body.action === 'accept' ? 'INTERVIEW_ACCEPTED' : 'INTERVIEW_DECLINED', `Interview ${req.body.action}ed`, `${req.user.name} ${req.body.action}ed your interview invitation.`, row.id);
    return res.json({ interview: updated, message: req.body.action === 'accept' ? `Interview with ${name} accepted` : 'Interview declined' });
  } catch (error) { console.error('[Interview respond]', error.message); return res.status(500).json({ message: 'Could not respond to interview invitation' }); }
}

module.exports = { create, listRecruiter, listMine, respond };
