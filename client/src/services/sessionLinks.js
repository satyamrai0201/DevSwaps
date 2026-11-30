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

export function getMeetingUrl(roomId, displayName = '') {
  if (!roomId) return '';
  const name = encodeURIComponent(String(displayName).slice(0, 80));
  return `https://meet.jit.si/${encodeURIComponent(roomId)}#userInfo.displayName="${name}"&config.prejoinPageEnabled=false`;
}

export function getCalendarUrl(session, peerName) {
  const start = getScheduledStart(session?.proposedTime || {});
  if (!start || !session?.roomId) return '';
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const timeZone = session.proposedTime?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const roomPageUrl = session._id ? `${window.location.origin}/session/${encodeURIComponent(session._id)}` : window.location.origin;
  const title = `DevSwap study session with ${peerName || 'your peer'}`;
  const details = [
    (session.topicsRequested || []).length ? `Learn: ${session.topicsRequested.join(', ')}` : '',
    (session.topicsOffered || []).length ? `Share: ${session.topicsOffered.join(', ')}` : '',
    `Open DevSwap to join the in-room video call: ${roomPageUrl}`
  ].filter(Boolean).join('\n');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${formatCalendarDate(start)}/${formatCalendarDate(end)}`,
    details,
    location: roomPageUrl,
    ctz: timeZone
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
