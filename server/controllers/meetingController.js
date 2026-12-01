const axios = require('axios');
const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { createDailyRoom, createDailyToken, deleteDailyRoom, scheduledWindow } = require('../services/dailyMeetings');
const { updateStudentReputation } = require('../services/matchingService');

const CODE_LANGUAGES = ['javascript', 'typescript', 'python', 'java', 'cpp', 'c', 'go', 'sql', 'plaintext'];
const tableFor = type => type === 'session' ? 'session_requests' : 'recruiter_interviews';
const socketRoom = (type, id) => `meeting_${type}_${id}`;

async function resolveMeeting(req, { allowEnded = true } = {}) {
  const db = getSupabase();
  let type = 'session';
  let record = throwIfError(await db.from('session_requests').select('*').eq('id', req.params.id).maybeSingle());
  if (!record) {
    type = 'interview';
    record = throwIfError(await db.from('recruiter_interviews').select('*').eq('id', req.params.id).maybeSingle());
  }
  if (!record) return { error: 'Meeting not found', status: 404 };
  const participantIds = type === 'session'
    ? [record.from_user, record.to_user]
    : [record.recruiter_id, record.student_id];
  if (!participantIds.includes(req.user._id)) return { error: 'You are not invited to this meeting', status: 403 };
  if (!['accepted', 'completed'].includes(record.status) || (!allowEnded && record.status !== 'accepted')) {
    return { error: record.status === 'cancelled' ? 'This meeting was cancelled' : 'This meeting is not active', status: 409 };
  }

  const profiles = throwIfError(await db.from('profiles').select('id,name,email,avatar,college,company,role').in('id', participantIds));
  const byId = Object.fromEntries(profiles.map(profile => [profile.id, mapProfile(profile)]));
  const self = byId[req.user._id];
  const peerId = participantIds.find(id => id !== req.user._id);
  const peer = byId[peerId];
  const schedule = record.proposed_time || {};
  const meetingTitle = type === 'session'
    ? (record.topics_requested || []).join(', ') || 'Peer learning session'
    : record.message || 'Recruiter interview';
  const expiresAt = record.meeting_expires_at ? new Date(record.meeting_expires_at).getTime() : scheduledWindow(schedule).expiresAt;
  return {
    type, record, table: tableFor(type), room: socketRoom(type, record.id),
    participantIds, self, peer, schedule, meetingTitle, expiresAt,
    callRole: type === 'interview' && self.role === 'RECRUITER' ? 'host' : 'participant'
  };
}

function sendResolutionError(res, result) {
  if (result.error) return res.status(result.status).json({ message: result.error });
  return false;
}

async function meetingInfo(req, res) {
  try {
    const meeting = await resolveMeeting(req);
    if (sendResolutionError(res, meeting)) return;
    const db = getSupabase();
    const note = throwIfError(await db.from('meeting_notes').select('content,updated_at')
      .eq('meeting_type', meeting.type).eq('meeting_id', meeting.record.id).eq('user_id', req.user._id).maybeSingle());
    const messages = throwIfError(await db.from('meeting_messages').select('id,user_id,user_name,body,created_at')
      .eq('meeting_type', meeting.type).eq('meeting_id', meeting.record.id).order('created_at', { ascending: false }).limit(100));
    const window = scheduledWindow(meeting.schedule);
    return res.json({
      id: meeting.record.id,
      type: meeting.type,
      collaborationId: meeting.type === 'session' ? meeting.record.room_id : meeting.record.id,
      status: meeting.record.status,
      title: meeting.meetingTitle,
      prompt: meeting.record.interview_prompt || '',
      schedule: meeting.schedule,
      roomName: meeting.record.daily_room_name || null,
      expiresAt: meeting.expiresAt,
      startsAt: window.startAt,
      self: { id: meeting.self.id, name: meeting.self.name, avatar: meeting.self.avatar, role: meeting.self.role },
      peer: { id: meeting.peer.id, name: meeting.peer.name, avatar: meeting.peer.avatar, college: meeting.peer.college, company: meeting.peer.company, role: meeting.peer.role },
      sharedNotes: meeting.record.shared_notes || '',
      personalNotes: note?.content || '',
      code: meeting.record.meeting_code || meeting.record.code_snippet || { language: 'javascript', code: '' },
      chat: messages.reverse()
    });
  } catch (error) {
    console.error('[Meeting info]', error.message);
    return res.status(500).json({ message: 'Could not load the meeting room' });
  }
}

async function meetingToken(req, res) {
  try {
    const meeting = await resolveMeeting(req, { allowEnded: false });
    if (sendResolutionError(res, meeting)) return;
    if (meeting.expiresAt <= Date.now()) return res.status(410).json({ message: 'This meeting window has ended' });
    const window = scheduledWindow(meeting.schedule);
    const joinOpensAt = window.startAt - 10 * 60 * 1000;
    if (Date.now() < joinOpensAt) return res.status(409).json({ message: 'The meeting room opens 10 minutes before its scheduled time', startsAt: window.startAt });
    let roomName = meeting.record.daily_room_name;
    let roomUrl = meeting.record.daily_room_url;
    let expiresAt = meeting.expiresAt;
    if (!roomName || expiresAt <= Date.now()) {
      const room = await createDailyRoom(meeting.type, meeting.record);
      roomName = room.roomName;
      roomUrl = room.roomUrl;
      expiresAt = room.expiresAt;
    }
    const token = await createDailyToken(roomName, { id: meeting.self.id, name: meeting.self.name }, meeting.callRole, expiresAt);
    if (!roomUrl) throw new Error('Daily room URL is missing. Recreate the meeting room.');
    return res.json({ roomUrl, roomName, token, expiresAt });
  } catch (error) {
    console.error('[Meeting token]', error.message);
    return res.status(503).json({ message: error.message || 'Could not prepare the private meeting room' });
  }
}

async function saveState(req, res) {
  try {
    const meeting = await resolveMeeting(req, { allowEnded: false });
    if (sendResolutionError(res, meeting)) return;
    const updates = {};
    if (req.body.sharedNotes !== undefined) updates.shared_notes = String(req.body.sharedNotes).slice(0, 20000);
    if (req.body.code !== undefined) {
      const code = String(req.body.code.code || '');
      const language = String(req.body.code.language || 'javascript');
      if (!CODE_LANGUAGES.includes(language) || code.length > 50000) return res.status(400).json({ message: 'Choose a supported language and keep code under 50 KB' });
      updates.meeting_code = { language, code };
    }
    if (req.body.prompt !== undefined) {
      if (meeting.type !== 'interview' || meeting.self.role !== 'RECRUITER') return res.status(403).json({ message: 'Only the recruiter can edit the interview prompt' });
      updates.interview_prompt = String(req.body.prompt).slice(0, 5000);
    }
    if (!Object.keys(updates).length) return res.status(400).json({ message: 'No meeting changes provided' });
    const updated = throwIfError(await getSupabase().from(meeting.table).update(updates).eq('id', meeting.record.id).select('*').single());
    const io = req.app.get('io');
    if (updates.shared_notes !== undefined) io?.to(meeting.room).emit('meeting:shared-notes', { sharedNotes: updated.shared_notes });
    if (updates.meeting_code !== undefined) io?.to(meeting.room).emit('meeting:code-state', { code: updated.meeting_code });
    if (updates.interview_prompt !== undefined) io?.to(meeting.room).emit('meeting:prompt', { prompt: updated.interview_prompt });
    return res.json({ message: 'Meeting changes saved', sharedNotes: updated.shared_notes, code: updated.meeting_code, prompt: updated.interview_prompt });
  } catch (error) {
    console.error('[Meeting state]', error.message);
    return res.status(500).json({ message: 'Could not save meeting changes' });
  }
}

async function savePersonalNotes(req, res) {
  try {
    const meeting = await resolveMeeting(req);
    if (sendResolutionError(res, meeting)) return;
    const content = String(req.body.content || '').slice(0, 20000);
    const saved = throwIfError(await getSupabase().from('meeting_notes').upsert({
      meeting_type: meeting.type, meeting_id: meeting.record.id, user_id: req.user._id, content, updated_at: new Date().toISOString()
    }, { onConflict: 'meeting_type,meeting_id,user_id' }).select('content,updated_at').single());
    return res.json({ note: saved });
  } catch (error) {
    console.error('[Meeting personal notes]', error.message);
    return res.status(500).json({ message: 'Could not save your private notes' });
  }
}

async function listMessages(req, res) {
  try {
    const meeting = await resolveMeeting(req);
    if (sendResolutionError(res, meeting)) return;
    const messages = throwIfError(await getSupabase().from('meeting_messages').select('id,user_id,user_name,body,created_at')
      .eq('meeting_type', meeting.type).eq('meeting_id', meeting.record.id).order('created_at', { ascending: true }).limit(100));
    return res.json({ messages });
  } catch (error) {
    console.error('[Meeting messages]', error.message);
    return res.status(500).json({ message: 'Could not load meeting chat' });
  }
}

async function sendMessage(req, res) {
  try {
    const meeting = await resolveMeeting(req, { allowEnded: false });
    if (sendResolutionError(res, meeting)) return;
    const body = String(req.body.body || '').trim().slice(0, 2000);
    if (!body) return res.status(400).json({ message: 'Write a message first' });
    const message = throwIfError(await getSupabase().from('meeting_messages').insert({
      meeting_type: meeting.type, meeting_id: meeting.record.id, user_id: req.user._id, user_name: meeting.self.name, body
    }).select('id,user_id,user_name,body,created_at').single());
    req.app.get('io')?.to(meeting.room).emit('meeting:message', message);
    return res.status(201).json({ message });
  } catch (error) {
    console.error('[Meeting send message]', error.message);
    return res.status(500).json({ message: 'Could not send this message' });
  }
}

async function runCode(req, res) {
  try {
    const meeting = await resolveMeeting(req, { allowEnded: false });
    if (sendResolutionError(res, meeting)) return;
    const { code, language, stdin = '' } = req.body;
    if (typeof code !== 'string' || !code.trim() || code.length > 20000) return res.status(400).json({ message: 'Enter code under 20 KB to run' });
    if (typeof stdin !== 'string' || stdin.length > 10000) return res.status(400).json({ message: 'Input must be under 10 KB' });
    if (!CODE_LANGUAGES.includes(language) || language === 'plaintext') return res.status(400).json({ message: 'This language is not executable' });
    const endpoint = String(process.env.JUDGE0_API_URL || 'https://ce.judge0.com').replace(/\/$/, '');

    const languagesResponse = await axios.get(`${endpoint}/languages`, {
      timeout: 6000,
      ...(process.env.JUDGE0_API_KEY ? { headers: { 'X-Auth-Token': process.env.JUDGE0_API_KEY } } : {})
    });
    const patterns = {
      javascript: /^javascript\s*\(node/i,
      typescript: /^typescript\s*\(/i,
      python: /^python\s*\(3/i,
      java: /^java\s*\(openjdk/i,
      cpp: /^c\+\+\s*\(gcc/i,
      c: /^c\s*\(gcc/i,
      go: /^go\s*\(/i,
      sql: /sqlite/i
    };
    const runtime = (languagesResponse.data || []).find(item => patterns[language]?.test(item.name || ''));
    if (!runtime) return res.status(503).json({ message: `The configured runner does not offer ${language} right now` });
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.JUDGE0_API_KEY) headers['X-Auth-Token'] = process.env.JUDGE0_API_KEY;
    const execution = await axios.post(`${endpoint}/submissions?base64_encoded=false&wait=true`, {
      source_code: code,
      language_id: runtime.id,
      stdin,
      cpu_time_limit: 3,
      cpu_extra_time: 1,
      wall_time_limit: 8,
      memory_limit: 128000,
      enable_network: false
    }, { headers, timeout: 12000, maxContentLength: 1e6, maxBodyLength: 30000 });

    const output = execution.data || {};
    const codeState = { language, code };
    throwIfError(await getSupabase().from(meeting.table).update({ meeting_code: codeState }).eq('id', meeting.record.id));
    req.app.get('io')?.to(meeting.room).emit('meeting:code-state', { code: codeState });
    return res.json({
      stdout: output.stdout || '',
      stderr: output.stderr || output.compile_output || '',
      runtime: output.time || null,
      status: output.status?.description || 'Finished'
    });
  } catch (error) {
    const status = error.response?.status;
    const timedOut = error.code === 'ECONNABORTED';
    console.error('[Meeting code runner]', error.message);
    return res.status(status === 429 ? 429 : timedOut ? 504 : 502).json({ message: status === 429 ? 'The code runner is busy. Wait a moment and try again.' : timedOut ? 'Execution timed out. Check for an infinite loop and try again.' : 'The code runner is temporarily unavailable.' });
  }
}

async function finishMeeting(req, res) {
  try {
    const meeting = await resolveMeeting(req, { allowEnded: false });
    if (sendResolutionError(res, meeting)) return;
    if (meeting.type === 'session') {
      if (req.body.endForEveryone) {
        const session = meeting.record;
        const completed = throwIfError(await getSupabase().from('session_requests').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', session.id).eq('status', 'accepted').select('id').maybeSingle());
        if (!completed) return res.status(409).json({ message: 'This session has already ended' });
        const reputation = await Promise.all([session.from_user, session.to_user].map(updateStudentReputation));
        try { await deleteDailyRoom(session.daily_room_name); }
        catch (error) { console.error('[End Daily room]', error.message); }
        req.app.get('io')?.to(`room_${session.room_id}`).emit('session:ended', { sessionId: session.id });
        req.app.get('io')?.to(meeting.room).emit('meeting:ended', { status: 'completed' });
        return res.json({ message: 'Session ended', completed: true, reputation: { [session.from_user]: reputation[0], [session.to_user]: reputation[1] }, redirect: `/meeting/${session.id}` });
      }
      return res.json({ message: 'You left the call', redirect: '/sessions' });
    }
    if (req.body.endForEveryone) {
      if (meeting.self.role !== 'RECRUITER') return res.status(403).json({ message: 'Only the interviewer can end this interview for everyone' });
      const updated = throwIfError(await getSupabase().from('recruiter_interviews').update({ status: 'completed', updated_at: new Date().toISOString() }).eq('id', meeting.record.id).select('*').single());
      try { await deleteDailyRoom(meeting.record.daily_room_name); }
      catch (error) { console.error('[End interview room]', error.message); }
      req.app.get('io')?.to(meeting.room).emit('meeting:ended', { status: updated.status });
      return res.json({ message: 'Interview ended', completed: true, redirect: `/meeting/${meeting.record.id}` });
    }
    req.app.get('io')?.to(meeting.room).emit('meeting:participant-left', { userId: req.user._id });
    return res.json({ message: 'You left the interview room', redirect: '/interviews' });
  } catch (error) {
    console.error('[Meeting finish]', error.message);
    return res.status(500).json({ message: 'Could not finish the meeting' });
  }
}

module.exports = { resolveMeeting, meetingInfo, meetingToken, saveState, savePersonalNotes, listMessages, sendMessage, runCode, finishMeeting, socketRoom };
