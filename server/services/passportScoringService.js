const { getSupabase, throwIfError, isMissingColumn } = require('./supabase');
const { calculateOverallScore } = require('./skillScoreService');
const { suggestLearningSkills, extractProjectSkills } = require('./projectSkillService');

async function recomputePortfolioEvidence(userId) {
  const db = getSupabase();
  const [passport, projects] = await Promise.all([
    db.from('passports').select('*').eq('user_id', userId).maybeSingle(),
    db.from('student_projects').select('*').eq('user_id', userId)
  ]);
  const existing = throwIfError(passport) || { user_id: userId, platform_stats: {}, topic_counts: {} };
  const allManual = throwIfError(projects);
  const manual = allManual.filter(project => project.visibility !== 'private');
  let profile = await db.from('profiles').select('target_roles,confirmed_skills').eq('id', userId).single();
  if (profile.error && isMissingColumn(profile.error)) profile = await db.from('profiles').select('target_roles').eq('id', userId).single();
  const user = throwIfError(profile);
  const githubProjects = existing.platform_stats?.github?.projects || [];
  const allProjects = [...githubProjects, ...manual];
  const calculated = calculateOverallScore(existing.platform_stats || {}, existing.topic_counts || {}, allProjects);
  const suggestions = suggestLearningSkills(allProjects, user.target_roles || []);
  const scoredProjects = allManual.map(project => {
    const result = require('./skillScoreService').calculateProjectScore(project);
    return { ...project, score: result.score, score_breakdown: result.breakdown, extracted_skills: extractProjectSkills(project) };
  });
  if (scoredProjects.length) {
    for (const project of scoredProjects) {
      const update = await db.from('student_projects').update({ score: project.score, score_breakdown: project.score_breakdown, extracted_skills: project.extracted_skills }).eq('id', project.id);
      if (update.error && !isMissingColumn(update.error)) throw update.error;
    }
  }
  const fields = {
    user_id: userId, score: calculated.score, sub_scores: calculated.subScores,
    score_breakdown: calculated.scoreBreakdown,
    skill_suggestions: { ...suggestions, confirmed: user.confirmed_skills || [] },
    platform_stats: existing.platform_stats || {}, strong_topics: calculated.strongTopics,
    weak_topics: calculated.weakTopics, topic_counts: calculated.topicCounts
  };
  let result = await db.from('passports').upsert(fields, { onConflict: 'user_id' }).select('*').single();
  if (result.error && isMissingColumn(result.error)) {
    const compatible = { ...fields };
    delete compatible.score_breakdown;
    delete compatible.skill_suggestions;
    result = await db.from('passports').upsert(compatible, { onConflict: 'user_id' }).select('*').single();
  }
  const saved = throwIfError(result);
  return saved;
}

module.exports = { recomputePortfolioEvidence };
