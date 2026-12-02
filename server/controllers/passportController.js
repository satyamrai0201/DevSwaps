const { getSupabase, throwIfError, isMissingColumn } = require('../services/supabase');
const { CANONICAL_TOPICS } = require('../services/skillScoreService');
const { fetchGitHubStats } = require('../services/githubService');
const { fetchLeetCodeStats } = require('../services/leetcodeService');
const { calculateOverallScore } = require('../services/skillScoreService');
const { suggestLearningSkills } = require('../services/projectSkillService');
const { recomputePortfolioEvidence } = require('../services/passportScoringService');

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const emptyPlatformStats = () => ({
  github: { connected: false, username: '' },
  leetcode: { connected: false, username: '' }
});
const mapPassport = row => row && ({
  ...row, _id: row.user_id, userId: row.user_id,
  subScores: row.sub_scores, platformStats: row.platform_stats, scoreBreakdown: row.score_breakdown,
  confidence: row.score_breakdown?.confidence || 'Low', verifiedCoverage: row.score_breakdown?.verifiedCoverage || 0,
  skillSuggestions: row.skill_suggestions || { canTeach: [], wantToLearn: [], all: [] },
  strongTopics: row.strong_topics, weakTopics: row.weak_topics,
  topicCounts: row.topic_counts, lastSyncedAt: row.last_synced_at
});
async function savePassport(db, fields) {
  let result = await db.from('passports').upsert(fields, { onConflict: 'user_id' }).select('*').single();
  if (result.error && (isMissingColumn(result.error) && /score_breakdown|skill_suggestions/.test(result.error.message || ''))) {
    const compatible = { ...fields };
    delete compatible.score_breakdown;
    delete compatible.skill_suggestions;
    result = await db.from('passports').upsert(compatible, { onConflict: 'user_id' }).select('*').single();
  }
  return throwIfError(result);
}

async function syncPassport(req, res) {
  try {
    const userId = req.user._id;
    const db = getSupabase();
    const stored = throwIfError(await db.from('passports').select('last_synced_at,platform_stats,topic_counts').eq('user_id', userId).maybeSingle());
    const lastSync = stored?.last_synced_at ? Date.parse(stored.last_synced_at) : 0;
    const handles = req.user.handles || {};
    const hasHandles = ['github', 'leetcode'].some(platform => Boolean(handles[platform]?.trim()));
    const previous = stored?.platform_stats || {};
    const hasChangedHandle = ['github', 'leetcode'].some(platform => {
      const saved = previous[platform];
      const savedHandle = saved?.username;
      return Boolean(handles[platform]?.trim()) && (saved?.isSelfReported || savedHandle !== handles[platform].trim());
    });
    if (hasHandles && !hasChangedHandle && lastSync && Date.now() - lastSync < RATE_LIMIT_WINDOW_MS) {
      const minutes = Math.ceil((RATE_LIMIT_WINDOW_MS - (Date.now() - lastSync)) / 60000);
      return res.status(429).json({ message: `Please wait ${minutes} minute(s) before refreshing again.` });
    }

    const [github, leetcode] = await Promise.all([
      fetchGitHubStats(handles.github), fetchLeetCodeStats(handles.leetcode)
    ]);
    const keepKnownDataOnTransientFailure = (live, old, handle) => {
      if (live.connected) return live;
      const oldHandle = old?.username || old?.handle;
      if (old?.isSelfReported && (!handle || oldHandle === 'self-reported' || oldHandle === handle)) {
        return { ...old, ...(live.error ? { syncWarning: live.error } : {}) };
      }
      const isTransient = /API unavailable|temporarily unavailable|rate limit/i.test(live.error || '');
      return isTransient && old?.connected ? { ...old, syncWarning: live.error } : live;
    };
    const platformStats = {
      github: keepKnownDataOnTransientFailure(github, previous.github, handles.github),
      leetcode: keepKnownDataOnTransientFailure(leetcode, previous.leetcode, handles.leetcode)
    };
    const topics = {};
    for (const stats of [leetcode]) {
      for (const [topic, count] of Object.entries(stats?.topicBreakdown || {})) {
        topics[topic] = (topics[topic] || 0) + Number(count || 0);
      }
    }
    const hasTopicEvidence = Object.keys(topics).length > 0;
    if (!hasTopicEvidence && Object.values(platformStats).some(platform => platform.connected)) Object.assign(topics, stored?.topic_counts || {});
    const projects = throwIfError(await db.from('student_projects').select('*').eq('user_id', userId).neq('visibility', 'private'));
    const calculated = calculateOverallScore(platformStats, topics, [
      ...(platformStats.github?.projects || []), ...projects
    ]);
    const skillSuggestions = suggestLearningSkills([...(platformStats.github?.projects || []), ...projects], req.user.targetRoles || []);
    let row = await savePassport(db, {
      user_id: userId, score: calculated.score, sub_scores: calculated.subScores,
      score_breakdown: calculated.scoreBreakdown,
      skill_suggestions: { ...skillSuggestions, confirmed: req.user.confirmedSkills || [] },
      platform_stats: platformStats, strong_topics: calculated.strongTopics,
      weak_topics: calculated.weakTopics, topic_counts: calculated.topicCounts,
      last_synced_at: new Date().toISOString()
    });
    try { row = await recomputePortfolioEvidence(userId); } catch (error) { if (!isMissingColumn(error)) throw error; }
    const today = new Date().toISOString().slice(0, 10);
    throwIfError(await db.from('snapshots').upsert({
      user_id: userId, date: today, score: calculated.score, topic_counts: calculated.topicCounts
    }, { onConflict: 'user_id,date' }));
    return res.json({ message: 'Passport synced with platform data', passport: mapPassport(row) });
  } catch (error) {
    console.error('[SyncPassport Error]', error.message);
    return res.status(500).json({ message: 'Failed to sync passport' });
  }
}

async function getMyPassport(req, res) {
  try {
    const db = getSupabase();
    let row = throwIfError(await db.from('passports').select('*').eq('user_id', req.user._id).maybeSingle());
    if (!row) row = throwIfError(await db.from('passports').insert({
      user_id: req.user._id, platform_stats: emptyPlatformStats(),
      topic_counts: Object.fromEntries(CANONICAL_TOPICS.map(topic => [topic, 0]))
    }).select('*').single());
    return res.json(mapPassport(row));
  } catch (error) {
    console.error('[GetMyPassport Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch passport' });
  }
}

async function getPublicPassport(req, res) {
  try {
    const db = getSupabase();
    const { identifier } = req.params;
    let profile = null;
    if (/^[0-9a-f-]{36}$/i.test(identifier)) {
      profile = throwIfError(await db.from('profiles').select('*').eq('id', identifier).maybeSingle());
    } else {
      for (const platform of ['github', 'leetcode']) {
        profile = throwIfError(await db.from('profiles').select('*').eq('role', 'STUDENT')
          .eq(`handles->>${platform}`, identifier).maybeSingle());
        if (profile) break;
      }
    }
    if (!profile || profile.role !== 'STUDENT') return res.status(404).json({ message: 'Student passport not found' });
    if (String(profile.bio || '').startsWith('[DEVSWAP_SAMPLE]')) return res.status(404).json({ message: 'Sample preview profiles do not have public passports' });
    const row = throwIfError(await db.from('passports').select('*').eq('user_id', profile.id).maybeSingle());
    if (!row) return res.status(404).json({ message: 'Passport not yet generated' });
    const projects = throwIfError(await db.from('student_projects').select('id,title,summary,description,skills,role,repo_url,live_url,cover_url,updated_at')
      .eq('user_id', profile.id).eq('visibility', 'public').order('updated_at', { ascending: false }).limit(30));
    return res.json({
      user: {
        _id: profile.id, name: profile.name, college: profile.college,
        gradYear: profile.grad_year, avatar: profile.avatar, badges: profile.badges,
        reputation: profile.reputation, handles: profile.handles
      },
      passport: mapPassport(row), projects
    });
  } catch (error) {
    console.error('[GetPublicPassport Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch public passport' });
  }
}

async function getHistory(req, res) {
  try {
    const range = req.query.range || '1m';
    const now = new Date();
    const start = new Date(now);
    const rangeDays = { '3d': 3, '1w': 7, '1m': 30, '3m': 90, '6m': 180, '1y': 365 };
    start.setDate(start.getDate() - (rangeDays[range] || 30));
    const rows = throwIfError(await getSupabase().from('snapshots').select('date,score')
      .eq('user_id', req.user._id).gte('date', start.toISOString().slice(0, 10)).order('date'));
    return res.json({ range, history: rows.map(row => ({ date: row.date, score: row.score })) });
  } catch (error) {
    console.error('[GetHistory Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch history' });
  }
}

async function selfReportStats(req, res) {
  try {
    const { platform, stats = {} } = req.body;
    if (!['leetcode', 'github'].includes(platform)) return res.status(400).json({ message: 'Choose GitHub or LeetCode' });
    const db = getSupabase();
    const existing = throwIfError(await db.from('passports').select('*').eq('user_id', req.user._id).maybeSingle());
    const platformStats = { ...emptyPlatformStats(), ...(existing?.platform_stats || {}) };
    const number = value => Math.max(0, Math.min(1000000, Number(value) || 0));
    if (platform === 'leetcode') {
      const easySolved = number(stats.easySolved), mediumSolved = number(stats.mediumSolved), hardSolved = number(stats.hardSolved);
      platformStats.leetcode = { connected: true, username: req.user.handles?.leetcode || 'self-reported', easySolved, mediumSolved, hardSolved, totalSolved: easySolved + mediumSolved + hardSolved, contestRating: number(stats.contestRating), isSelfReported: true };
    } else {
      platformStats.github = { connected: true, username: req.user.handles?.github || 'self-reported', publicRepos: number(stats.publicRepos), starsReceived: number(stats.starsReceived), isSelfReported: true };
    }
    const currentTopics = existing?.topic_counts || {};
    const topicCounts = Object.fromEntries(CANONICAL_TOPICS.map(topic => [
      topic,
      number(stats.topicCounts?.[topic] ?? currentTopics[topic] ?? 0)
    ]));
    const projects = throwIfError(await db.from('student_projects').select('*').eq('user_id', req.user._id).neq('visibility', 'private'));
    const score = calculateOverallScore(platformStats, topicCounts, projects);
    const row = await savePassport(db, {
      user_id: req.user._id, score: score.score, sub_scores: score.subScores, score_breakdown: score.scoreBreakdown,
      skill_suggestions: { ...suggestLearningSkills(projects, req.user.targetRoles || []), confirmed: req.user.confirmedSkills || [] },
      platform_stats: platformStats, strong_topics: score.strongTopics,
      weak_topics: score.weakTopics, topic_counts: score.topicCounts
    });
    return res.json({ message: 'Self-reported stats saved', passport: mapPassport(row) });
  } catch (error) {
    console.error('[SelfReport Error]', error.message);
    return res.status(500).json({ message: 'Failed to update self-reported stats' });
  }
}

module.exports = { syncPassport, getMyPassport, getPublicPassport, getHistory, selfReportStats };
