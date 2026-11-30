/**
 * Skill Score Calculation Module
 * 
 * Final Score (0-100) = 0.35 * LeetCodeScore + 0.35 * CodeforcesScore + 0.30 * GitHubScore
 * 
 * Rules:
 * - If user has NOT connected any handles, the score is strictly 0.
 * - Only verified connected platforms contribute to the score.
 * - Topic strengths and weaknesses are strictly computed from verified solved problems.
 */

// Canonical 12 CS Placement Topic Tags
const CANONICAL_TOPICS = [
  'Arrays',
  'Strings',
  'Graphs',
  'Trees',
  'DP',
  'Greedy',
  'Binary Search',
  'Math',
  'Recursion/Backtracking',
  'Sorting',
  'Hashing',
  'SQL'
];

// Mapping raw platform tags to canonical topics
const TAG_MAP = {
  'array': 'Arrays',
  'arrays': 'Arrays',
  'string': 'Strings',
  'strings': 'Strings',
  'graph': 'Graphs',
  'graphs': 'Graphs',
  'dfs and similar': 'Graphs',
  'shortest paths': 'Graphs',
  'tree': 'Trees',
  'trees': 'Trees',
  'binary tree': 'Trees',
  'binary search tree': 'Trees',
  'dp': 'DP',
  'dynamic programming': 'DP',
  'greedy': 'Greedy',
  'binary search': 'Binary Search',
  'math': 'Math',
  'number theory': 'Math',
  'combinatorics': 'Math',
  'geometry': 'Math',
  'backtracking': 'Recursion/Backtracking',
  'recursion': 'Recursion/Backtracking',
  'sorting': 'Sorting',
  'hash table': 'Hashing',
  'hashing': 'Hashing',
  'database': 'SQL',
  'sql': 'SQL'
};

function calculateLeetCodeScore(stats = {}) {
  if (!stats || !stats.connected) return 0;

  const easy = Number(stats.easySolved) || 0;
  const medium = Number(stats.mediumSolved) || 0;
  const hard = Number(stats.hardSolved) || 0;
  const rating = Number(stats.contestRating) || 0;

  const rawPoints = (easy * 1) + (medium * 3) + (hard * 5);
  if (rawPoints === 0 && rating === 0) return 0;

  const baseScore = Math.min(85, (rawPoints / 1000) * 85);

  let ratingBonus = 0;
  if (rating > 1400) {
    ratingBonus = Math.min(15, ((rating - 1400) / 700) * 15);
  }

  return Math.max(0, Math.min(100, Math.round(baseScore + ratingBonus)));
}

function calculateCodeforcesScore(stats = {}) {
  if (!stats || !stats.connected) return 0;

  const rating = Number(stats.rating) || 0;
  const solvedCount = Number(stats.solvedCount) || 0;

  if (rating === 0 && solvedCount === 0) return 0;

  let baseRatingScore = 0;
  if (rating <= 0) {
    baseRatingScore = 0;
  } else if (rating <= 800) {
    baseRatingScore = (rating / 800) * 10;
  } else if (rating <= 1200) {
    baseRatingScore = 10 + ((rating - 800) / 400) * 25;
  } else if (rating <= 1600) {
    baseRatingScore = 35 + ((rating - 1200) / 400) * 25;
  } else if (rating <= 1900) {
    baseRatingScore = 60 + ((rating - 1600) / 300) * 20;
  } else if (rating <= 2400) {
    baseRatingScore = 80 + ((rating - 1900) / 500) * 20;
  } else {
    baseRatingScore = 100;
  }

  const solvedBonus = Math.min(15, (solvedCount / 300) * 15);
  return Math.max(0, Math.min(100, Math.round((baseRatingScore * 0.85) + solvedBonus)));
}

function calculateGitHubScore(stats = {}) {
  if (!stats || !stats.connected) return 0;

  const repos = Number(stats.publicRepos) || 0;
  const stars = Number(stats.starsReceived) || 0;

  if (repos === 0 && stars === 0) return 0;

  const repoScore = Math.min(1, repos / 25) * 70;
  const starScore = Math.min(1, stars / 50) * 30;

  return Math.max(0, Math.min(100, Math.round(repoScore + starScore)));
}

function analyzeTopics(topicCounts = {}) {
  const counts = {};
  let totalSolvedAcrossTopics = 0;

  CANONICAL_TOPICS.forEach(topic => {
    const c = Number(topicCounts[topic]) || 0;
    counts[topic] = c;
    totalSolvedAcrossTopics += c;
  });

  if (totalSolvedAcrossTopics === 0) {
    return {
      strongTopics: [],
      weakTopics: [],
      topicCounts: counts
    };
  }

  // Sort topics by solved count descending
  const sorted = [...CANONICAL_TOPICS].sort((a, b) => counts[b] - counts[a]);

  // Strong: only topics with at least 1 solved problem
  const strong = sorted.filter(t => counts[t] > 0).slice(0, 3);
  // Weak: lowest solved count topics
  const weak = sorted.slice(-3).reverse();

  return {
    strongTopics: strong,
    weakTopics: weak,
    topicCounts: counts
  };
}

function calculateOverallScore(platformStats = {}, rawTopicCounts = {}) {
  const hasLC = platformStats.leetcode && platformStats.leetcode.connected;
  const hasCF = platformStats.codeforces && platformStats.codeforces.connected;
  const hasGH = platformStats.github && platformStats.github.connected;

  // If no platforms are connected, score is strictly 0
  if (!hasLC && !hasCF && !hasGH) {
    return {
      score: 0,
      subScores: { leetcode: 0, codeforces: 0, github: 0 },
      strongTopics: [],
      weakTopics: [],
      topicCounts: {}
    };
  }

  const lcScore = hasLC ? calculateLeetCodeScore(platformStats.leetcode) : 0;
  const cfScore = hasCF ? calculateCodeforcesScore(platformStats.codeforces) : 0;
  const ghScore = hasGH ? calculateGitHubScore(platformStats.github) : 0;

  let totalWeight = 0;
  let weightedSum = 0;

  if (hasLC) {
    totalWeight += 0.35;
    weightedSum += (lcScore * 0.35);
  }
  if (hasCF) {
    totalWeight += 0.35;
    weightedSum += (cfScore * 0.35);
  }
  if (hasGH) {
    totalWeight += 0.30;
    weightedSum += (ghScore * 0.30);
  }

  const finalScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  const { strongTopics, weakTopics, topicCounts } = analyzeTopics(rawTopicCounts);

  return {
    score: Math.min(100, Math.max(0, finalScore)),
    subScores: {
      leetcode: lcScore,
      codeforces: cfScore,
      github: ghScore
    },
    strongTopics,
    weakTopics,
    topicCounts
  };
}

module.exports = {
  CANONICAL_TOPICS,
  TAG_MAP,
  calculateLeetCodeScore,
  calculateCodeforcesScore,
  calculateGitHubScore,
  analyzeTopics,
  calculateOverallScore
};
