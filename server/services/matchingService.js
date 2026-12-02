const { getSupabase, mapProfile, throwIfError } = require('./supabase');
const { addRankBadges } = require('./progression');
const { recordActivity } = require('./activityService');

function calculateAvailabilityOverlap(slotsA = [], slotsB = []) {
  if (!slotsA.length || !slotsB.length) return { fit: 0, overlappingSlots: [] };
  const minutes = value => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  };
  const normalize = slots => slots.map(slot => ({
    day: String(slot.day || ''), start: minutes(slot.start), end: minutes(slot.end)
  })).filter(slot => slot.day && slot.start !== null && slot.end !== null && slot.end > slot.start);
  const availableA = normalize(slotsA);
  const availableB = normalize(slotsB);
  const totalA = availableA.reduce((sum, slot) => sum + slot.end - slot.start, 0);
  const totalB = availableB.reduce((sum, slot) => sum + slot.end - slot.start, 0);
  let overlapMinutes = 0;
  const overlappingSlots = [];
  for (const a of availableA) {
    for (const b of availableB) {
      if (a.day !== b.day) continue;
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (end <= start) continue;
      overlapMinutes += end - start;
      const format = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
      overlappingSlots.push(`${a.day} ${format(start)}-${format(end)}`);
    }
  }
  const union = totalA + totalB - overlapMinutes;
  return {
    fit: union ? Math.min(1, overlapMinutes / union) : 0,
    overlappingSlots: [...new Set(overlappingSlots)]
  };
}

function getIntersection(a = [], b = []) {
  const normalized = new Set(b.map(value => String(value).trim().toLowerCase()));
  return a.filter(value => normalized.has(String(value).trim().toLowerCase()));
}

async function findPeerMatches(currentUserId, filters = {}) {
  const db = getSupabase();
  const currentUser = mapProfile(throwIfError(await db.from('profiles').select('*').eq('id', currentUserId).single()));
  if (!currentUser) throw new Error('User not found');
  const currentPassport = throwIfError(await db.from('passports').select('*').eq('user_id', currentUserId).maybeSingle());
  const myScore = currentPassport?.score || 0;
  const myStrong = currentPassport?.strong_topics || [];
  const myWeak = currentPassport?.weak_topics || [];
  const myEvidence = currentPassport?.skill_suggestions || {};
  const myTeachSkills = [...new Set([...(currentUser.confirmedSkills || []), ...(myEvidence.canTeach || []).map(item => item.skill)])];
  const myLearnSkills = [...new Set([...(myEvidence.wantToLearn || []), ...myWeak])];

  const activeSessions = throwIfError(await db.from('session_requests')
    .select('from_user,to_user')
    .in('status', ['requested', 'scheduled', 'rescheduled', 'in_progress'])
    .or(`from_user.eq.${currentUserId},to_user.eq.${currentUserId}`));
  const excluded = new Set([currentUserId]);
  activeSessions.forEach(session => { excluded.add(session.from_user); excluded.add(session.to_user); });

  const candidates = throwIfError(await db.from('profiles')
    .select('*').eq('role', 'STUDENT').limit(1000));
  const demoMode = process.env.DEMO_MODE === 'true';
  const eligible = candidates.filter(candidate => !excluded.has(candidate.id) &&
    (process.env.NODE_ENV !== 'production' || demoMode || !String(candidate.bio || '').startsWith('[DEVSWAP_SAMPLE]')));
  if (!eligible.length) return [];
  const passports = throwIfError(await db.from('passports')
    .select('*').in('user_id', eligible.map(candidate => candidate.id)));
  const passportMap = new Map(passports.map(passport => [passport.user_id, passport]));
  const projectRows = throwIfError(await db.from('student_projects').select('*').in('user_id', [currentUserId, ...eligible.map(candidate => candidate.id)]));
  const projectMap = new Map();
  projectRows.forEach(project => {
    if (project.visibility !== 'public' && project.user_id !== currentUserId) return;
    const list = projectMap.get(project.user_id) || [];
    list.push(project);
    projectMap.set(project.user_id, list);
  });

  const results = eligible.map(candidateRow => {
    const candidate = mapProfile(candidateRow);
    const passport = passportMap.get(candidate.id);
    const score = passport?.score ?? 0;
    const strong = passport?.strong_topics || [];
    const weak = passport?.weak_topics || [];
    const evidence = passport?.skill_suggestions || {};
    const peerTeach = [...new Set([...(candidate.confirmedSkills || []), ...(evidence.canTeach || []).map(item => item.skill), ...(projectMap.get(candidate.id) || []).flatMap(project => project.extracted_skills || project.skills || [])])];
    const peerLearn = [...new Set([...(evidence.wantToLearn || []), ...weak])];
    const complementaryTeach = getIntersection(myTeachSkills, peerLearn);
    const complementaryLearn = getIntersection(myLearnSkills, peerTeach);
    const sharedTopics = getIntersection(myTeachSkills.length ? myTeachSkills : myStrong, peerTeach.length ? peerTeach : strong);
    const canTeach = complementaryTeach.length ? complementaryTeach : getIntersection(myStrong, weak).length ? getIntersection(myStrong, weak) : sharedTopics;
    const canLearn = complementaryLearn.length ? complementaryLearn : getIntersection(strong, myWeak).length ? getIntersection(strong, myWeak) : sharedTopics;
    const relevantSkills = new Set([...canTeach, ...canLearn, ...sharedTopics].map(skill => String(skill).toLowerCase()));
    const relevantProjects = (projectMap.get(candidate.id) || []).filter(project =>
      getIntersection(project.extracted_skills || project.skills || [], [...relevantSkills]).length > 0);
    const topicFit = complementaryTeach.length || complementaryLearn.length || getIntersection(myStrong, weak).length || getIntersection(strong, myWeak).length
      ? Math.min(1, (complementaryTeach.length + complementaryLearn.length) / Math.max(2, Math.min(myStrong.length + myWeak.length, strong.length + weak.length)))
      : sharedTopics.length ? Math.min(0.8, sharedTopics.length / 3) : 0.35;
    const hasComparableScores = myScore > 0 && score > 0;
    const levelFit = hasComparableScores ? Math.max(0, 1 - Math.abs(myScore - score) / 100) : 0;
    const availability = calculateAvailabilityOverlap(currentUser.availability, candidate.availability);
    const hasAvailability = availability.overlappingSlots.length > 0;
    const components = [{ value: topicFit, weight: 0.60 }];
    if (hasComparableScores) components.push({ value: levelFit, weight: 0.20 });
    if (currentUser.availability?.length && candidate.availability?.length) components.push({ value: availability.fit, weight: 0.20 });
    const value = components.reduce((sum, component) => sum + component.value * component.weight, 0) /
      components.reduce((sum, component) => sum + component.weight, 0);

    return {
      user: {
        _id: candidate._id, name: candidate.name, college: candidate.college,
        gradYear: candidate.gradYear, avatar: candidate.avatar, handles: candidate.handles,
        badges: candidate.badges, reputation: candidate.reputation,
        availability: candidate.availability,
        isSample: String(candidateRow.bio || '').startsWith('[DEVSWAP_SAMPLE]')
      },
      passport: { score, strongTopics: strong, weakTopics: weak },
      matchPercentage: Math.round(Math.min(100, Math.max(0, value * 100))),
      details: {
        youCanTeach: canTeach.length ? canTeach : myStrong.slice(0, 2),
        theyCanTeach: canLearn.length ? canLearn : strong.slice(0, 2),
        overlappingSlots: availability.overlappingSlots,
        levelFitPercent: hasComparableScores ? Math.round(levelFit * 100) : null,
        hasAvailability,
        matchType: complementaryTeach.length || complementaryLearn.length ? 'project-backed skill exchange' : sharedTopics.length ? 'shared practice' : 'study partner',
        reasons: [...new Set([
          ...complementaryTeach.map(skill => `You can teach ${skill}; they want to learn it`),
          ...complementaryLearn.map(skill => `They can teach ${skill}; you want to learn it`),
          ...(relevantProjects.length ? [`Built ${relevantProjects.length} project${relevantProjects.length === 1 ? '' : 's'} with relevant skills`] : [])
        ])].slice(0, 3)
      }
    };
  });
  const topic = String(filters.topic || '').trim().toLowerCase();
  const availabilityOnly = filters.availabilityOnly === true;
  return results.filter(match => {
    if (availabilityOnly && !match.details.hasAvailability) return false;
    if (topic && ![...match.details.youCanTeach, ...match.details.theyCanTeach, ...match.passport.strongTopics, ...match.passport.weakTopics].some(item => String(item).toLowerCase() === topic)) return false;
    return true;
  }).sort((a, b) => b.matchPercentage - a.matchPercentage).slice(0, 5);
}

async function updateStudentReputation(userId) {
  const db = getSupabase();
  const ratings = throwIfError(await db.from('ratings').select('overall,created_at').eq('ratee', userId).order('created_at', { ascending: false }));
  const sessions = throwIfError(await db.from('session_requests').select('id')
    .eq('status', 'completed').or(`from_user.eq.${userId},to_user.eq.${userId}`));
  const sessionCount = sessions.length;
  let weightedSum = 0;
  let totalWeight = 0;
  ratings.forEach((rating, index) => {
    const weight = Math.pow(0.9, index);
    weightedSum += Number(rating.overall) * weight;
    totalWeight += weight;
  });
  const average = weightedSum / totalWeight;
  const confidence = ratings.length / (ratings.length + 3);
  const reputation = {
    score: ratings.length ? Math.round((confidence * average + (1 - confidence) * 3.8) * 10) / 10 : 0,
    sessionCount,
    ratingCount: ratings.length,
    confidenceFactor: Math.round(confidence * 100)
  };
  const profile = throwIfError(await db.from('profiles').select('badges').eq('id', userId).single());
  let badges = [...(profile.badges || [])];
  const gifts = [
    [1, 'Sticker pack', 'First session completed', '✨'], [3, 'DevSwap mug', 'Three peer sessions completed', '☕'],
    [5, 'Community tee', 'Five peer sessions completed', '👕'], [10, 'DevSwap hoodie', 'Ten peer sessions completed', '🧥'],
    [15, 'Everyday tote', 'Fifteen peer sessions completed', '👜'], [20, 'Desk bottle', 'Twenty peer sessions completed', '🧴'],
    [30, 'Laptop sleeve', 'Thirty peer sessions completed', '💻'], [40, 'Desk mat', 'Forty peer sessions completed', '🖱️'],
    [50, 'DevSwap backpack', 'Fifty peer sessions completed', '🎒'], [75, 'Community kit', 'Seventy-five peer sessions completed', '🏆']
  ];
  for (const [threshold, name, description, icon] of gifts) {
    if (sessionCount >= threshold && !badges.some(badge => badge.id === `gift_${threshold}`)) {
      badges.push({ id: `gift_${threshold}`, name, description, icon, unlockedAt: new Date().toISOString(), kind: 'milestone_gift' });
    }
  }
  if (ratings.length >= 3 && average >= 4 && !badges.some(badge => badge.id === 'verified_mentor')) {
    badges.push({ id: 'verified_mentor', name: 'Verified Mentor', description: 'Maintained a 4.0+ rating across three or more peer sessions', icon: 'ShieldCheck', unlockedAt: new Date().toISOString() });
  }
  const progression = addRankBadges(badges, reputation);
  badges = progression.badges;
  throwIfError(await db.from('profiles').update({ reputation, badges }).eq('id', userId));
  const user = throwIfError(await db.from('profiles').select('timezone').eq('id', userId).single());
  const activity = await recordActivity(userId, user.timezone || 'UTC', 'session', 'Completed a peer session');
  return { ...reputation, badges, rank: progression.rank, streak: activity.currentStreak, bestStreak: activity.bestStreak };
}

module.exports = { findPeerMatches, updateStudentReputation, calculateAvailabilityOverlap };
