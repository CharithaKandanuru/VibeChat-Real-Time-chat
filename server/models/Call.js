const mongoose = require('mongoose');

const callSchema = new mongoose.Schema({
  callerId: {
    type: Number,
    required: true,
    index: true
  },
  receiverId: {
    type: Number,
    required: true,
    index: true
  },
  callType: {
    type: String,
    enum: ['audio', 'video'],
    required: true
  },
  status: {
    type: String,
    enum: ['initiated', 'ringing', 'connected', 'ended', 'rejected', 'missed'],
    default: 'initiated'
  },
  startTime: {
    type: Date,
    default: null
  },
  endTime: {
    type: Date,
    default: null
  },
  duration: {
    type: Number,
    default: 0 // in seconds
  },
  endedBy: {
    type: Number,
    default: null
  },
  deletedFor: {
    type: [Number],
    default: []
  }
}, {
  timestamps: true
});

// Index for efficient queries
callSchema.index({ callerId: 1, receiverId: 1, createdAt: -1 });

module.exports = mongoose.model('Call', callSchema);
