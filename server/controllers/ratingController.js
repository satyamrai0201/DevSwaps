const { getSupabase, throwIfError } = require('../services/supabase');
const { updateStudentReputation } = require('../services/matchingService');

async function createRating(req, res) {
  try {
    const db = getSupabase();
    const { sessionId, rateeId, clarity, helpfulness, punctuality, comment = '' } = req.body;
    const values = [clarity, helpfulness, punctuality].map(Number);
    if (!sessionId || !rateeId || values.some(value => !Number.isInteger(value) || value < 1 || value > 5)) {
      return res.status(400).json({ message: 'Choose a 1–5 star rating for each category' });
    }

    const session = throwIfError(await db.from('session_requests').select('*').eq('id', sessionId).maybeSingle());
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (session.status !== 'completed' || ![session.from_user, session.to_user].includes(req.user._id)) {
      return res.status(403).json({ message: 'Only participants can rate a completed session' });
    }
    const otherParticipant = session.from_user === req.user._id ? session.to_user : session.from_user;
    if (rateeId !== otherParticipant) return res.status(400).json({ message: 'You can rate only your session partner' });

    const overall = Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
    const rating = throwIfError(await db.from('ratings').insert({
      session_id: sessionId, rater: req.user._id, ratee: rateeId,
      clarity: values[0], helpfulness: values[1], punctuality: values[2], overall,
      comment: String(comment).slice(0, 1000)
    }).select('*').single());

    const updatedReputation = await updateStudentReputation(rateeId);
    const notification = throwIfError(await db.from('notifications').insert({
      user_id: rateeId, type: 'RATING_RECEIVED', title: 'New peer rating',
      message: `${req.user.name} rated your teaching session ${overall} ★`,
      data: { ratingId: rating.id, overall }
    }).select('*').single());
    req.app.get('io')?.to(`user_${rateeId}`).emit('notification:new', notification);
    return res.status(201).json({ message: 'Rating submitted successfully', rating: { ...rating, _id: rating.id }, updatedReputation });
  } catch (error) {
    console.error('[CreateRating Error]', error.message);
    if (error.code === '23505') return res.status(409).json({ message: 'You have already rated this session' });
    return res.status(500).json({ message: 'Failed to submit rating' });
  }
}

async function getUserRatings(req, res) {
  try {
    const db = getSupabase();
    const ratings = throwIfError(await db.from('ratings')
      .select('*, rater_profile:profiles!ratings_rater_fkey(id,name,avatar)')
      .eq('ratee', req.params.id).order('created_at', { ascending: false }).limit(20));
    return res.json(ratings.map(rating => ({ ...rating, _id: rating.id, rater: rating.rater_profile && { _id: rating.rater_profile.id, name: rating.rater_profile.name, avatar: rating.rater_profile.avatar } })));
  } catch (error) {
    console.error('[GetUserRatings Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch user ratings' });
  }
}

module.exports = { createRating, getUserRatings };
