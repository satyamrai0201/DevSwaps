const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { scheduledWindow } = require('../services/meetingSchedule');
const { logMeetingAction } = require('../services/meetingWorkflowService');
const { deleteMeetEvent } = require('../services/googleCalendarService');
const { updateStudentReputation } = require('../services/matchingService');
const { enqueueEmail } = require('../services/emailService');

const tableFor = type => type === 'session' ? 'session_requests' : 'recruiter_interviews';
async function resolveMeeting(req) {
  const db = getSupabase(); let type = 'session';
  let record = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
  if (!record) { type = 'interview'; record = throwIfError(await db.from('recruiter_interviews').select('*').eq('id', req.params.id).maybeSingle()); }
  if (!record) return { error: 'Meeting not found', status: 404 };
  const ids = type === 'session' ? [record.from_user, record.to_user] : [record.recruiter_id, record.student_id];
  if (!ids.includes(req.user._id)) return { error: 'You are not invited to this meeting', status: 403 };
  const profiles = throwIfError(await db.from('profiles').select('id,name,email,avatar,college,company,role').in('id', ids));
  const byId = Object.fromEntries(profiles.map(p => [p.id, mapProfile(p)]));
  const peerId = ids.find(id => id !== req.user._id); const schedule = record.proposed_time || {};
  return { type, record, table: tableFor(type), ids, self: byId[req.user._id], peer: byId[peerId], schedule,
    title: type === 'session' ? (record.topics_requested || []).join(', ') || 'Peer learning session' : record.message || 'Recruiter interview' };
}
const errorResponse = (res, m) => m.error ? (res.status(m.status).json({ message: m.error }), true) : false;
async function meetingInfo(req, res) {
  try {
    const m = await resolveMeeting(req); if (errorResponse(res, m)) return;
    const db = getSupabase(); const [note, activity, emails] = await Promise.all([
      db.from('meeting_notes').select('content,updated_at').eq('meeting_type', m.type).eq('meeting_id', m.record.id).eq('user_id', req.user._id).maybeSingle(),
      db.from('meeting_activity').select('id,action,details,created_at,actor_id').eq('meeting_type', m.type).eq('meeting_id', m.record.id).order('created_at', { ascending: true }),
      db.from('email_outbox').select('id,template_key,status,created_at,sent_at').eq('related_type',m.type).eq('related_id',m.record.id).order('created_at',{ascending:true})
    ]);
    const window = scheduledWindow(m.schedule);
    res.json({ id: m.record.id, type: m.type, status: m.record.status, title: m.title, schedule: m.schedule,
      meetUrl: m.record.meet_url || '', pendingTime: m.record.pending_time || null, rescheduledBy: m.record.rescheduled_by || null, startsAt: window.startAt,
      expiresAt: window.expiresAt, organizerId: m.record.organizer_id || (m.type === 'interview' ? m.record.recruiter_id : null),
      self: { id: m.self?.id, name: m.self?.name, role: m.self?.role }, peer: { id: m.peer?.id, name: m.peer?.name, college: m.peer?.college, company: m.peer?.company },
      requesterId: m.type === 'session' ? m.record.from_user : m.record.recruiter_id,
      recipientId: m.type === 'session' ? m.record.to_user : m.record.student_id,
      notes: note.data?.content || '', activity: [...(activity.data||[]),...(emails.data||[]).map(x=>({...x,action:`email_${x.status}`,details:{template:x.template_key}}))].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)) });
  } catch (e) { console.error('[Meeting info]', e.message); res.status(500).json({ message: 'Could not load this meeting' }); }
}
async function saveNotes(req, res) {
  try { const m = await resolveMeeting(req); if (errorResponse(res, m)) return;
    const content = String(req.body.content || '').slice(0, 12000);
    const note = throwIfError(await getSupabase().from('meeting_notes').upsert({ meeting_type: m.type, meeting_id: m.record.id, user_id: req.user._id, content, updated_at: new Date().toISOString() }, { onConflict: 'meeting_type,meeting_id,user_id' }).select('content,updated_at').single());
    res.json({ note });
  } catch (e) { console.error('[Meeting notes]', e.message); res.status(500).json({ message: 'Could not save notes' }); }
}
async function updateStatus(req, res) {
  try {
    const m = await resolveMeeting(req); if (errorResponse(res, m)) return;
    const action = String(req.body.action || ''); const current = m.record.status; const db = getSupabase(); let status;
    if (action === 'cancel') { if (!['requested','scheduled','rescheduled'].includes(current)) return res.status(409).json({ message: 'This meeting can no longer be cancelled' }); status = 'cancelled'; }
    else if (action === 'start') { if (current !== 'scheduled' || Date.now() < scheduledWindow(m.schedule).startAt - 10 * 60 * 1000) return res.status(409).json({ message: 'This meeting is not ready to start yet' }); status = 'in_progress'; }
    else if (action === 'complete') { if (!['scheduled','in_progress'].includes(current) || Date.now() < scheduledWindow(m.schedule).startAt) return res.status(409).json({ message: 'This meeting can be completed after its scheduled start' }); status = 'completed'; }
    else if (action === 'no_show') { if (current !== 'scheduled' || Date.now() < scheduledWindow(m.schedule).expiresAt) return res.status(409).json({ message: 'Mark no-show after the scheduled meeting window ends' }); status = 'no_show'; }
    else return res.status(400).json({ message: 'Choose cancel, start, complete, or no-show' });
    if (action === 'complete' && m.type === 'interview' && m.self.role !== 'RECRUITER') return res.status(403).json({ message: 'Only the recruiter can complete this interview' });
    if (action === 'start' && !m.record.meet_url) return res.status(409).json({ message: 'No Meet link is attached to this meeting yet' });
    let calendarWarning='';
    if (action === 'cancel' && m.record.calendar_event_id && m.record.organizer_id) await deleteMeetEvent(m.record.organizer_id, m.record.calendar_event_id).catch(e => {console.warn('[Calendar cancel]', e.message);calendarWarning='Meeting cancelled in DevSwap, but Google Calendar could not remove its event. Reconnect Google Calendar and remove the old event manually.';});
    const updated = throwIfError(await db.from(m.table).update({ status, updated_at: new Date().toISOString() }).eq('id', m.record.id).select('*').single());
    await logMeetingAction(m.type, m.record.id, req.user._id, action, {});
    if (status === 'completed' && m.type === 'session') await Promise.all(m.ids.map(updateStudentReputation));
    if (status === 'completed' && m.type === 'interview') {
      const candidates=throwIfError(await db.from('hiring_candidates').select('id,stage').eq('recruiter_id',m.record.recruiter_id).eq('student_id',m.record.student_id));
      const outcome=['interviewed','offer','rejected'].includes(req.body.outcome)?req.body.outcome:'interviewed';const feedback=String(req.body.feedback||'').slice(0,3000);
      for(const c of candidates){if(!['hired','rejected'].includes(c.stage)){const record=throwIfError(await db.from('hiring_candidates').select('notes,role_id').eq('id',c.id).single());const notes=feedback?`${record.notes||''}${record.notes?'\n\n':''}Interview (${new Date().toISOString().slice(0,10)}): ${feedback}`:record.notes;await db.from('hiring_candidates').update({stage:outcome,notes,updated_at:new Date().toISOString()}).eq('id',c.id);if(record.role_id){const applicationStatus={interviewed:'interview',offer:'offer',rejected:'rejected'}[outcome];await db.from('role_applications').update({status:applicationStatus,updated_at:new Date().toISOString()}).eq('role_id',record.role_id).eq('student_id',m.record.student_id);}await db.from('hiring_activity').insert({candidate_id:c.id,actor_id:req.user._id,action:'interview_completed',details:{meetingId:m.record.id,outcome,feedback}});}}
    }
    if (status === 'cancelled' || status === 'completed') {
      for(const userId of m.ids){const person=m.self.id===userId?m.self:m.peer; if(!person?.email)continue;
        await enqueueEmail({userId,recipientEmail:person.email,relatedType:m.type,relatedId:m.record.id,templateKey:status==='completed'?'feedback_request':'cancellation',variables:{candidate_name:person.name,role:m.title,status,time:`${m.schedule.date||''} ${m.schedule.time||''} ${m.schedule.timezone||''}`,meet_link:m.record.meet_url||''},idempotencyKey:`${m.type}:${m.record.id}:${status}:${userId}`,respectUnsubscribe:true}).catch(e=>console.warn('[Meeting email]',e.message));}
    }
    res.json({ meeting: updated, status, meetUrl: updated.meet_url, calendarWarning });
  } catch (e) { console.error('[Meeting status]', e.message); res.status(500).json({ message: 'Could not update meeting status' }); }
}
const escapeIcs = value => String(value || '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n');
async function downloadIcs(req, res) {
  try { const m = await resolveMeeting(req); if (errorResponse(res, m)) return;
    const d = m.schedule; const [y,mo,day]=d.date.split('-').map(Number);const [hour,minute]=d.time.split(':').map(Number);const end=new Date(Date.UTC(y,mo-1,day,hour,minute+60));const local=x=>`${x.getUTCFullYear()}${String(x.getUTCMonth()+1).padStart(2,'0')}${String(x.getUTCDate()).padStart(2,'0')}T${String(x.getUTCHours()).padStart(2,'0')}${String(x.getUTCMinutes()).padStart(2,'0')}00`;const stamp=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const organizer=m.ids.includes(m.record.organizer_id)?(m.record.organizer_id===m.self.id?m.self:m.peer):m.self;
    const attendees=[m.self,m.peer].filter(person=>person?.email).map(person=>`ATTENDEE;CN=${escapeIcs(person.name)};ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${person.email}`);
    const text = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DevSwap//Meetings//EN','BEGIN:VEVENT',`UID:${m.record.id}@devswap`,`DTSTAMP:${stamp(new Date())}`,`DTSTART;TZID=${escapeIcs(d.timezone||'UTC')}:${local(new Date(Date.UTC(y,mo-1,day,hour,minute)))}`,`DTEND;TZID=${escapeIcs(d.timezone||'UTC')}:${local(end)}`,organizer?.email?`ORGANIZER;CN=${escapeIcs(organizer.name)}:mailto:${organizer.email}`:'',...attendees,`SUMMARY:${escapeIcs(m.title)}`,`DESCRIPTION:${escapeIcs(m.record.meet_url || '')}`,m.record.meet_url ? `URL:${m.record.meet_url}` : '',`END:VEVENT`,'END:VCALENDAR'].filter(Boolean).join('\r\n');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="devswap-${m.record.id}.ics"`); res.send(text);
  } catch (e) { console.error('[Meeting ICS]', e.message); res.status(500).json({ message: 'Could not create calendar file' }); }
}
module.exports = { resolveMeeting, meetingInfo, saveNotes, updateStatus, downloadIcs };
