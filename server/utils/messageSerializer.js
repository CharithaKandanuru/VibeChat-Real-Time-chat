function isMessageDeleted(message) {
  return Boolean(message?.isDeleted || message?.deletedAt);
}

function buildReplyPreview(originalMessage) {
  if (!originalMessage) {
    return null;
  }

  const deleted = isMessageDeleted(originalMessage);
  return {
    id: originalMessage._id.toString(),
    senderId: originalMessage.senderId,
    content: deleted ? null : originalMessage.content,
    isDeleted: deleted,
  };
}

function countReactions(reactionDocs = []) {
  const counts = {};
  reactionDocs.forEach((reaction) => {
    counts[reaction.reaction] = (counts[reaction.reaction] || 0) + 1;
  });
  return counts;
}

function serializeMessage(message, { replyToPreview = null, reactions = {}, myReaction = null } = {}) {
  const deleted = isMessageDeleted(message);

  return {
    id: message._id.toString(),
    conversationId: message.conversationId,
    senderId: message.senderId,
    receiverId: message.receiverId,
    content: deleted ? null : message.content,
    messageType: message.messageType,
    status: message.status,
    replyTo: message.replyTo ? message.replyTo.toString() : null,
    replyToPreview,
    isDeleted: deleted,
    deletedAt: message.deletedAt || null,
    reactions: deleted ? {} : reactions,
    myReaction: deleted ? null : myReaction,
    createdAt: message.createdAt,
  };
}

module.exports = {
  isMessageDeleted,
  buildReplyPreview,
  countReactions,
  serializeMessage,
};
