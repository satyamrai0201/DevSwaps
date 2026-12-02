const { randomBytes } = require('crypto');
const { getSupabase, mapProfile, throwIfError } = require('./supabase');
const { createMeetEvent, updateMeetEvent, deleteMeetEvent } = require('./googleCalendarService');
const { enqueueEmail } = require('./emailService');

const tableFor = type => type === 'session' ? 'session_requests' : 'recruiter_interviews';
async function getParticipants(type, row) {
  const ids = type === 'session' ? [row.from_user, row.to_user] : [row.recruiter_id, row.student_id];
  const profiles = throwIfError(await getSupabase().from('profiles').select('id,name,email,avatar,college,company,role').in('id', ids));
  return { ids, profiles: Object.fromEntries(profiles.map(profile => [profile.id, mapProfile(profile)])) };
}
async function logMeetingAction(type, id, actorId, action, details = {}) {
  throwIfError(await getSupabase().from('meeting_activity').insert({ meeting_type: type, meeting_id: id, actor_id: actorId, action, details }));
}
async function persistCalendarMeeting({ type, record, schedule, organizerId, actorId, isReschedule = false, io }) {
  const db = getSupabase();
  const { ids, profiles } = await getParticipants(type, record);
  const table = tableFor(type);
  const title = type === 'session' ? `DevSwap peer session: ${(record.topics_requested || []).join(', ') || 'Learning session'}` : `DevSwap interview: ${record.message || 'Interview'}`;
  const description = `Scheduled in DevSwap.\n\n${type === 'session' ? 'Peer learning session' : 'Recruiter interview'}\nOpen details: ${process.env.FRONTEND_URL || 'https://devswaps.vercel.app'}/meeting/${record.id}`;
  const attendees = ids.filter(id => id !== organizerId).map(id => ({ email: profiles[id]?.email, name: profiles[id]?.name }));
  let event;
  if (isReschedule && record.calendar_event_id && record.organizer_id === organizerId) {
    const updated = await updateMeetEvent({ organizerId, eventId: record.calendar_event_id, schedule, attendees, summary: title, description });
    event = { eventId: updated.id, meetUrl: updated.hangoutLink || record.meet_url, htmlLink: updated.htmlLink || '' };
  } else {
    event = await createMeetEvent({ organizerId, schedule, attendees, summary: title, description });
  }
  const updated = throwIfError(await db.from(table).update({
    status: 'scheduled', proposed_time: schedule, pending_time: null, rescheduled_by: null,
    organizer_id: organizerId, meet_url: event.meetUrl, calendar_event_id: event.eventId,
    reminder_24_sent_at: null, reminder_1_sent_at: null,
    updated_at: new Date().toISOString()
  }).eq('id', record.id).select('*').single());
  if (isReschedule && record.calendar_event_id && record.organizer_id && record.organizer_id !== organizerId) {
    await deleteMeetEvent(record.organizer_id, record.calendar_event_id).catch(error => console.error('[Remove old calendar event]', error.message));
  }
  await logMeetingAction(type, record.id, actorId, isReschedule ? 'rescheduled' : 'scheduled', { time: schedule, meetUrl: event.meetUrl });
  if (type === 'interview') {
    const candidates = throwIfError(await db.from('hiring_candidates').select('id,stage').eq('recruiter_id', record.recruiter_id).eq('student_id', record.student_id));
    for (const candidate of candidates) {
      if (['shortlisted','contacted','sourced'].includes(candidate.stage)) {
        await db.from('hiring_candidates').update({ stage: 'interview_scheduled', updated_at: new Date().toISOString() }).eq('id', candidate.id);
        await db.from('hiring_activity').insert({ candidate_id: candidate.id, actor_id: actorId, action: 'interview_scheduled', details: { meetingId: record.id } });
      }
    }
  }
  for (const id of ids) {
    const person = profiles[id];
    if (!person?.email) continue;
    await enqueueEmail({ userId: id, recipientEmail: person.email, relatedType: type, relatedId: record.id,
      templateKey: isReschedule ? 'reschedule' : type === 'session' ? 'session_booked' : 'interview_invite',
      variables: { candidate_name: person.name, company: profiles[organizerId]?.company || profiles[organizerId]?.name || 'DevSwap', role: title, time: `${schedule.date} · ${schedule.time} (${schedule.timezone})`, meet_link: event.meetUrl },
      idempotencyKey: `${type}:${record.id}:${isReschedule ? 'rescheduled' : 'scheduled'}:${id}:${event.eventId}`
    }).catch(error => console.error('[Queue meeting email]', error.message));
  }
  io?.to(type === 'session' ? `room_${record.room_id}` : `meeting_interview_${record.id}`).emit('meeting:updated', { id: record.id, status: 'scheduled', meetUrl: event.meetUrl, proposedTime: schedule });
  return updated;
}

// A Meet URL is not an OAuth-free API: Google requires Calendar authorization.
// Use an unguessable Jitsi room when the organizer hasn't granted that scope.
async function persistFallbackMeeting({ type, record, schedule, organizerId, actorId, io }) {
  const db = getSupabase();
  const { ids, profiles } = await getParticipants(type, record);
  const meetUrl = `https://meet.jit.si/devswap-${randomBytes(16).toString('hex')}`;
  const updated = throwIfError(await db.from(tableFor(type)).update({
    status: 'scheduled', proposed_time: schedule, pending_time: null, rescheduled_by: null,
    organizer_id: organizerId, meet_url: meetUrl, calendar_event_id: null,
    reminder_24_sent_at: null, reminder_1_sent_at: null, updated_at: new Date().toISOString()
  }).eq('id', record.id).select('*').single());
  await logMeetingAction(type, record.id, actorId, 'scheduled', { time: schedule, meetUrl, provider: 'jitsi' });
  const title = type === 'session' ? `DevSwap peer session: ${(record.topics_requested || []).join(', ') || 'Learning session'}` : `DevSwap interview: ${record.message || 'Interview'}`;
  for (const id of ids) {
    const person = profiles[id];
    if (!person?.email || String(person.email).endsWith('@example.invalid')) continue;
    await enqueueEmail({ userId: id, recipientEmail: person.email, relatedType: type, relatedId: record.id,
      templateKey: type === 'session' ? 'session_booked' : 'interview_invite',
      variables: { candidate_name: person.name, company: profiles[organizerId]?.company || profiles[organizerId]?.name || 'DevSwap', role: title, time: `${schedule.date} · ${schedule.time} (${schedule.timezone})`, meet_link: meetUrl },
      idempotencyKey: `${type}:${record.id}:jitsi:${id}`
    }).catch(error => console.error('[Queue fallback meeting email]', error.message));
  }
  io?.to(type === 'session' ? `room_${record.room_id}` : `meeting_interview_${record.id}`).emit('meeting:updated', { id: record.id, status: 'scheduled', meetUrl, proposedTime: schedule });
  return updated;
}

module.exports = { tableFor, getParticipants, logMeetingAction, persistCalendarMeeting, persistFallbackMeeting };
