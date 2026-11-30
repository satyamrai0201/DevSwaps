const { getSupabase, throwIfError } = require('../services/supabase');

async function getPlatformStats(req, res) {
  try {
    const db = getSupabase();
    const startDate = new Date();
    startDate.setFullYear(startDate.getFullYear() - 1);
    const [profiles, passports, sessions, snapshots] = await Promise.all([
      db.from('profiles').select('id,role,badges,bio').eq('role', 'STUDENT'),
      db.from('passports').select('user_id,platform_stats,score'),
      db.from('session_requests').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
      db.from('snapshots').select('user_id,date,score').gte('date', startDate.toISOString().slice(0, 10)).order('date').limit(10000)
    ]);
    const students = throwIfError(profiles).filter(profile => !String(profile.bio || '').startsWith('[DEVSWAP_SAMPLE]'));
    const studentIds = new Set(students.map(student => student.id));
    const allPassports = throwIfError(passports).filter(passport => studentIds.has(passport.user_id));
    throwIfError(sessions);
    const historyRows = throwIfError(snapshots).filter(row => studentIds.has(row.user_id));
    const totalSessions = sessions.count || 0;
    const verifiedMentors = students.filter(student => (student.badges || []).some(badge => badge.id === 'verified_mentor')).length;
    const scoredPassports = allPassports.filter(passport => Number.isFinite(passport.score));
    const averageScore = scoredPassports.length
      ? Math.round(scoredPassports.reduce((sum, passport) => sum + passport.score, 0) / scoredPassports.length)
      : 0;
    const problemsSolved = allPassports.reduce((total, passport) => {
      const stats = passport.platform_stats || {};
      return total + Number(stats.leetcode?.connected && !stats.leetcode?.isSelfReported ? stats.leetcode.totalSolved || 0 : 0);
    }, 0);
    const format = value => value >= 1000 ? `+${Math.round(value / 1000)}K` : String(value);
    const daily = new Map();
    historyRows.forEach(({ date, score }) => {
      const value = daily.get(date) || { total: 0, count: 0 };
      value.total += score;
      value.count += 1;
      daily.set(date, value);
    });
    const growthHistory = [...daily.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, score: Math.round(value.total / value.count) }));
    return res.json({
      totalStudents: students.length,
      verifiedMentors,
      averageScore,
      sessionsConducted: totalSessions || 0,
      sessionsConductedFormatted: format(totalSessions || 0),
      problemsSolved,
      problemsSolvedFormatted: format(problemsSolved),
      growthHistory
    });
  } catch (error) {
    console.error('[GetPlatformStats Error]', error.message);
    return res.status(500).json({ message: 'Could not load platform statistics' });
  }
}

module.exports = { getPlatformStats };
