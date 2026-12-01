import React, { useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, Check, Flame, Gift, LockKeyhole, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const REWARDS = [
  { count: 1, name: 'Sticker pack', icon: '✨' }, { count: 3, name: 'DevSwap mug', icon: '☕' },
  { count: 5, name: 'Community tee', icon: '👕' }, { count: 10, name: 'DevSwap hoodie', icon: '🧥' },
  { count: 15, name: 'Everyday tote', icon: '👜' }, { count: 20, name: 'Desk bottle', icon: '🧴' },
  { count: 30, name: 'Laptop sleeve', icon: '💻' }, { count: 40, name: 'Desk mat', icon: '🖱️' },
  { count: 50, name: 'DevSwap backpack', icon: '🎒' }, { count: 75, name: 'Community kit', icon: '🏆' }
];
const RANKS = [
  { id: 'novice', name: 'Novice', icon: '🌱', score: 0, ratings: 0, sessions: 0 },
  { id: 'rising', name: 'Rising', icon: '✨', score: 3.5, ratings: 1, sessions: 1 },
  { id: 'trusted', name: 'Trusted', icon: '🤝', score: 4.2, ratings: 4, sessions: 4 },
  { id: 'expert', name: 'Expert', icon: '⚡', score: 4.6, ratings: 10, sessions: 10 },
  { id: 'legend', name: 'Legend', icon: '🏆', score: 4.8, ratings: 25, sessions: 25 }
];
const pct = (value, target) => target ? Math.max(0, Math.min(100, value / target * 100)) : 100;
const localDate = zone => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

export default function LearningStreakCard() {
  const { user, updateUser } = useAuth();
  const [data, setData] = useState(null);
  const [dialog, setDialog] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => { api.get('/activity/me').then(({ data: result }) => setData(result)).catch(() => {}); }, []);

  const reputation = user?.reputation || {};
  const sessions = Number(reputation.sessionCount) || 0;
  const ratings = Number(reputation.ratingCount) || 0;
  const score = Number(reputation.score) || 0;
  const rankIndex = RANKS.reduce((best, item, index) => sessions >= item.sessions && ratings >= item.ratings && score >= item.score ? index : best, 0);
  const rank = RANKS[rankIndex];
  const nextRank = RANKS[rankIndex + 1];
  const nextReward = REWARDS.find(reward => sessions < reward.count);
  const badges = user?.badges || [];
  const rankBadges = badges.some(badge => badge.id === 'rank_novice') ? badges : [{ id: 'rank_novice', name: 'Novice', icon: '🌱', description: 'Your first step on DevSwap.' }, ...badges];
  const calendar = useMemo(() => {
    if (!data) return [];
    let today;
    try { today = localDate(data.timezone || 'UTC'); } catch { today = localDate('UTC'); }
    const cursor = new Date(`${today}T12:00:00Z`);
    return Array.from({ length: 28 }, (_, index) => {
      const date = new Date(cursor); date.setUTCDate(date.getUTCDate() - (27 - index));
      const key = date.toISOString().slice(0, 10);
      return { key, day: date.getUTCDate(), active: data.days?.includes(key), today: key === today };
    });
  }, [data]);

  const checkIn = async () => {
    setBusy(true); setNotice('');
    try {
      const { data: result } = await api.post('/activity/check-in', { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      setData(result);
      updateUser({ badges: result.badges, reputation: { ...user?.reputation, streak: result.currentStreak, bestStreak: result.bestStreak, lastActiveDate: result.lastActiveDate } });
      setNotice('Today is on your streak.');
    } catch (error) { setNotice(error.response?.data?.message || 'Could not save today’s check-in.'); }
    finally { setBusy(false); }
  };

  const close = event => { if (event.target === event.currentTarget) setDialog(''); };
  return <section className="grid gap-3 sm:grid-cols-[auto_auto_minmax(240px,1fr)] sm:items-stretch">
    <button onClick={() => setDialog('streak')} className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-orange-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-orange-400">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-400/15 dark:text-orange-300"><Flame className="h-5 w-5"/></span>
      <span><strong className="block text-sm font-extrabold text-gray-900 dark:text-slate-100">{data?.currentStreak ?? reputation.streak ?? 0} day streak</strong><span className="text-xs text-gray-500 dark:text-slate-400">View activity</span></span>
    </button>
    <button onClick={() => setDialog('badges')} className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-purple-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-purple-400">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-purple-100 text-lg dark:bg-purple-400/15">{rank.icon}</span>
      <span><strong className="block text-sm font-extrabold text-gray-900 dark:text-slate-100">{rank.name}</strong><span className="text-xs text-gray-500 dark:text-slate-400">{badges.length || 1} badge{(badges.length || 1) === 1 ? '' : 's'} · View levels</span></span><Award className="ml-auto h-4 w-4 text-purple-600 dark:text-purple-300"/>
    </button>
    <button onClick={() => setDialog('gifts')} className="flex min-w-0 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-amber-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-400">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-xl dark:bg-amber-400/15">{nextReward?.icon || '🎉'}</span>
      <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><strong className="truncate text-sm font-extrabold text-gray-900 dark:text-slate-100">{nextReward ? nextReward.name : 'All rewards earned'}</strong><Gift className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300"/></span><span className="mt-1 block text-xs text-gray-500 dark:text-slate-400">{nextReward ? `${sessions} of ${nextReward.count} sessions` : '75+ sessions'} · View milestones</span><span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-700"><span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${nextReward ? pct(sessions, nextReward.count) : 100}%` }}/></span></span>
    </button>

    {notice && <p aria-live="polite" className="sm:col-span-3 text-xs font-semibold text-gray-600 dark:text-slate-300">{notice}</p>}

    {dialog === 'streak' && <div onClick={close} className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="streak-title" className="w-full max-w-lg rounded-3xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-7"><div className="flex items-start justify-between"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-orange-100 text-orange-600 dark:bg-orange-400/15 dark:text-orange-300"><Flame/></span><div><h2 id="streak-title" className="text-xl font-black">{data?.currentStreak || 0} day streak</h2><p className="text-xs text-gray-500 dark:text-slate-400">Best: {data?.bestStreak || 0} days</p></div></div><button onClick={() => setDialog('')} aria-label="Close" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-slate-800"><X className="h-4 w-4"/></button></div><div className="mt-6 flex items-center gap-2"><CalendarDays className="h-4 w-4 text-purple-600 dark:text-purple-300"/><h3 className="text-sm font-extrabold">Last 28 days</h3></div><div className="mt-3 grid grid-cols-7 gap-2">{calendar.map(day => <div key={day.key} title={day.key} className={`grid aspect-square place-items-center rounded-xl border text-xs font-bold ${day.active ? 'border-orange-500 bg-orange-500 text-white' : day.today ? 'border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-400/10 dark:text-purple-200' : 'border-gray-100 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'}`}>{day.day}</div>)}</div>{data?.gifts?.length > 0 && <div className="mt-5"><p className="text-xs font-extrabold">Streak gifts</p><div className="mt-2 grid grid-cols-5 gap-1.5">{data.gifts.map(gift => <div key={gift.id} title={`${gift.name} · ${gift.days} days`} className={`rounded-xl border p-2 text-center ${gift.unlocked ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-300/20 dark:bg-emerald-300/10' : 'border-gray-100 bg-gray-50 dark:border-slate-700 dark:bg-slate-800'}`}><span className="text-base">{gift.icon}</span><span className="mt-1 block truncate text-[9px] font-bold">{gift.days}d</span></div>)}</div></div>}<button disabled={!data || data.activeToday || busy} onClick={checkIn} className="mt-5 w-full rounded-xl bg-[var(--brand-primary)] px-4 py-3 text-sm font-extrabold text-white hover:bg-[var(--brand-strong)] disabled:opacity-60">{busy ? 'Saving…' : data?.activeToday ? 'Today is checked in ✓' : 'Log today’s learning'}</button>{notice && <p className="mt-3 text-center text-xs text-gray-500 dark:text-slate-400">{notice}</p>}</section></div>}

    {dialog === 'gifts' && <div onClick={close} className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="gift-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-7"><div className="flex items-start justify-between"><div><p className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">Session milestones</p><h2 id="gift-title" className="mt-1 text-2xl font-black">One session at a time</h2><p className="mt-1 text-xs text-gray-500 dark:text-slate-400">Collectible rewards unlock as your completed peer sessions grow.</p></div><button onClick={() => setDialog('')} aria-label="Close" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-slate-800"><X className="h-4 w-4"/></button></div><div className="mt-5 grid gap-2 sm:grid-cols-2">{REWARDS.map(reward => { const unlocked = sessions >= reward.count; const target = reward === nextReward; return <article key={reward.count} className={`flex items-center gap-3 rounded-2xl border p-3 ${unlocked ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-300/20 dark:bg-emerald-300/10' : target ? 'border-amber-300 bg-amber-50 ring-2 ring-amber-100 dark:border-amber-300/40 dark:bg-amber-300/10 dark:ring-amber-300/10' : 'border-gray-100 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/70'}`}><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-xl shadow-sm dark:bg-slate-900">{reward.icon}</span><span className="min-w-0 flex-1"><strong className="block text-sm font-extrabold">{reward.name}</strong><span className="text-xs text-gray-500 dark:text-slate-400">{reward.count} completed sessions</span>{target && <span className="mt-1 block text-[10px] font-extrabold text-amber-700 dark:text-amber-200">{sessions}/{reward.count} · Next reward</span>}</span>{unlocked ? <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-300"/> : <LockKeyhole className="h-4 w-4 text-gray-400"/>}</article>;})}</div></section></div>}

    {dialog === 'badges' && <div onClick={close} className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="badge-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-7"><div className="flex items-start justify-between"><div><p className="text-[10px] font-black uppercase tracking-widest text-purple-600 dark:text-purple-300">Badge cabinet</p><h2 id="badge-title" className="mt-1 text-2xl font-black">Your progress</h2><p className="mt-1 text-xs text-gray-500 dark:text-slate-400">Grow through sessions, peer ratings, and reputation.</p></div><button onClick={() => setDialog('')} aria-label="Close" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-slate-800"><X className="h-4 w-4"/></button></div><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{RANKS.map((item, index) => { const unlocked = index <= rankIndex; const active = index === rankIndex + 1; const progress = Math.min(pct(sessions, item.sessions), pct(ratings, item.ratings), pct(score, item.score)); return <article key={item.id} className={`rounded-2xl border p-4 ${active ? 'border-purple-300 bg-purple-50 ring-2 ring-purple-100 dark:border-purple-300/40 dark:bg-purple-400/10 dark:ring-purple-300/10' : unlocked ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-300/20 dark:bg-emerald-300/10' : 'border-gray-100 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/70'}`}><div className="flex items-center justify-between"><span className="text-2xl">{item.icon}</span><span className="text-[9px] font-black uppercase text-gray-500 dark:text-slate-400">{unlocked ? 'Unlocked' : active ? 'Next level' : 'Locked'}</span></div><h3 className="mt-2 font-black">{item.name}</h3><p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">{item.sessions} sessions · {item.ratings} ratings · {item.score.toFixed(1)} reputation</p>{active && <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700"><div className="h-full rounded-full bg-purple-600" style={{ width: `${progress}%` }}/></div><p className="mt-1 text-[9px] font-bold text-purple-700 dark:text-purple-200">{sessions}/{item.sessions} sessions · {ratings}/{item.ratings} ratings · {score.toFixed(1)}/{item.score.toFixed(1)} reputation</p></>}</article>;})}</div><div className="mt-5 rounded-2xl border border-gray-100 p-4 dark:border-slate-700"><div className="flex items-center justify-between"><div><h3 className="font-black">Verified Mentor</h3><p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">3 peer ratings averaging 4.0 or higher.</p></div><span className="text-xs font-extrabold">{badges.some(badge => badge.id === 'verified_mentor') ? 'Unlocked' : `${Math.min(ratings, 3)}/3 ratings`}</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-700"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${badges.some(badge => badge.id === 'verified_mentor') ? 100 : Math.min(100, ratings / 3 * 100)}%` }}/></div></div><div className="mt-5"><h3 className="text-sm font-black">Earned badges</h3><div className="mt-3 flex flex-wrap gap-2">{rankBadges.map(badge => <span key={badge.id} title={badge.description || badge.name} className="rounded-full border border-purple-100 bg-purple-50 px-3 py-2 text-xs font-bold dark:border-purple-300/20 dark:bg-purple-300/10">{badge.icon || '🏅'} {badge.name}</span>)}</div></div><button onClick={() => setDialog('gifts')} className="mt-5 text-sm font-extrabold text-purple-700 hover:underline dark:text-purple-300">See session gifts →</button></section></div>}
  </section>;
}
