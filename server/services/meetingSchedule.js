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
        const parts = new Intl.DateTimeFormat('en', { timeZone: proposedTime.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(start));
        const local = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
        const delta = target - Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
        if (!delta) break;
        start += delta;
      }
    } catch { start = fallbackStart; }
  }
  return { startAt: start, expiresAt: Math.max(start, Date.now()) + 60 * 60 * 1000 };
}

module.exports = { scheduledWindow };
