const mongoose = require('mongoose');

const RatingSchema = new mongoose.Schema({
  sessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SessionRequest',
    required: true
  },
  rater: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  ratee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  clarity: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  helpfulness: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  punctuality: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  overall: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  comment: {
    type: String,
    trim: true,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Rating', RatingSchema);
