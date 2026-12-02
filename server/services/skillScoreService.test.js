const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateOverallScore, calculateProjectScore } = require('./skillScoreService');
const { extractProjectSkills, suggestLearningSkills } = require('./projectSkillService');

const recent = new Date().toISOString();
const github = { connected: true, username: 'student', lastActivityAt: recent, activeMonths: 6, projects: [{ title: 'Portfolio', description: 'A complete student portfolio and profile application', skills: ['React','Node.js','Postgres'], hasReadme: true, readme: 'Architecture setup and usage documentation'.repeat(8), liveUrl: 'https://example.com', pushedAt: recent, commitDates: [recent] }] };
const leetcode = { connected: true, username: 'student', easySolved: 80, mediumSolved: 60, hardSolved: 12, contestRating: 1700, recentSubmissionDates: [recent] };
const project = { title: 'Peer learning app', description: 'A peer learning platform with video sessions and a matching engine.', skills: ['React','Node.js','PostgreSQL'], hasReadme: true, readme: 'Install, configure, build, and run the application.'.repeat(8), liveUrl: 'https://example.com', pushedAt: recent, commitDates: [recent] };

test('GitHub-only profiles have a provisional, source-specific score', () => {
  const result = calculateOverallScore({ github }, {});
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.equal(result.confidence, 'Low');
  assert.equal(result.subScores.leetcode, null);
});

test('LeetCode-only profiles have a provisional, source-specific score', () => {
  const result = calculateOverallScore({ leetcode }, {});
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.equal(result.confidence, 'Low');
  assert.equal(result.subScores.github, null);
});

test('two verified sources raise confidence and preserve both breakdowns', () => {
  const result = calculateOverallScore({ github, leetcode }, {});
  assert.equal(result.confidence, 'Medium');
  assert.deepEqual(Object.keys(result.scoreBreakdown.sources).sort(), ['github','leetcode']);
});

test('projects add a separately scored source and project-level explanations', () => {
  const result = calculateOverallScore({ github, leetcode }, {}, [project]);
  assert.equal(result.confidence, 'High');
  assert.ok(result.subScores.projects >= 0 && result.subScores.projects <= 100);
  assert.equal(result.scoreBreakdown.projects.length, 1);
  assert.ok(result.scoreBreakdown.projects[0].breakdown.description >= 0);
});

test('adding a connected source or project evidence never decreases the score', () => {
  const githubOnly = calculateOverallScore({ github }, {}).score;
  const withLeetCode = calculateOverallScore({ github, leetcode }, {}).score;
  const withProjects = calculateOverallScore({ github, leetcode }, {}, [project]).score;
  assert.ok(withLeetCode >= githubOnly);
  assert.ok(withProjects >= withLeetCode);
});

test('project scoring gives low weight to community counts', () => {
  const empty = calculateProjectScore({ title: 'x' }).score;
  const popular = calculateProjectScore({ title: 'x', stars: 100000, forks: 50000 }).score;
  assert.ok(popular - empty <= 6);
});

test('project keywords become editable teaching suggestions and role gaps', () => {
  const projects = [
    { title: 'React dashboard', description: 'A React and TypeScript dashboard using REST APIs', skills: ['React','TypeScript'] },
    { title: 'React portfolio', description: 'A portfolio website built with React and CSS', skills: ['React','CSS'] }
  ];
  assert.ok(extractProjectSkills(projects[0]).includes('React'));
  const suggestions = suggestLearningSkills(projects, ['Frontend Engineer']);
  assert.ok(suggestions.canTeach.some(item => item.skill === 'React'));
  assert.ok(suggestions.wantToLearn.includes('HTML'));
});
