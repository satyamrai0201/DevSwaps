/**
 * Skill Passport scoring. Keep source and project scoring here so API refreshes,
 * portfolio edits, and tests all use the same documented formula.
 *
 * Each available source is scored independently from 0–100. The overall score
 * starts with the strongest source and adds a small, weighted corroboration
 * bonus for each other available source. This avoids missing-source zeros and
 * guarantees that adding an independent source cannot lower the score.
 */
const CANONICAL_TOPICS = ['Arrays','Strings','Graphs','Trees','DP','Greedy','Binary Search','Math','Recursion/Backtracking','Sorting','Hashing','SQL'];
const TAG_MAP = {
  array:'Arrays', arrays:'Arrays', string:'Strings', strings:'Strings', graph:'Graphs', graphs:'Graphs',
  'dfs and similar':'Graphs', 'shortest paths':'Graphs', tree:'Trees', trees:'Trees', 'binary tree':'Trees',
  'binary search tree':'Trees', dp:'DP', 'dynamic programming':'DP', greedy:'Greedy', 'binary search':'Binary Search',
  math:'Math', 'number theory':'Math', combinatorics:'Math', geometry:'Math', backtracking:'Recursion/Backtracking',
  recursion:'Recursion/Backtracking', sorting:'Sorting', 'hash table':'Hashing', hashing:'Hashing', database:'SQL', sql:'SQL'
};

const SOURCE_WEIGHTS = Object.freeze({ github: 0.40, leetcode: 0.35, projects: 0.25 });
const CORROBORATION_BONUS_MAX = 15;
const PROJECT_SIGNAL_WEIGHTS = Object.freeze({ description: 0.20, techStack: 0.18, readme: 0.18, liveDemo: 0.14, history: 0.24, community: 0.06 });
const clamp = n => Math.max(0, Math.min(100, Number.isFinite(Number(n)) ? Number(n) : 0));
const asDate = value => value ? Date.parse(value) : NaN;

function recencyScore(value, { freshDays = 30, staleDays = 365 } = {}) {
  const timestamp = asDate(value);
  if (!Number.isFinite(timestamp)) return 0;
  const ageDays = Math.max(0, (Date.now() - timestamp) / 86400000);
  return clamp(100 * (1 - Math.max(0, ageDays - freshDays) / (staleDays - freshDays)));
}

function calculateProjectScore(project = {}) {
  const githubEvidence = project.github_evidence || {};
  const text = `${project.description || project.summary || githubEvidence.description || ''}`.trim();
  const description = clamp(text.length / 2.4); // 240 useful characters reaches full credit.
  const stack = [...new Set([...(project.skills || []), ...(project.topics || []), ...(githubEvidence.skills || [])])];
  const techStack = clamp(stack.filter(Boolean).length * 20);
  const readmeText = `${project.readme || project.readmeContent || githubEvidence.readme || ''}`.trim();
  const readme = project.hasReadme === true || githubEvidence.hasReadme === true ? clamp(readmeText ? readmeText.length / 8 : 70) : 0;
  const liveDemo = /^https?:\/\//i.test(project.liveUrl || project.live_url || project.homepage || githubEvidence.liveUrl || '') ? 100 : 0;
  const commits = Array.isArray(project.commitDates) ? project.commitDates : Array.isArray(project.commit_dates) ? project.commit_dates : githubEvidence.commitDates || [];
  const dates = commits.map(asDate).filter(Number.isFinite);
  const activeMonths = new Set(dates.map(value => new Date(value).toISOString().slice(0, 7))).size;
  const pushedAt = project.pushedAt || project.updated_at || project.updatedAt || githubEvidence.pushedAt;
  const recency = recencyScore(pushedAt, { freshDays: 45, staleDays: 730 });
  const consistency = dates.length ? clamp(activeMonths * 18 + Math.min(dates.length, 10) * 2) : recency * 0.6;
  const history = Math.round(0.55 * recency + 0.45 * consistency);
  const stars = Math.max(0, Number(project.stars ?? project.stargazers_count ?? githubEvidence.stars) || 0);
  const forks = Math.max(0, Number(project.forks ?? project.forks_count ?? githubEvidence.forks) || 0);
  const community = clamp(Math.log1p(stars + forks) / Math.log(101) * 100);
  const breakdown = { description: Math.round(description), techStack: Math.round(techStack), readme: Math.round(readme), liveDemo: Math.round(liveDemo), history, community: Math.round(community) };
  const score = Math.round(Object.entries(PROJECT_SIGNAL_WEIGHTS).reduce((sum, [key, weight]) => sum + breakdown[key] * weight, 0));
  const why = Object.entries(breakdown).filter(([, value]) => value >= 60).map(([key]) => ({ description:'Description is specific', techStack:'Technology stack is clear', readme:'README provides implementation detail', liveDemo:'Includes a live demo', history:'Shows recent, sustained development', community:'Has community engagement' }[key]));
  return { score, breakdown, why, skills: [...new Set(stack.map(String).map(value => value.trim()).filter(Boolean))] };
}

function calculateGitHubScore(stats = {}) {
  if (!stats.connected || stats.isSelfReported) return null;
  const repos = Array.isArray(stats.projects) ? stats.projects : [];
  const scored = repos.map(calculateProjectScore);
  const projectDepth = scored.length ? scored.reduce((sum, project) => sum + project.score, 0) / scored.length : 0;
  const lastActivity = stats.lastActivityAt || repos.map(repo => repo.pushedAt).filter(Boolean).sort().at(-1);
  const recent = recencyScore(lastActivity);
  const activityMonths = Number(stats.activeMonths) || 0;
  const consistency = clamp(activityMonths * 12.5);
  const verifiedEvidence = clamp(Math.min(repos.length, 8) * 12.5);
  const depth = projectDepth;
  return Math.round(0.30 * recent + 0.25 * consistency + 0.30 * depth + 0.15 * verifiedEvidence);
}

function calculateLeetCodeScore(stats = {}) {
  if (!stats.connected || stats.isSelfReported) return null;
  const easy = Math.max(0, Number(stats.easySolved) || 0);
  const medium = Math.max(0, Number(stats.mediumSolved) || 0);
  const hard = Math.max(0, Number(stats.hardSolved) || 0);
  const depth = clamp(Math.min(easy, 100) * 0.15 + Math.min(medium, 80) * 0.55 + Math.min(hard, 30) * 1.0);
  const rating = clamp(((Number(stats.contestRating) || 0) - 900) / 16);
  const dates = Array.isArray(stats.recentSubmissionDates) ? stats.recentSubmissionDates.map(asDate).filter(Number.isFinite) : [];
  const recent = dates.length ? recencyScore(Math.max(...dates)) : 0;
  const months = new Set(dates.map(value => new Date(value).toISOString().slice(0, 7))).size;
  const consistency = dates.length ? clamp(months * 18) : 0;
  const evidence = clamp((easy + medium + hard > 0 ? 65 : 0) + (stats.contestRating ? 35 : 0));
  return Math.round(0.24 * recent + 0.20 * consistency + 0.36 * depth + 0.08 * rating + 0.12 * evidence);
}

function calculateProjectsScore(projects = []) {
  const items = projects.map(project => ({ ...project, ...calculateProjectScore(project) }));
  return { score: items.length ? Math.round(items.reduce((sum, project) => sum + project.score, 0) / items.length) : null, items };
}

function analyzeTopics(topicCounts = {}) {
  const counts = Object.fromEntries(CANONICAL_TOPICS.map(topic => [topic, Number(topicCounts[topic]) || 0]));
  if (!Object.values(counts).some(Boolean)) return { strongTopics: [], weakTopics: [], topicCounts: counts };
  const sorted = [...CANONICAL_TOPICS].sort((a, b) => counts[b] - counts[a]);
  return { strongTopics: sorted.filter(topic => counts[topic] > 0).slice(0, 3), weakTopics: sorted.slice(-3).reverse(), topicCounts: counts };
}

function calculateOverallScore(platformStats = {}, rawTopicCounts = {}, projects = []) {
  const projectResult = calculateProjectsScore(projects);
  const components = [
    ['github', calculateGitHubScore(platformStats.github || {})],
    ['leetcode', calculateLeetCodeScore(platformStats.leetcode || {})],
    ['projects', projectResult.score]
  ].filter(([, score]) => score !== null);
  const ordered = [...components].sort((a, b) => b[1] - a[1]);
  const anchor = ordered[0]?.[1] || 0;
  const corroboration = ordered.slice(1).reduce((sum, [source, score]) => sum + score * SOURCE_WEIGHTS[source] * CORROBORATION_BONUS_MAX / 100, 0);
  const score = components.length ? Math.min(100, Math.round(anchor + corroboration)) : 0;
  const evidenceCount = components.length;
  const verifiedCount = Number(Boolean(platformStats.github?.connected && !platformStats.github?.isSelfReported))
    + Number(Boolean(platformStats.leetcode?.connected && !platformStats.leetcode?.isSelfReported))
    + Number(projectResult.items.some(project => project.github_evidence?.connected));
  const confidence = evidenceCount >= 3 ? 'High' : evidenceCount === 2 ? 'Medium' : 'Low';
  const { strongTopics, weakTopics, topicCounts } = analyzeTopics(rawTopicCounts);
  return {
    score,
    subScores: { github: components.find(([source]) => source === 'github')?.[1] ?? null, leetcode: components.find(([source]) => source === 'leetcode')?.[1] ?? null, projects: projectResult.score },
    scoreBreakdown: { sources: Object.fromEntries(components), sourceWeights: SOURCE_WEIGHTS, confidence, verifiedCoverage: Math.round(verifiedCount / 3 * 100), connectedSources: components.map(([source]) => source), projects: projectResult.items },
    confidence, verifiedCoverage: Math.round(verifiedCount / 3 * 100), evidenceCount, strongTopics, weakTopics, topicCounts
  };
}

module.exports = { CANONICAL_TOPICS, TAG_MAP, SOURCE_WEIGHTS, PROJECT_SIGNAL_WEIGHTS, calculateProjectScore, calculateProjectsScore, calculateGitHubScore, calculateLeetCodeScore, analyzeTopics, calculateOverallScore, recencyScore };
