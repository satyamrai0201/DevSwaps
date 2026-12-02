const axios = require('axios');
const { TAG_MAP } = require('./skillScoreService');

const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

const USER_PROFILE_QUERY = `
query getUserProfile($username: String!) {
  matchedUser(username: $username) {
    username
    submitStatsGlobal {
      acSubmissionNum {
        difficulty
        count
      }
    }
    profile {
      ranking
    }
  }
  userContestRanking(username: $username) {
    rating
    globalRanking
  }
  recentAcSubmissionList(username: $username, limit: 30) {
    title
    timestamp
  }
  matchedUserQuestionProgress: matchedUser(username: $username) {
    tagProblemCounts {
      advanced {
        tagName
        tagSlug
        problemsSolved
      }
      intermediate {
        tagName
        tagSlug
        problemsSolved
      }
      fundamental {
        tagName
        tagSlug
        problemsSolved
      }
    }
  }
}
`;

/**
 * Fetch real LeetCode profile statistics via public GraphQL endpoint.
 * If username is not provided, returns disconnected state with 0 score.
 */
async function fetchLeetCodeStats(username) {
  if (!username || !username.trim()) {
    return {
      connected: false,
      username: '',
      totalSolved: 0,
      easySolved: 0,
      mediumSolved: 0,
      hardSolved: 0,
      contestRating: 0,
      globalRank: 0,
      topicBreakdown: {},
      isSelfReported: false
    };
  }

  const cleanUsername = username.trim();
  const cacheKey = `lc_${cleanUsername.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
    return cached.data;
  }

  try {
    const response = await axios.post(
      'https://leetcode.com/graphql',
      {
        query: USER_PROFILE_QUERY,
        variables: { username: cleanUsername }
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Referer': 'https://leetcode.com',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        },
        timeout: 8000
      }
    );

    const data = response.data?.data;
    if (!data || !data.matchedUser) {
      throw new Error('LeetCode user not found or private profile');
    }

    const subCounts = data.matchedUser.submitStatsGlobal?.acSubmissionNum || [];
    let totalSolved = 0, easySolved = 0, mediumSolved = 0, hardSolved = 0;

    subCounts.forEach(item => {
      if (item.difficulty === 'All') totalSolved = item.count;
      if (item.difficulty === 'Easy') easySolved = item.count;
      if (item.difficulty === 'Medium') mediumSolved = item.count;
      if (item.difficulty === 'Hard') hardSolved = item.count;
    });

    const contestRating = Math.round(data.userContestRanking?.rating || 0);
    const globalRank = data.matchedUser.profile?.ranking || 0;
    const recentSubmissionDates = (data.recentAcSubmissionList || [])
      .map(item => new Date(Number(item.timestamp) * 1000).toISOString());

    // Process tag solved counts
    const topicBreakdown = {};
    const tagsObj = data.matchedUserQuestionProgress?.tagProblemCounts || {};
    const allTagLists = [
      ...(tagsObj.fundamental || []),
      ...(tagsObj.intermediate || []),
      ...(tagsObj.advanced || [])
    ];

    allTagLists.forEach(tag => {
      const canonical = TAG_MAP[String(tag.tagName || '').toLowerCase()] || TAG_MAP[String(tag.tagSlug || '').toLowerCase()];
      if (canonical) {
        topicBreakdown[canonical] = (topicBreakdown[canonical] || 0) + (tag.problemsSolved || 0);
      }
    });

    const stats = {
      connected: true,
      username: cleanUsername,
      totalSolved,
      easySolved,
      mediumSolved,
      hardSolved,
      contestRating,
      globalRank,
      recentSubmissionDates,
      topicBreakdown,
      isSelfReported: false
    };

    cache.set(cacheKey, { timestamp: Date.now(), data: stats });
    return stats;
  } catch (err) {
    console.warn(`[LeetCode GraphQL] Notice for ${cleanUsername}: ${err.message}`);
    const unavailable = !err.response || err.response.status === 429 || err.response.status >= 500;
    return {
      connected: false,
      username: cleanUsername,
      error: unavailable ? 'LeetCode API unavailable' : 'LeetCode user not found or private',
      totalSolved: 0,
      easySolved: 0,
      mediumSolved: 0,
      hardSolved: 0,
      contestRating: 0,
      globalRank: 0,
      topicBreakdown: {},
      isSelfReported: false
    };
  }
}

module.exports = {
  fetchLeetCodeStats
};
