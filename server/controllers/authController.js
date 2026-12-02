const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { verifyGoogleIdToken, createSession, revokeSession } = require('../services/googleAuth');
const { CANONICAL_TOPICS } = require('../services/skillScoreService');
const { addRankBadges } = require('../services/progression');

const ALLOWED_ROLES = new Set(['STUDENT', 'RECRUITER']);

async function googleSignIn(req, res) {
  try {
    const identity = await verifyGoogleIdToken(req.body.idToken);
    const db = getSupabase();
    let profile = throwIfError(await db.from('profiles').select('*').eq('google_sub', identity.sub).maybeSingle());

    if (!profile) {
      profile = throwIfError(await db.from('profiles').select('*').eq('email', identity.email).maybeSingle());
      if (profile?.google_sub && profile.google_sub !== identity.sub) {
        return res.status(409).json({ message: 'This email is already linked to another Google account.' });
      }
    }

    const roleValue = String(req.body.role || 'STUDENT').toUpperCase();
    const requestedRole = ALLOWED_ROLES.has(roleValue) ? roleValue : 'STUDENT';
    if (profile) {
      const updates = { google_sub: identity.sub };
      if (!profile.name || profile.name === profile.email.split('@')[0]) updates.name = identity.name;
      if (!profile.avatar) updates.avatar = identity.avatar;
      // The selected login workspace is an explicit role choice, including
      // for returning Google accounts. Keep the same profile and its data.
      if (profile.role !== requestedRole) updates.role = requestedRole;
      profile = throwIfError(await db.from('profiles').update(updates).eq('id', profile.id).select('*').single());
    } else {
      profile = throwIfError(await db.from('profiles').insert({
        email: identity.email,
        google_sub: identity.sub,
        name: identity.name,
        avatar: identity.avatar,
        role: requestedRole
      }).select('*').single());
    }

    if (profile.role === 'STUDENT' && !(profile.badges || []).some(badge => badge.id === 'rank_novice')) {
      const initialProgress = addRankBadges(profile.badges || [], profile.reputation || {});
      profile = throwIfError(await db.from('profiles').update({ badges: initialProgress.badges }).eq('id', profile.id).select('*').single());
    }

    if (profile.role === 'STUDENT') {
      const passport = throwIfError(await db.from('passports').select('user_id').eq('user_id', profile.id).maybeSingle());
      if (!passport) {
        const topicCounts = Object.fromEntries(CANONICAL_TOPICS.map(topic => [topic, 0]));
        throwIfError(await db.from('passports').insert({
          user_id: profile.id,
          score: 0,
          sub_scores: { github: null, leetcode: null, projects: null },
          platform_stats: {
            github: { connected: false, username: '' },
            leetcode: { connected: false, username: '' }
          },
          strong_topics: [], weak_topics: [], topic_counts: topicCounts
        }));
      }
    }

    const session = await createSession(profile.id);
    return res.json({ user: mapProfile(profile), ...session });
  } catch (error) {
    console.error('[Google sign-in]', error.message);
    const credentialError = /Google credential/.test(error.message);
    const status = credentialError ? 401 : 503;
    const message = credentialError ? error.message : 'Could not complete Google sign-in. Check server setup and try again.';
    return res.status(status).json({ message });
  }
}

// GET /api/auth/me: the auth middleware has already verified this Supabase user.
async function getMe(req, res) {
  try {
    let user = req.user;
    if (user.role === 'STUDENT' && !(user.badges || []).some(badge => badge.id === 'rank_novice')) {
      const initialProgress = addRankBadges(user.badges || [], user.reputation || {});
      user = mapProfile(throwIfError(await getSupabase().from('profiles').update({ badges: initialProgress.badges }).eq('id', user._id).select('*').single()));
    }
    const passportRow = user.role === 'STUDENT'
      ? throwIfError(await getSupabase().from('passports').select('*').eq('user_id', user._id).maybeSingle())
      : null;
    const passport = passportRow ? {
      ...passportRow,
      userId: passportRow.user_id,
      subScores: passportRow.sub_scores,
      platformStats: passportRow.platform_stats,
      scoreBreakdown: passportRow.score_breakdown,
      confidence: passportRow.score_breakdown?.confidence || 'Low',
      verifiedCoverage: passportRow.score_breakdown?.verifiedCoverage || 0,
      skillSuggestions: passportRow.skill_suggestions || { canTeach: [], wantToLearn: [], all: [] },
      strongTopics: passportRow.strong_topics,
      weakTopics: passportRow.weak_topics,
      topicCounts: passportRow.topic_counts,
      lastSyncedAt: passportRow.last_synced_at
    } : null;
    return res.json({ user: mapProfile(user), passport });
  } catch (error) {
    console.error('[GetMe Error]', error);
    return res.status(500).json({ message: 'Could not load your DevSwap profile' });
  }
}

async function logout(req, res) {
  try {
    await revokeSession(req.headers.authorization?.slice(7));
    return res.status(204).end();
  } catch (error) {
    console.error('[Logout]', error.message);
    return res.status(503).json({ message: 'Could not end this session right now' });
  }
}

module.exports = { googleSignIn, getMe, logout };
