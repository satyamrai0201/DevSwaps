const mongoose = require('mongoose');

const SnapshotSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  date: {
    type: Date,
    required: true,
    index: true
  },
  score: {
    type: Number,
    required: true
  },
  topicCounts: {
    type: Map,
    of: Number,
    default: {}
  }
});

module.exports = mongoose.model('Snapshot', SnapshotSchema);
