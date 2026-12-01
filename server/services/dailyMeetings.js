const DAILY_API = 'https://api.daily.co/v1';

function scheduledWindow(proposedTime) {
  const fallbackStart = Date.now();
  let start = fallbackStart;
  if (proposedTime?.date && proposedTime?.time && proposedTime?.timezone) {
    const [year, month, day] = proposedTime.date.split('-').map(Number);
    const [hour, minute] = proposedTime.time.split(':').map(Number);
    const target = Date.UTC(year, month - 1, day, hour, minute);
    start = target;
    try {
      for (let i = 0; i < 5; i += 1) {
        const parts = new Intl.DateTimeFormat('en', {
          timeZone: proposedTime.timezone,
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
        }).formatToParts(new Date(start));
        const local = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
        const delta = target - Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
        if (!delta) break;
        start += delta;
      }
    } catch { start = fallbackStart; }
  }
  const now = Date.now();
  // Accepted without a future time (or a stale appointment) gets a short retry window.
  const expires = Math.max(start, now) + 60 * 60 * 1000;
  return { startAt: start, expiresAt: expires };
}

async function dailyRequest(path, { method = 'GET', body } = {}) {
  const key = process.env.DAILY_API_KEY;
  if (!key || key === 'replace_me') throw new Error('In-app video is not configured. Add DAILY_API_KEY to the server environment.');
  const response = await fetch(`${DAILY_API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = result.info || result.error || result.message;
    throw new Error(detail ? String(detail).slice(0, 300) : `Daily returned ${response.status}`);
  }
  return result;
}

async function createDailyRoom(type, record) {
  const existingName = record.daily_room_name;
  const window = scheduledWindow(record.proposed_time);
  const roomName = existingName || `devswap-${type}-${String(record.id).replace(/-/g, '')}`;
  const { data: existing } = await getSupabase().from(type === 'session' ? 'session_requests' : 'recruiter_interviews')
    .select('daily_room_name,daily_room_url,meeting_expires_at').eq('id', record.id).maybeSingle();
  if (existing?.daily_room_name && existing.meeting_expires_at && new Date(existing.meeting_expires_at).getTime() > Date.now()) {
    return { roomName: existing.daily_room_name, roomUrl: existing.daily_room_url, expiresAt: new Date(existing.meeting_expires_at).getTime() };
  }

  let room;
  try {
    room = await dailyRequest('/rooms', {
      method: 'POST',
      body: {
        name: roomName,
        privacy: 'private',
        properties: {
          exp: Math.floor(window.expiresAt / 1000),
          eject_at: Math.floor(window.expiresAt / 1000),
          max_participants: 2,
          enable_screenshare: true,
          enable_chat: false,
          start_video_off: true,
          start_audio_off: true
        }
      }
    });
  } catch (error) {
    // An already-created deterministic room is safe to reuse after a retry.
    if (!/already exists|duplicate|409/i.test(error.message)) throw error;
    room = await dailyRequest(`/rooms/${encodeURIComponent(roomName)}`);
  }

  const table = type === 'session' ? 'session_requests' : 'recruiter_interviews';
  const saved = await getSupabase().from(table).update({ daily_room_name: roomName, daily_room_url: room.url, meeting_expires_at: new Date(window.expiresAt).toISOString() }).eq('id', record.id);
  if (saved.error) throw saved.error;
  return { roomName, roomUrl: room.url, expiresAt: window.expiresAt, startAt: window.startAt };
}

async function createDailyToken(roomName, user, role, expiresAt) {
  const exp = Math.floor(Math.min(expiresAt || Date.now() + 2 * 60 * 60 * 1000, Date.now() + 12 * 60 * 60 * 1000) / 1000);
  const result = await dailyRequest('/meeting-tokens', {
    method: 'POST',
    body: {
      properties: {
        room_name: roomName,
        user_id: String(user.id),
        user_name: String(user.name || 'DevSwap member').slice(0, 80),
        is_owner: role === 'host',
        exp
      }
    }
  });
  if (!result.token) throw new Error('Daily did not return a meeting token.');
  return result.token;
}

async function deleteDailyRoom(roomName) {
  if (!roomName || !process.env.DAILY_API_KEY || process.env.DAILY_API_KEY === 'replace_me') return;
  await dailyRequest(`/rooms/${encodeURIComponent(roomName)}`, { method: 'DELETE' });
}

const { getSupabase } = require('./supabase');
module.exports = { createDailyRoom, createDailyToken, deleteDailyRoom, scheduledWindow };
