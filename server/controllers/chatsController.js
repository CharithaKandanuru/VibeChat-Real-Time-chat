const Message = require('../models/Message');
const { findUserById, getAllUsers } = require('../models/user');
const { generateConversationId } = require('../utils/conversationHelper');
const { serializeMessage, buildReplyPreview, countReactions } = require('../utils/messageSerializer');
const { MessageReaction } = require('../models/MessageReaction');
const { canSeeOnlineStatus } = require('../utils/privacyChecks');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function getRecentChats(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);

    // Get all users except current user
    const allUsers = await getAllUsers();
    const otherUsers = allUsers.filter(user => user.id !== currentUserId);

    // Find all messages where the current user is either sender or receiver (and not deleted for current user)
    const messages = await Message.find({
      $or: [
        { senderId: currentUserId },
        { receiverId: currentUserId }
      ],
      deletedFor: { $ne: currentUserId },
    }).sort({ createdAt: -1 });

    // Group by conversation partner and get the most recent message for each
    const conversations = new Map();

    for (const message of messages) {
      const partnerId = message.senderId === currentUserId ? message.receiverId : message.senderId;
      const conversationId = message.conversationId;

      if (!conversations.has(partnerId)) {
        conversations.set(partnerId, {
          partnerId,
          lastMessage: message,
          lastMessageAt: message.createdAt,
          conversationId,
        });
      }
    }

    // Build chat list for all users
    const chats = [];
    for (const user of otherUsers) {
      const conversation = conversations.get(user.id);
      const conversationId = conversation ? conversation.conversationId : generateConversationId(currentUserId, user.id);
      
      // Count unread messages for this conversation
      const unreadCount = await Message.countDocuments({
        conversationId: conversationId,
        senderId: user.id,
        receiverId: currentUserId,
        status: { $ne: 'read' },
        deletedFor: { $ne: currentUserId },
      });

      chats.push({
        userId: user.id,
        username: user.username,
        displayName: user.display_name,
        profileImage: user.profile_image,
        hasMessages: Boolean(conversation),
        lastMessage: conversation ? (conversation.lastMessage.isDeleted || conversation.lastMessage.deletedAt ? 'This message was deleted' : conversation.lastMessage.content) : 'No messages yet',
        lastMessageAt: conversation ? conversation.lastMessage.createdAt : new Date(0),
        lastMessageSenderId: conversation ? conversation.lastMessage.senderId : null,
        lastMessageStatus: conversation ? conversation.lastMessage.status : null,
        unreadCount: unreadCount || 0,
      });
    }

    // Sort by last message time (most recent first) and then by unread count
    chats.sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (a.unreadCount === 0 && b.unreadCount > 0) return 1;
      return new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
    });

    return res.status(200).json({ chats });
  } catch (error) {
    console.error('Get recent chats failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function markConversationAsRead(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);
    const targetUserId = Number(req.params.userId);

    if (!targetUserId || targetUserId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Cannot mark conversation with yourself as read' });
    }

    const targetUser = await findUserById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const conversationId = generateConversationId(currentUserId, targetUserId);

    // Mark all unread messages from target user as read
    const updatedMessages = await Message.updateMany(
      {
        conversationId,
        senderId: targetUserId,
        receiverId: currentUserId,
        status: { $ne: 'read' }
      },
      { status: 'read' }
    );

    return res.status(200).json({
      message: 'Conversation marked as read',
      count: updatedMessages.modifiedCount
    });
  } catch (error) {
    console.error('Mark conversation as read failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function deleteChat(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);
    const targetUserId = Number(req.params.userId);

    if (!targetUserId || targetUserId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    if (targetUserId === currentUserId) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const conversationId = generateConversationId(currentUserId, targetUserId);

    const result = await Message.updateMany(
      { conversationId, deletedFor: { $ne: currentUserId } },
      { $addToSet: { deletedFor: currentUserId } }
    );

    return res.status(200).json({
      message: 'Chat deleted successfully',
      deletedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Delete chat failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function deleteAllChats(req, res) {
  try {
    const currentUserId = getAuthenticatedUserId(req);

    const result = await Message.updateMany(
      {
        $or: [{ senderId: currentUserId }, { receiverId: currentUserId }],
        deletedFor: { $ne: currentUserId },
      },
      { $addToSet: { deletedFor: currentUserId } }
    );

    return res.status(200).json({
      message: 'All chats deleted successfully',
      deletedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Delete all chats failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  getRecentChats,
  markConversationAsRead,
  deleteChat,
  deleteAllChats,
};
