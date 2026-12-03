const mongoose = require('mongoose');

const ALLOWED_REACTIONS = ['❤️', '😂', '👍', '😢', '😮', '😡'];

const messageReactionSchema = new mongoose.Schema({
  messageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
    required: true,
  },
  userId: {
    type: Number,
    required: true,
  },
  reaction: {
    type: String,
    required: true,
    enum: ALLOWED_REACTIONS,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Compound unique index to ensure one reaction per user per message
messageReactionSchema.index({ messageId: 1, userId: 1 }, { unique: true });

const MessageReaction = mongoose.model('MessageReaction', messageReactionSchema, 'message_reactions');

module.exports = { MessageReaction, ALLOWED_REACTIONS };
