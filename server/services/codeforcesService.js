const axios = require('axios');
const { TAG_MAP } = require('./skillScoreService');

const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Fetch real Codeforces user info and solved problem submissions.
 * If handle is not provided, returns disconnected state with 0 score.
 */
async function fetchCodeforcesStats(handle) {
  if (!handle || !handle.trim()) {
    return {
      connected: false,
      handle: '',
      rating: 0,
      maxRating: 0,
      rank: 'unrated',
      solvedCount: 0,
      solvedCountWindow: 200,
      topicBreakdown: {},
      isSelfReported: false
    };
  }

  const cleanHandle = handle.trim();
  const cacheKey = `cf_${cleanHandle.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
    return cached.data;
  }

  try {
    const infoRes = await axios.get(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(cleanHandle)}`, {
      timeout: 8000
    });

    if (infoRes.data.status !== 'OK' || !infoRes.data.result.length) {
      throw new Error('Codeforces user not found');
    }

    const userInfo = infoRes.data.result[0];

    // Fetch user submission status
    const statusRes = await axios.get(`https://codeforces.com/api/user.status?handle=${encodeURIComponent(cleanHandle)}&from=1&count=200`, {
      timeout: 8000
    });

    const solvedProblems = new Set();
    const topicBreakdown = {};

    if (statusRes.data.status === 'OK') {
      const submissions = statusRes.data.result || [];
      submissions.forEach(sub => {
        if (sub.verdict === 'OK' && sub.problem) {
          const problemId = `${sub.problem.contestId}_${sub.problem.index}`;
          if (!solvedProblems.has(problemId)) {
            solvedProblems.add(problemId);
            if (Array.isArray(sub.problem.tags)) {
              sub.problem.tags.forEach(tag => {
                const canonical = TAG_MAP[tag.toLowerCase()];
                if (canonical) {
                  topicBreakdown[canonical] = (topicBreakdown[canonical] || 0) + 1;
                }
              });
            }
          }
        }
      });
    }

    const stats = {
      connected: true,
      handle: cleanHandle,
      rating: userInfo.rating || 0,
      maxRating: userInfo.maxRating || 0,
      rank: userInfo.rank || 'unrated',
      solvedCount: solvedProblems.size,
      solvedCountWindow: 200,
      topicBreakdown,
      isSelfReported: false
    };

    cache.set(cacheKey, { timestamp: Date.now(), data: stats });
    return stats;
  } catch (err) {
    console.warn(`[Codeforces API] Notice for ${cleanHandle}: ${err.message}`);
    const unavailable = !err.response || err.response.status === 429 || err.response.status >= 500;
    return {
      connected: false,
      handle: cleanHandle,
      error: unavailable ? 'Codeforces API unavailable' : 'Codeforces handle not found',
      rating: 0,
      maxRating: 0,
      rank: 'unrated',
      solvedCount: 0,
      solvedCountWindow: 200,
      topicBreakdown: {},
      isSelfReported: false
    };
  }
}

module.exports = {
  fetchCodeforcesStats
};
