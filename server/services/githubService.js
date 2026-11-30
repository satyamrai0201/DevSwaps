const axios = require('axios');

// 1-Hour in-memory cache to prevent hitting rate limits
const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Fetch real GitHub user profile and repository statistics.
 * If username is not provided, returns disconnected state with 0 score.
 */
async function fetchGitHubStats(username) {
  if (!username || !username.trim()) {
    return {
      connected: false,
      username: '',
      publicRepos: 0,
      starsReceived: 0,
      starsSampledRepos: 0,
      languages: [],
      isSelfReported: false
    };
  }

  const cleanUsername = username.trim();
  const cacheKey = `gh_${cleanUsername.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
    return cached.data;
  }

  const headers = {
    'User-Agent': 'DevSwap-Skill-Passport/1.0',
    'Accept': 'application/vnd.github.v3+json'
  };

  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const userRes = await axios.get(`https://api.github.com/users/${encodeURIComponent(cleanUsername)}`, {
      headers,
      timeout: 8000
    });

    const reposRes = await axios.get(`https://api.github.com/users/${encodeURIComponent(cleanUsername)}/repos?per_page=100&sort=pushed`, {
      headers,
      timeout: 8000
    });

    const repos = Array.isArray(reposRes.data) ? reposRes.data : [];
    let starsReceived = 0;
    const languages = new Set();

    repos.forEach(repo => {
      starsReceived += (repo.stargazers_count || 0);
      if (repo.language) languages.add(repo.language);
    });

    const stats = {
      connected: true,
      username: cleanUsername,
      publicRepos: userRes.data.public_repos ?? repos.length,
      starsReceived,
      starsSampledRepos: repos.length,
      languages: Array.from(languages).slice(0, 5),
      isSelfReported: false
    };

    cache.set(cacheKey, { timestamp: Date.now(), data: stats });
    return stats;
  } catch (err) {
    console.warn(`[GitHub API] Notice for ${cleanUsername}: ${err.message}`);
    // If user does not exist or API fails, do NOT invent fake data
    return {
      connected: false,
      username: cleanUsername,
      error: err.response?.status === 404 ? 'User not found on GitHub' : 'GitHub API unavailable',
      publicRepos: 0,
      starsReceived: 0,
      starsSampledRepos: 0,
      languages: [],
      isSelfReported: false
    };
  }
}

module.exports = {
  fetchGitHubStats
};
