const Message = require('../models/Message');
const { MessageReaction } = require('../models/MessageReaction');
const { generateConversationId } = require('../utils/conversationHelper');
const { serializeMessage, buildReplyPreview, countReactions } = require('../utils/messageSerializer');
const { findUserById } = require('../models/user');
const { findContact } = require('../models/Contact');
const { isEitherBlocked } = require('../models/BlockedUser');
const { hasReadReceiptsEnabled } = require('../utils/privacyChecks');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function getChatHistory(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);
    const targetUserId = Number(req.params.userId);

    if (!targetUserId || targetUserId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Cannot fetch chat history with yourself' });
    }

    const targetUser = await findUserById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Removed contact requirement - allow chatting with any user
    // const contact = await findContact(currentUserId, targetUserId);
    // if (!contact) {
    //   return res.status(403).json({ message: 'You can only view messages with your contacts' });
    // }

    const blocked = await isEitherBlocked(currentUserId, targetUserId);
    if (blocked) {
      return res.status(403).json({ message: 'Cannot view messages with blocked user' });
    }

    const conversationId = generateConversationId(currentUserId, targetUserId);

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const messageFilter = {
      conversationId,
      deletedFor: { $ne: currentUserId },
    };

    const messages = await Message.find(messageFilter)
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit);

    const [myReadReceipts, targetReadReceipts] = await Promise.all([
      hasReadReceiptsEnabled(currentUserId),
      hasReadReceiptsEnabled(targetUserId),
    ]);
    const showBlueTicks = myReadReceipts && targetReadReceipts;

    const messageIds = messages.map((msg) => msg._id);

    const [reactions, originals] = await Promise.all([
      MessageReaction.find({ messageId: { $in: messageIds } }),
      Message.find({
        _id: {
          $in: messages.filter((msg) => msg.replyTo).map((msg) => msg.replyTo),
        },
      }),
    ]);

    const reactionsByMessage = {};
    const myReactionByMessage = {};
    reactions.forEach((reaction) => {
      const id = reaction.messageId.toString();
      if (!reactionsByMessage[id]) {
        reactionsByMessage[id] = [];
      }
      reactionsByMessage[id].push(reaction);
      if (Number(reaction.userId) === currentUserId) {
        myReactionByMessage[id] = reaction.reaction;
      }
    });

    const originalsById = {};
    originals.forEach((original) => {
      originalsById[original._id.toString()] = original;
    });

    const total = await Message.countDocuments(messageFilter);

    return res.status(200).json({
      messages: messages.map((msg) => {
        const id = msg._id.toString();
        const reactionDocs = reactionsByMessage[id] || [];
        const replyOriginal = msg.replyTo ? originalsById[msg.replyTo.toString()] : null;

        const serialized = serializeMessage(msg, {
          replyToPreview: buildReplyPreview(replyOriginal),
          reactions: countReactions(reactionDocs),
          myReaction: myReactionByMessage[id] || null,
        });

        if (!showBlueTicks && serialized.senderId === currentUserId && serialized.status === 'read') {
          serialized.status = 'delivered';
        }

        return serialized;
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get chat history failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  getChatHistory,
};
