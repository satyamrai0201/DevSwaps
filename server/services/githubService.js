const axios = require('axios');

// 1-Hour in-memory cache to prevent hitting rate limits
const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;
const repositoryCache = new Map();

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
    const publicWork = repos.filter(repo => !repo.fork && !repo.archived).slice(0, 5);
    const projects = await Promise.all(publicWork.map(async repo => {
      const [readme, commits] = await Promise.allSettled([
        axios.get(`https://api.github.com/repos/${encodeURIComponent(cleanUsername)}/${encodeURIComponent(repo.name)}/readme`, { headers, timeout: 6000 }),
        axios.get(`https://api.github.com/repos/${encodeURIComponent(cleanUsername)}/${encodeURIComponent(repo.name)}/commits?per_page=30`, { headers, timeout: 6000 })
      ]);
      const commitDates = commits.status === 'fulfilled' && Array.isArray(commits.value.data)
        ? commits.value.data.map(item => item.commit?.committer?.date || item.commit?.author?.date).filter(Boolean) : [];
      let readmeContent = '';
      if (readme.status === 'fulfilled' && readme.value.data?.content) {
        try { readmeContent = Buffer.from(readme.value.data.content, 'base64').toString('utf8').slice(0, 8000); } catch { /* malformed README data is simply not evidence */ }
      }
      return { name: repo.name, title: repo.name, description: repo.description || '', summary: repo.description || '', skills: [...new Set([repo.language, ...(repo.topics || [])].filter(Boolean))], topics: repo.topics || [], hasReadme: readme.status === 'fulfilled', readme: readmeContent, liveUrl: repo.homepage || '', repoUrl: repo.html_url, pushedAt: repo.pushed_at, stars: repo.stargazers_count || 0, forks: repo.forks_count || 0, commitDates };
    }));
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
      projects,
      lastActivityAt: repos.map(repo => repo.pushed_at).filter(Boolean).sort().at(-1) || null,
      activeMonths: new Set(projects.flatMap(project => project.commitDates).map(value => String(value).slice(0, 7))).size,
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
  fetchGitHubStats,
  async fetchGitHubRepositoryEvidence(repoUrl) {
    let parsed;
    try { parsed = new URL(repoUrl); } catch { return null; }
    if (!['github.com','www.github.com'].includes(parsed.hostname.toLowerCase())) return null;
    const [owner, repoName] = parsed.pathname.split('/').filter(Boolean);
    if (!owner || !repoName) return null;
    const key = `${owner.toLowerCase()}/${repoName.toLowerCase()}`;
    const cached = repositoryCache.get(key);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) return cached.data;
    const headers = { 'User-Agent': 'DevSwap-Skill-Passport/1.0', 'Accept': 'application/vnd.github.v3+json' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `token ${process.env.GITHUB_TOKEN}`;
    try {
      const [repo, readme, commits] = await Promise.all([
        axios.get(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName.replace(/\.git$/i,''))}`, { headers, timeout: 7000 }),
        axios.get(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName.replace(/\.git$/i,''))}/readme`, { headers, timeout: 7000 }).catch(() => null),
        axios.get(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName.replace(/\.git$/i,''))}/commits?per_page=30`, { headers, timeout: 7000 }).catch(() => ({ data: [] }))
      ]);
      let readmeText = '';
      if (readme?.data?.content) { try { readmeText = Buffer.from(readme.data.content, 'base64').toString('utf8').slice(0, 8000); } catch { /* ignore malformed content */ } }
      const data = {
        connected: true, title: repo.data.name, description: repo.data.description || '',
        skills: [...new Set([repo.data.language, ...(repo.data.topics || [])].filter(Boolean))],
        hasReadme: Boolean(readme), readme: readmeText, liveUrl: repo.data.homepage || '',
        pushedAt: repo.data.pushed_at, stars: repo.data.stargazers_count || 0, forks: repo.data.forks_count || 0,
        commitDates: (commits.data || []).map(commit => commit.commit?.committer?.date || commit.commit?.author?.date).filter(Boolean),
        repoUrl: repo.data.html_url
      };
      repositoryCache.set(key, { timestamp: Date.now(), data });
      return data;
    } catch (error) {
      console.warn(`[GitHub repository evidence] ${key}: ${error.message}`);
      return null;
    }
  }
};
