const { getSupabase, throwIfError } = require('./supabase');
const STREAK_GIFTS = [
  { days: 1, id: 'spark', name: 'First Spark', icon: '✨' },
  { days: 7, id: 'focus', name: 'Focus Fuel', icon: '☕' },
  { days: 30, id: 'builder', name: 'Builder Month', icon: '🪴' },
  { days: 100, id: 'century', name: 'Century Club', icon: '🎂' },
  { days: 365, id: 'orbit', name: 'Full Orbit', icon: '🌟' }
];

function localDateInZone(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function recordActivity(userId, timeZone = 'UTC', activityType = 'check_in', note = '', shouldRecord = true) {
  let date;
  try { date = localDateInZone(timeZone); } catch { date = localDateInZone('UTC'); timeZone = 'UTC'; }
  const db = getSupabase();
  if (shouldRecord) throwIfError(await db.from('daily_learning_logs').upsert({ user_id: userId, activity_date: date, activity_type: activityType, note: String(note).slice(0, 240) }, { onConflict: 'user_id,activity_date' }));
  const { data: rows, error } = await db.from('daily_learning_logs').select('activity_date').eq('user_id', userId).order('activity_date', { ascending: false }).limit(500);
  throwIfError({ data: rows, error });
  const dates = [...new Set(rows.map(row => row.activity_date))].sort((a, b) => b.localeCompare(a));
  const yesterday = new Date(`${date}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayText = yesterday.toISOString().slice(0, 10);
  let current = 0;
  let cursor = dates[0] === date ? date : dates[0] === yesterdayText ? yesterdayText : null;
  if (cursor) {
    for (const day of dates) {
      if (day !== cursor) break;
      current++;
      const prior = new Date(`${cursor}T00:00:00Z`); prior.setUTCDate(prior.getUTCDate() - 1);
      cursor = prior.toISOString().slice(0, 10);
    }
  }
  let best = 0, run = 0, previous = null;
  for (const day of [...dates].sort()) {
    const delta = previous ? (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${previous}T00:00:00Z`)) / 86400000 : 0;
    run = !previous || delta === 1 ? run + 1 : 1;
    best = Math.max(best, run); previous = day;
  }
  const profile = throwIfError(await db.from('profiles').select('badges,reputation').eq('id', userId).single());
  const badges = [...(profile.badges || [])];
  for (const gift of STREAK_GIFTS) {
    if (best >= gift.days && !badges.some(badge => badge.id === `streak_${gift.id}`)) {
      badges.push({ id: `streak_${gift.id}`, name: gift.name, icon: gift.icon, kind: 'streak_gift', streakDays: gift.days, description: `${gift.days} day learning streak`, unlockedAt: new Date().toISOString() });
    }
  }
  const reputation = { ...(profile.reputation || {}), streak: current, bestStreak: best, lastActiveDate: dates[0] || null, timezone };
  throwIfError(await db.from('profiles').update({ badges, reputation, timezone }).eq('id', userId));
  return { currentStreak: current, bestStreak: best, activeToday: dates[0] === date, lastActiveDate: dates[0] || null, timezone, days: dates.slice(0, 35), badges, gifts: STREAK_GIFTS.map(gift => ({ ...gift, unlocked: best >= gift.days })) };
}

async function getActivity(userId, timeZone = 'UTC') {
  const db = getSupabase();
  const { data: profile, error } = await db.from('profiles').select('timezone').eq('id', userId).single();
  throwIfError({ data: profile, error });
  const zone = timeZone || profile.timezone || 'UTC';
  return recordActivity(userId, zone, 'check_in', '', false);
}

module.exports = { recordActivity, getActivity, localDateInZone, STREAK_GIFTS };
