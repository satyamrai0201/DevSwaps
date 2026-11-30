const mongoose = require('mongoose');

const AvailabilitySlotSchema = new mongoose.Schema({
  day: {
    type: String,
    enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    required: true
  },
  start: { type: String, required: true }, // e.g., '18:00'
  end: { type: String, required: true }    // e.g., '21:00'
}, { _id: false });

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['STUDENT', 'RECRUITER'],
    default: 'STUDENT'
  },
  college: {
    type: String,
    default: ''
  },
  gradYear: {
    type: Number,
    default: 2026
  },
  company: {
    type: String,
    default: '' // for recruiters
  },
  avatar: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    default: ''
  },
  handles: {
    github: { type: String, default: '' },
    leetcode: { type: String, default: '' },
    codeforces: { type: String, default: '' }
  },
  availability: [AvailabilitySlotSchema],
  targetRoles: [{
    type: String
  }],
  badges: [{
    id: { type: String },
    name: { type: String },
    description: { type: String },
    icon: { type: String },
    unlockedAt: { type: Date, default: Date.now }
  }],
  reputation: {
    score: { type: Number, default: 0 }, // 0 to 5.0
    sessionCount: { type: Number, default: 0 },
    confidenceFactor: { type: Number, default: 0 }
  },
  isOnboarded: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('User', UserSchema);
