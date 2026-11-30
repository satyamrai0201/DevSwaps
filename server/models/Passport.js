const mongoose = require('mongoose');

const PassportSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  score: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  subScores: {
    github: { type: Number, default: 0 },
    leetcode: { type: Number, default: 0 },
    codeforces: { type: Number, default: 0 }
  },
  platformStats: {
    github: {
      connected: { type: Boolean, default: false },
      username: { type: String, default: '' },
      publicRepos: { type: Number, default: 0 },
      commitsLast90Days: { type: Number, default: 0 },
      starsReceived: { type: Number, default: 0 },
      prsMerged: { type: Number, default: 0 },
      languages: [String],
      isSelfReported: { type: Boolean, default: false }
    },
    leetcode: {
      connected: { type: Boolean, default: false },
      username: { type: String, default: '' },
      totalSolved: { type: Number, default: 0 },
      easySolved: { type: Number, default: 0 },
      mediumSolved: { type: Number, default: 0 },
      hardSolved: { type: Number, default: 0 },
      contestRating: { type: Number, default: 0 },
      globalRank: { type: Number, default: 0 },
      isSelfReported: { type: Boolean, default: false }
    },
    codeforces: {
      connected: { type: Boolean, default: false },
      handle: { type: String, default: '' },
      rating: { type: Number, default: 0 },
      maxRating: { type: Number, default: 0 },
      rank: { type: String, default: 'unrated' },
      solvedCount: { type: Number, default: 0 },
      isSelfReported: { type: Boolean, default: false }
    }
  },
  strongTopics: [{ type: String }],
  weakTopics: [{ type: String }],
  topicCounts: {
    type: Map,
    of: Number,
    default: {}
  },
  lastSyncedAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Passport', PassportSchema);
