const RANKS = [
  { id: 'novice', name: 'Novice', icon: '🌱', minScore: 0, minRatings: 0, minSessions: 0 },
  { id: 'rising', name: 'Rising', icon: '✨', minScore: 3.5, minRatings: 1, minSessions: 1 },
  { id: 'trusted', name: 'Trusted', icon: '🤝', minScore: 4.2, minRatings: 4, minSessions: 4 },
  { id: 'expert', name: 'Expert', icon: '⚡', minScore: 4.6, minRatings: 10, minSessions: 10 },
  { id: 'legend', name: 'Legend', icon: '🏆', minScore: 4.8, minRatings: 25, minSessions: 25 }
];

function getRank(reputation = {}) {
  const score = Number(reputation.score) || 0;
  if (reputation?.role === 'RECRUITER') return { id: 'recruiter', name: 'Recruiter', icon: '💼' };
  const ratings = Number(reputation.ratingCount) || 0;
  const sessions = Number(reputation.sessionCount) || 0;
  return [...RANKS].reverse().find(rank => score >= rank.minScore && ratings >= rank.minRatings && sessions >= rank.minSessions) || RANKS[0];
}

function addRankBadges(existing = [], reputation = {}) {
  const badges = [...existing];
  const rank = getRank(reputation);
  for (const item of RANKS) {
    const qualified = Number(reputation.score || 0) >= item.minScore && Number(reputation.ratingCount || 0) >= item.minRatings && Number(reputation.sessionCount || 0) >= item.minSessions;
    if (qualified && !badges.some(badge => badge.id === `rank_${item.id}`)) {
      badges.push({ id: `rank_${item.id}`, name: item.name, description: `${item.name} rank · ${item.minSessions} completed sessions and ${item.minRatings} peer ratings`, icon: item.icon, kind: 'rank', unlockedAt: new Date().toISOString() });
    }
  }
  return { rank, badges };
}

module.exports = { RANKS, getRank, addRankBadges };
