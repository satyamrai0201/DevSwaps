const formatCalendarDate = (date) => {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
};

function getScheduledStart(proposedTime = {}) {
  const [hours, minutes] = String(proposedTime.time || '').split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || !/^\d{4}-\d{2}-\d{2}$/.test(proposedTime.date || '')) return null;
  const [year, month, day] = proposedTime.date.split('-').map(Number);
  const date = new Date(year, month - 1, day, hours, minutes, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isMeetJoinOpen(proposedTime, leadMinutes = 10) {
  if (!proposedTime?.date || !proposedTime?.time || !proposedTime?.timezone) return false;
  const [year, month, day] = proposedTime.date.split('-').map(Number);
  const [hour, minute] = proposedTime.time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let start = target;
  try {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const parts = new Intl.DateTimeFormat('en', { timeZone: proposedTime.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(start));
      const local = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
      const delta = target - Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
      if (!delta) break;
      start += delta;
    }
  } catch { return false; }
  return Date.now() >= start - leadMinutes * 60_000;
}

export function getCalendarUrl(session, peerName) {
  const start = getScheduledStart(session?.proposedTime || {});
  if (!start || !session?._id) return '';
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const timeZone = session.proposedTime?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const roomPageUrl = session._id ? `${window.location.origin}/session/${encodeURIComponent(session._id)}` : window.location.origin;
  const title = `DevSwap study session with ${peerName || 'your peer'}`;
  const details = [
    (session.topicsRequested || []).length ? `Learn: ${session.topicsRequested.join(', ')}` : '',
    (session.topicsOffered || []).length ? `Share: ${session.topicsOffered.join(', ')}` : '',
    session.meetUrl ? `Join Google Meet: ${session.meetUrl}` : `Open DevSwap session room: ${roomPageUrl}`
  ].filter(Boolean).join('\n');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${formatCalendarDate(start)}/${formatCalendarDate(end)}`,
    details,
    location: session.meetUrl || roomPageUrl,
    ctz: timeZone
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
