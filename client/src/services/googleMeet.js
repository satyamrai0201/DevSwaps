import { loadGoogleIdentity } from './googleIdentity';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

function requestCalendarToken() {
  if (!CLIENT_ID) return Promise.reject(new Error('Google Calendar is not configured for this app.'));
  return loadGoogleIdentity().then(() => new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2?.initTokenClient) {
      reject(new Error('Google Calendar authorization could not load. Refresh and try again.'));
      return;
    }
    const client = oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: CALENDAR_SCOPE,
      include_granted_scopes: true,
      callback: (response) => {
        if (response.error || !response.access_token) {
          const detail = response.error_description || '';
          if (response.error === 'access_denied' || /not completed the google verification|currently being tested/i.test(detail)) {
            reject(new Error('Google Calendar is still in testing. Ask the developer to add this Google account as a test user. Your interview response can still be saved.'));
            return;
          }
          reject(new Error(detail || 'Google Calendar access was not granted.'));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (error) => reject(new Error(error?.message || 'Google Calendar authorization was cancelled.'))
    });
    client.requestAccessToken({ prompt: '' });
  }));
}

function localDateTimeToUtc(date, time, timeZone) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''))) {
    throw new Error('This session does not have a valid date and time.');
  }
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date(candidate));
    const local = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
    const rendered = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
    const delta = target - rendered;
    if (!delta) return new Date(candidate);
    candidate += delta;
  }
  const check = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(candidate));
  const local = Object.fromEntries(check.map(part => [part.type, part.value]));
  if (`${local.year}-${local.month}-${local.day}` !== date || `${local.hour}:${local.minute}` !== time) {
    throw new Error('This local time does not exist in the selected time zone. Choose another time.');
  }
  return new Date(candidate);
}

async function calendarRequest(token, url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) throw new Error('Google Calendar access expired. Reconnect Calendar access and try again.');
    throw new Error(result?.error?.message || 'Google Calendar could not create the meeting. Try again in a moment.');
  }
  return result;
}

export async function createGoogleMeetEvent({ title, description = '', proposedTime, attendeeEmail }) {
  if (!proposedTime?.timezone) throw new Error('A time zone is required to create the calendar event.');
  const token = await requestCalendarToken();
  const start = localDateTimeToUtc(proposedTime.date, proposedTime.time, proposedTime.timezone);
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('conferenceDataVersion', '1');
  url.searchParams.set('sendUpdates', 'all');
  const event = await calendarRequest(token, url.toString(), {
    method: 'POST',
    body: JSON.stringify({
      summary: title,
      description,
      start: { dateTime: start.toISOString(), timeZone: proposedTime.timezone },
      end: { dateTime: end.toISOString(), timeZone: proposedTime.timezone },
      ...(attendeeEmail ? { attendees: [{ email: attendeeEmail }] } : {}),
      conferenceData: {
        createRequest: {
          requestId,
          conferenceSolutionKey: { type: 'hangoutsMeet' }
        }
      }
    })
  });
  if (!event?.id) throw new Error('Google Calendar created no event. Try again or accept without a video link.');

  const getEventUrl = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(event.id)}?conferenceDataVersion=1`;
  let current = event;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const entryPoint = current.conferenceData?.entryPoints?.find(item => item.entryPointType === 'video' && item.uri);
    const meetUrl = entryPoint?.uri || current.hangoutLink;
    if (meetUrl && new URL(meetUrl).hostname === 'meet.google.com') return { meetUrl, calendarEventId: event.id };
    await new Promise(resolve => setTimeout(resolve, 500));
    current = await calendarRequest(token, getEventUrl);
  }
  throw new Error('Google created the calendar event but did not return a Meet link yet. Wait a moment and try creating the meeting again.');
}
