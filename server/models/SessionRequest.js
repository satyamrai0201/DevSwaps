const mongoose = require('mongoose');

const SessionRequestSchema = new mongoose.Schema({
  fromUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  toUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  topicsOffered: [{ type: String }],
  topicsRequested: [{ type: String }],
  proposedTime: {
    day: { type: String, required: true },
    time: { type: String, required: true },
    scheduledAt: { type: Date }
  },
  message: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'declined', 'completed', 'cancelled'],
    default: 'pending'
  },
  roomId: {
    type: String,
    required: true,
    unique: true
  },
  checklist: [{
    text: { type: String },
    completed: { type: Boolean, default: false }
  }],
  sharedNotes: {
    type: String,
    default: ''
  },
  codeSnippet: {
    language: { type: String, default: 'javascript' },
    code: { type: String, default: '// DevSwap Live Peer Code Session\nconsole.log("Welcome to DevSwap!");\n' }
  },
  completedAt: {
    type: Date
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('SessionRequest', SessionRequestSchema);
