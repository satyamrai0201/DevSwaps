const crypto = require('crypto');
const { getSupabase, throwIfError } = require('./supabase');

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const FRONTEND_URL = () => process.env.FRONTEND_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:5173');
const REDIRECT_URI = () => process.env.GOOGLE_CALENDAR_REDIRECT_URI || `${process.env.VERCEL ? `https://${process.env.VERCEL_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:5001'}/api/integrations/google-calendar/callback`;
const secret = () => {
  if (!process.env.GOOGLE_CLIENT_SECRET) throw new Error('Google Calendar is not configured. Add GOOGLE_CLIENT_SECRET to the server environment.');
  return process.env.GOOGLE_CLIENT_SECRET;
};
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret(), 'devswap-google-calendar-v1', 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}
function decrypt(value) {
  const [iv, tag, data] = String(value).split('.');
  if (!iv || !tag || !data) throw new Error('Stored Google Calendar credentials are invalid. Reconnect Google Calendar.');
  const key = crypto.scryptSync(secret(), 'devswap-google-calendar-v1', 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}
function signState(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}
async function createAuthorizationUrl(userId) {
  const nonce = crypto.randomBytes(24).toString('base64url');
  const db = getSupabase();
  throwIfError(await db.from('google_oauth_states').insert({ nonce, user_id: userId, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() }));
  const payload = Buffer.from(JSON.stringify({ sub: userId, nonce, exp: Date.now() + 10 * 60 * 1000 })).toString('base64url');
  const state = `${payload}.${signState(payload)}`;
  const query = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID || '', redirect_uri: REDIRECT_URI(), response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: `openid email ${CALENDAR_SCOPE}`, state });
  if (!process.env.GOOGLE_CLIENT_ID) throw new Error('Google sign-in is not configured on the server');
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}
function verifyState(state) {
  const [payload, signature] = String(state || '').split('.');
  if (!payload || !signature) throw new Error('Google authorization expired. Please connect again.');
  const expected = Buffer.from(signState(payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) throw new Error('Google authorization expired. Please connect again.');
  const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!value.sub || !value.nonce || value.exp < Date.now()) throw new Error('Google authorization expired. Please connect again.');
  return value;
}
async function exchangeToken(params) {
  const body = new URLSearchParams({ ...params, client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: secret(), redirect_uri: REDIRECT_URI() });
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(10000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error_description || 'Google authorization failed. Try connecting again.');
    error.code = data.error || 'GOOGLE_OAUTH_ERROR';
    throw error;
  }
  return data;
}
async function handleOAuthCallback(code, state) {
  const value = verifyState(state);
  const db = getSupabase();
  const savedState = throwIfError(await db.from('google_oauth_states').delete().eq('nonce', value.nonce).eq('user_id', value.sub).gt('expires_at', new Date().toISOString()).select('nonce').maybeSingle());
  if (!savedState) throw new Error('Google authorization link was already used or expired. Connect again.');
  const tokens = await exchangeToken({ code, grant_type: 'authorization_code' });
  const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(7000) });
  const profile = await profileResponse.json().catch(() => ({}));
  if (!profileResponse.ok) throw new Error('Could not verify the Google account. Connect Google Calendar again.');
  const existing = throwIfError(await db.from('google_calendar_accounts').select('refresh_token_ciphertext').eq('user_id', value.sub).maybeSingle());
  const refreshToken = tokens.refresh_token || (existing?.refresh_token_ciphertext ? decrypt(existing.refresh_token_ciphertext) : null);
  if (!refreshToken) throw new Error('Google did not provide offline access. Remove DevSwap from your Google account and connect again.');
  throwIfError(await db.from('google_calendar_accounts').upsert({
    user_id: value.sub, refresh_token_ciphertext: encrypt(refreshToken), google_email: String(profile.email || '').toLowerCase(),
    scopes: String(tokens.scope || '').split(' ').filter(Boolean), connected_at: new Date().toISOString(), updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' }));
  return { userId: value.sub, googleEmail: profile.email || '' };
}
async function getCalendarStatus(userId) {
  const row = throwIfError(await getSupabase().from('google_calendar_accounts').select('google_email,connected_at').eq('user_id', userId).maybeSingle());
  return { connected: Boolean(row), email: row?.google_email || '', connectedAt: row?.connected_at || null };
}
async function getAccessToken(userId) {
  const row = throwIfError(await getSupabase().from('google_calendar_accounts').select('refresh_token_ciphertext').eq('user_id', userId).maybeSingle());
  if (!row) { const error = new Error('Connect Google Calendar to schedule this meeting.'); error.code = 'GOOGLE_RECONNECT_REQUIRED'; throw error; }
  const refreshToken = decrypt(row.refresh_token_ciphertext);
  try {
    const tokens = await exchangeToken({ refresh_token: refreshToken, grant_type: 'refresh_token' });
    return tokens.access_token;
  } catch (error) {
    if (['invalid_grant', 'unauthorized_client'].includes(error.code)) error.code = 'GOOGLE_RECONNECT_REQUIRED';
    throw error;
  }
}
async function calendarRequest(userId, path, { method = 'GET', body } = {}) {
  const token = await getAccessToken(userId);
  const response = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(12000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.message || 'Google Calendar could not complete this action.';
    if (response.status === 401 || response.status === 403) { const error = new Error('Google Calendar access expired or is not approved. Reconnect Google Calendar and try again.'); error.code = 'GOOGLE_RECONNECT_REQUIRED'; throw error; }
    throw new Error(message.slice(0, 400));
  }
  return data;
}
async function createMeetEvent({ organizerId, schedule, attendees, summary, description }) {
  const [year, month, day] = schedule.date.split('-').map(Number);
  const [hour, minute] = schedule.time.split(':').map(Number);
  const endDate = new Date(Date.UTC(year, month - 1, day, hour, minute + 60));
  const endLocal = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, '0')}-${String(endDate.getUTCDate()).padStart(2, '0')}T${String(endDate.getUTCHours()).padStart(2, '0')}:${String(endDate.getUTCMinutes()).padStart(2, '0')}:00`;
  const event = await calendarRequest(organizerId, '/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all', {
    method: 'POST', body: {
      summary, description,
      start: { dateTime: `${schedule.date}T${schedule.time}:00`, timeZone: schedule.timezone },
      end: { dateTime: endLocal, timeZone: schedule.timezone },
      attendees: [...new Map(attendees.filter(item => item?.email).map(item => [item.email.toLowerCase(), { email: item.email, displayName: item.name }])).values()],
      conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } }
    }
  });
  let result = event;
  for (let count = 0; count < 5 && !result.hangoutLink; count += 1) {
    if (result.conferenceData?.createRequest?.status?.statusCode === 'failure') throw new Error('Google Calendar could not create a Meet link. Confirm the account supports Meet.');
    await new Promise(resolve => setTimeout(resolve, 700));
    result = await calendarRequest(organizerId, `/calendars/primary/events/${encodeURIComponent(event.id)}`);
  }
  if (!result.hangoutLink) {
    await calendarRequest(organizerId, `/calendars/primary/events/${encodeURIComponent(event.id)}?sendUpdates=all`, { method: 'DELETE' }).catch(() => {});
    throw new Error('Google Calendar is still preparing the Meet link. Try confirming again in a moment.');
  }
  return { eventId: result.id, meetUrl: result.hangoutLink, htmlLink: result.htmlLink || '' };
}
async function updateMeetEvent({ organizerId, eventId, schedule, attendees, summary, description }) {
  const [year, month, day] = schedule.date.split('-').map(Number);
  const [hour, minute] = schedule.time.split(':').map(Number);
  const endDate = new Date(Date.UTC(year, month - 1, day, hour, minute + 60));
  const endLocal = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, '0')}-${String(endDate.getUTCDate()).padStart(2, '0')}T${String(endDate.getUTCHours()).padStart(2, '0')}:${String(endDate.getUTCMinutes()).padStart(2, '0')}:00`;
  const current = await calendarRequest(organizerId, `/calendars/primary/events/${encodeURIComponent(eventId)}`);
  return calendarRequest(organizerId, `/calendars/primary/events/${encodeURIComponent(eventId)}?conferenceDataVersion=1&sendUpdates=all`, {
    method: 'PUT', body: {
      ...current, summary, description,
      start: { dateTime: `${schedule.date}T${schedule.time}:00`, timeZone: schedule.timezone },
      end: { dateTime: endLocal, timeZone: schedule.timezone },
      attendees: [...new Map(attendees.filter(item => item?.email).map(item => [item.email.toLowerCase(), { email: item.email, displayName: item.name }])).values()]
    }
  });
}
async function deleteMeetEvent(organizerId, eventId) {
  if (!organizerId || !eventId) return;
  await calendarRequest(organizerId, `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE' });
}
async function disconnectCalendar(userId) {
  throwIfError(await getSupabase().from('google_calendar_accounts').delete().eq('user_id', userId));
}

module.exports = { CALENDAR_SCOPE, FRONTEND_URL, REDIRECT_URI, createAuthorizationUrl, handleOAuthCallback, getCalendarStatus, createMeetEvent, updateMeetEvent, deleteMeetEvent, disconnectCalendar };
