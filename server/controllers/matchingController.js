const { findPeerMatches } = require('../services/matchingService');

// GET /api/matches
async function getMatches(req, res) {
  try {
    const userId = req.user._id;
    const matches = await findPeerMatches(userId, { topic: req.query.topic, availabilityOnly: req.query.availabilityOnly === 'true' });
    return res.json({
      count: matches.length,
      matches
    });
  } catch (err) {
    console.error('[GetMatches Error]', err);
    return res.status(500).json({ message: 'Failed to calculate peer matches' });
  }
}

module.exports = {
  getMatches
};
