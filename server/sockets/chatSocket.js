const mongoose = require('mongoose');
const Message = require('../models/Message');
const { MessageReaction, ALLOWED_REACTIONS } = require('../models/MessageReaction');
const { generateConversationId } = require('../utils/conversationHelper');
const {
  serializeMessage,
  buildReplyPreview,
  countReactions,
} = require('../utils/messageSerializer');
const { findUserById, updateLastSeen } = require('../models/user');
const { findContact } = require('../models/Contact');
const { isEitherBlocked } = require('../models/BlockedUser');
const {
  addUserSocket,
  removeUserSocket,
  getUserSocketIds,
  getOnlineUserIds,
} = require('../utils/onlinePresence');
const {
  canSeeOnlineStatus,
  canSeeTyping,
  hasReadReceiptsEnabled,
} = require('../utils/privacyChecks');
const { createAndEmitNotification } = require('../services/notificationService');
const Call = require('../models/Call');

function emitToConversation(io, message, event, payload) {
  const socketIds = [
    ...getUserSocketIds(message.senderId),
    ...getUserSocketIds(message.receiverId),
  ];
  const uniqueIds = [...new Set(socketIds)];
  uniqueIds.forEach((sid) => {
    io.to(sid).emit(event, payload);
  });
}

function fail(socket, callback, error) {
  return callback?.({ error }) || socket.emit('chat_error', { message: error });
}

async function loadReplyPreview(replyToId) {
  if (!replyToId) {
    return null;
  }
  const original = await Message.findById(replyToId);
  return buildReplyPreview(original);
}

/**
 * Register Socket.IO chat handlers
 */
function registerChatHandlers(io) {
  io.on('connection', (socket) => {
    const userId = Number(socket.user.id);
    const socketId = socket.id;

    console.log(`User ${userId} connected with socket ${socketId}`);

    // Add user to online presence
    addUserSocket(userId, socketId);

    // Broadcast online event respecting privacy
    (async () => {
      try {
        const allSocketIds = await io.fetchSockets();
        for (const s of allSocketIds) {
          if (s.id === socketId) continue; // Skip self
          const viewerId = Number(s.user.id);
          const canSee = await canSeeOnlineStatus(userId, viewerId);
          if (canSee) {
            s.emit('user_online', { userId });
          }
        }
      } catch (error) {
        console.error('Error checking online status privacy:', error.message);
      }
    })();

    // Send list of online users to the newly connected user (respecting their privacy settings)
    (async () => {
      try {
        const onlineIds = getOnlineUserIds();
        const visibleOnlineIds = [];
        for (const onlineId of onlineIds) {
          if (onlineId === userId) {
            visibleOnlineIds.push(onlineId);
            continue;
          }
          const canSee = await canSeeOnlineStatus(onlineId, userId);
          if (canSee) {
            visibleOnlineIds.push(onlineId);
          }
        }
        socket.emit('online_users', { userIds: visibleOnlineIds });
      } catch (error) {
        console.error('Error filtering online users:', error.message);
        socket.emit('online_users', { userIds: getOnlineUserIds() });
      }
    })();

    // Deliver pending messages (offline delivery)
    (async () => {
      try {
        const pendingMessages = await Message.find({
          receiverId: userId,
          status: 'sent'
        }).sort({ createdAt: 1 });

        if (pendingMessages.length > 0) {
          console.log(`Delivering ${pendingMessages.length} pending messages to user ${userId}`);

          for (const message of pendingMessages) {
            // Update status to delivered
            await Message.findByIdAndUpdate(message._id, { status: 'delivered' });
            message.status = 'delivered';

            const replyToPreview = await loadReplyPreview(message.replyTo);
            const messageData = serializeMessage(message, { replyToPreview });

            // Emit to user
            socket.emit('message_received', messageData);

            // Notify sender of delivered status
            const senderSocketIds = getUserSocketIds(message.senderId);
            if (senderSocketIds.length > 0) {
              senderSocketIds.forEach(sid => {
                io.to(sid).emit('message_status', {
                  messageId: message._id.toString(),
                  status: 'delivered'
                });
              });
            }
          }
        }
      } catch (error) {
        console.error('Error delivering pending messages:', error.message);
      }
    })();

    // Handle send_message event
    socket.on('send_message', async (data, callback) => {
      try {
        const senderId = userId;
        const { receiverId, content } = data;
        const replyTo = data.replyTo && typeof data.replyTo === 'object'
          ? (data.replyTo.id || data.replyTo._id || null)
          : (data.replyTo || null);

        // Validate receiverId
        if (!receiverId || Number(receiverId) <= 0) {
          return fail(socket, callback, 'Invalid receiver ID');
        }

        // Validate content
        if (!content || typeof content !== 'string') {
          return fail(socket, callback, 'Message content is required');
        }

        const trimmedContent = content.trim();
        if (!trimmedContent) {
          return fail(socket, callback, 'Message cannot be empty');
        }

        const receiverIdNum = Number(receiverId);

        // Cannot send to self
        if (receiverIdNum === senderId) {
          return fail(socket, callback, 'Cannot send message to yourself');
        }

        // Verify receiver exists
        const receiver = await findUserById(receiverIdNum);
        if (!receiver) {
          return fail(socket, callback, 'Receiver not found');
        }

        // Verify contact relationship
        const contact = await findContact(senderId, receiverIdNum);
        if (!contact) {
          return fail(socket, callback, 'You can only send messages to your contacts');
        }

        // Verify not blocked
        const blocked = await isEitherBlocked(senderId, receiverIdNum);
        if (blocked) {
          return fail(socket, callback, 'Cannot send message to this user');
        }

        // Validate replyTo if provided
        let originalMessage = null;
        if (replyTo) {
          if (!mongoose.Types.ObjectId.isValid(replyTo)) {
            return fail(socket, callback, 'Original message not found');
          }

          originalMessage = await Message.findById(replyTo);
          if (!originalMessage) {
            return fail(socket, callback, 'Original message not found');
          }

          // Verify the original message belongs to the same conversation
          const originalConversationId = generateConversationId(
            originalMessage.senderId,
            originalMessage.receiverId
          );
          const newConversationId = generateConversationId(senderId, receiverIdNum);

          if (originalConversationId !== newConversationId) {
            return fail(socket, callback, 'Cannot reply to message from different conversation');
          }

          // Verify the original message is not deleted
          if (originalMessage.isDeleted || originalMessage.deletedAt) {
            return fail(socket, callback, 'Cannot reply to deleted message');
          }
        }

        // Generate conversation ID
        const conversationId = generateConversationId(senderId, receiverIdNum);

        // Save exactly one message to MongoDB with status "sent"
        const message = await Message.create({
          conversationId,
          senderId,
          receiverId: receiverIdNum,
          content: trimmedContent,
          messageType: 'text',
          status: 'sent',
          replyTo: originalMessage ? originalMessage._id : null,
        });

        const messageData = serializeMessage(message, {
          replyToPreview: buildReplyPreview(originalMessage),
          reactions: {},
        });

        // Emit to receiver if online
        const receiverSocketIds = getUserSocketIds(receiverIdNum);
        if (receiverSocketIds.length > 0) {
          // Update status to delivered
          await Message.findByIdAndUpdate(message._id, { status: 'delivered' });
          messageData.status = 'delivered';

          receiverSocketIds.forEach(sid => {
            io.to(sid).emit('message_received', messageData);
          });

          // Notify sender of delivered status
          socket.emit('message_status', {
            messageId: message._id.toString(),
            status: 'delivered'
          });
        } else {
          // Receiver is offline - create notification
          const sender = await findUserById(senderId);
          await createAndEmitNotification(
            null,
            receiverIdNum,
            'message',
            'New message',
            `You have a new message from ${sender.username}`,
            String(senderId)
          );
        }

        // Acknowledge to sender
        callback?.({ success: true, message: messageData }) ||
          socket.emit('message_sent', messageData);

      } catch (error) {
        console.error('Send message error:', error.message);
        callback?.({ error: 'Failed to send message' }) ||
          socket.emit('chat_error', { message: 'Failed to send message' });
      }
    });

    // Handle mark_messages_read event
    socket.on('mark_messages_read', async (data, callback) => {
      try {
        const receiverId = userId;
        const { senderId } = data;

        // Validate senderId
        if (!senderId || Number(senderId) <= 0) {
          return callback?.({ error: 'Invalid sender ID' }) ||
                 socket.emit('chat_error', { message: 'Invalid sender ID' });
        }

        const senderIdNum = Number(senderId);

        // Cannot mark own messages as read
        if (senderIdNum === receiverId) {
          return callback?.({ error: 'Cannot mark your own messages as read' }) ||
                 socket.emit('chat_error', { message: 'Cannot mark your own messages as read' });
        }

        // Update unread messages from this sender to this receiver
        const updatedMessages = await Message.updateMany(
          {
            senderId: senderIdNum,
            receiverId: receiverId,
            status: { $ne: 'read' }
          },
          { status: 'read' }
        );

        if (updatedMessages.modifiedCount > 0) {
          const statusPayload = {
            senderId: senderIdNum,
            receiverId: receiverId,
            status: 'read'
          };

          // Check if BOTH receiver and sender have read receipts enabled (WhatsApp rule)
          const [receiverReadReceipts, senderReadReceipts] = await Promise.all([
            hasReadReceiptsEnabled(receiverId),
            hasReadReceiptsEnabled(senderIdNum),
          ]);

          // Notify sender sockets only if both have read receipts enabled
          if (receiverReadReceipts && senderReadReceipts) {
            const senderSocketIds = getUserSocketIds(senderIdNum);
            senderSocketIds.forEach(sid => {
              io.to(sid).emit('message_status', statusPayload);
            });
          }

          // Always notify receiver sockets (they marked their own messages as read)
          const receiverSocketIds = getUserSocketIds(receiverId);
          receiverSocketIds.forEach(sid => {
            io.to(sid).emit('message_status', statusPayload);
          });
        }

        callback?.({ success: true, count: updatedMessages.modifiedCount });

      } catch (error) {
        console.error('Mark messages read error:', error.message);
        callback?.({ error: 'Failed to mark messages as read' }) ||
          socket.emit('chat_error', { message: 'Failed to mark messages as read' });
      }
    });

    // Handle typing_start event
    socket.on('typing_start', async (data, callback) => {
      try {
        const senderId = userId;
        const { receiverId } = data;

        // Validate receiverId
        if (!receiverId || Number(receiverId) <= 0) {
          return callback?.({ error: 'Invalid receiver ID' }) ||
                 socket.emit('chat_error', { message: 'Invalid receiver ID' });
        }

        const receiverIdNum = Number(receiverId);

        // Cannot type to self
        if (receiverIdNum === senderId) {
          return callback?.({ error: 'Cannot type to yourself' }) ||
                 socket.emit('chat_error', { message: 'Cannot type to yourself' });
        }

        // Verify receiver exists
        const receiver = await findUserById(receiverIdNum);
        if (!receiver) {
          return callback?.({ error: 'Receiver not found' }) ||
                 socket.emit('chat_error', { message: 'Receiver not found' });
        }

        // Verify not blocked
        const blocked = await isEitherBlocked(senderId, receiverIdNum);
        if (blocked) {
          return callback?.({ error: 'Cannot type to this user' }) ||
                 socket.emit('chat_error', { message: 'Cannot type to this user' });
        }

        // Check if receiver can see sender's typing indicators
        const canSeeTypingIndicator = await canSeeTyping(senderId, receiverIdNum);
        if (!canSeeTypingIndicator) {
          return callback?.({ success: true });
        }

        // Forward typing_start to receiver
        const receiverSocketIds = getUserSocketIds(receiverIdNum);
        if (receiverSocketIds.length > 0) {
          receiverSocketIds.forEach(sid => {
            io.to(sid).emit('typing_start', { userId: senderId });
          });
        }

        callback?.({ success: true });

      } catch (error) {
        console.error('Typing start error:', error.message);
        callback?.({ error: 'Failed to send typing indicator' }) ||
          socket.emit('chat_error', { message: 'Failed to send typing indicator' });
      }
    });

    // Handle typing_stop event
    socket.on('typing_stop', async (data, callback) => {
      try {
        const senderId = userId;
        const { receiverId } = data;

        // Validate receiverId
        if (!receiverId || Number(receiverId) <= 0) {
          return callback?.({ error: 'Invalid receiver ID' }) ||
                 socket.emit('chat_error', { message: 'Invalid receiver ID' });
        }

        const receiverIdNum = Number(receiverId);

        // Cannot type to self
        if (receiverIdNum === senderId) {
          return callback?.({ error: 'Cannot type to yourself' }) ||
                 socket.emit('chat_error', { message: 'Cannot type to yourself' });
        }

        // Verify receiver exists
        const receiver = await findUserById(receiverIdNum);
        if (!receiver) {
          return callback?.({ error: 'Receiver not found' }) ||
                 socket.emit('chat_error', { message: 'Receiver not found' });
        }

        // Verify not blocked
        const blocked = await isEitherBlocked(senderId, receiverIdNum);
        if (blocked) {
          return callback?.({ error: 'Cannot type to this user' }) ||
                 socket.emit('chat_error', { message: 'Cannot type to this user' });
        }

        // Check if receiver can see sender's typing indicators
        const canSeeTypingIndicator = await canSeeTyping(senderId, receiverIdNum);
        if (!canSeeTypingIndicator) {
          return callback?.({ success: true });
        }

        // Forward typing_stop to receiver
        const receiverSocketIds = getUserSocketIds(receiverIdNum);
        if (receiverSocketIds.length > 0) {
          receiverSocketIds.forEach(sid => {
            io.to(sid).emit('typing_stop', { userId: senderId });
          });
        }

        callback?.({ success: true });

      } catch (error) {
        console.error('Typing stop error:', error.message);
        callback?.({ error: 'Failed to send typing indicator' }) ||
          socket.emit('chat_error', { message: 'Failed to send typing indicator' });
      }
    });

    // Handle add_reaction event
    socket.on('add_reaction', async (data, callback) => {
      try {
        const senderId = userId;
        const { messageId, reaction } = data;

        // Validate messageId
        if (!messageId) {
          return callback?.({ error: 'Message ID is required' }) ||
                 socket.emit('chat_error', { message: 'Message ID is required' });
        }

        // Validate reaction
        if (!reaction || !ALLOWED_REACTIONS.includes(reaction)) {
          return callback?.({ error: 'Invalid reaction' }) ||
                 socket.emit('chat_error', { message: 'Invalid reaction' });
        }

        // Find the message
        const message = await Message.findById(messageId);
        if (!message) {
          return callback?.({ error: 'Message not found' }) ||
                 socket.emit('chat_error', { message: 'Message not found' });
        }

        // Verify the user belongs to the conversation
        if (message.senderId !== senderId && message.receiverId !== senderId) {
          return fail(socket, callback, 'You can only react to messages in your conversations');
        }

        // Verify the message is not deleted
        if (message.isDeleted || message.deletedAt) {
          return fail(socket, callback, 'Cannot react to deleted message');
        }

        const otherUserId = message.senderId === senderId ? message.receiverId : message.senderId;

        // Verify users are contacts
        const contact = await findContact(senderId, otherUserId);
        if (!contact) {
          return fail(socket, callback, 'You can only react to messages with your contacts');
        }

        // Verify not blocked
        const blocked = await isEitherBlocked(senderId, otherUserId);
        if (blocked) {
          return fail(socket, callback, 'Cannot react to message from blocked user');
        }

        // Create or update the reaction (one per user per message)
        await MessageReaction.findOneAndUpdate(
          { messageId: message._id, userId: senderId },
          { messageId: message._id, userId: senderId, reaction, createdAt: new Date() },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        const allReactions = await MessageReaction.find({ messageId: message._id });
        const reactionCounts = countReactions(allReactions);

        const reactionData = {
          messageId: message._id.toString(),
          userId: senderId,
          reaction,
          counts: reactionCounts,
        };

        emitToConversation(io, message, 'reaction_updated', reactionData);

        callback?.({ success: true, reaction: reactionData });

      } catch (error) {
        console.error('Add reaction error:', error.message);
        callback?.({ error: 'Failed to add reaction' }) ||
          socket.emit('chat_error', { message: 'Failed to add reaction' });
      }
    });

    // Handle remove_reaction event
    socket.on('remove_reaction', async (data, callback) => {
      try {
        const senderId = userId;
        const { messageId } = data;

        // Validate messageId
        if (!messageId) {
          return callback?.({ error: 'Message ID is required' }) ||
                 socket.emit('chat_error', { message: 'Message ID is required' });
        }

        // Find the message
        const message = await Message.findById(messageId);
        if (!message) {
          return fail(socket, callback, 'Message not found');
        }

        if (message.senderId !== senderId && message.receiverId !== senderId) {
          return fail(socket, callback, 'You can only remove reactions in your conversations');
        }

        const otherUserId = message.senderId === senderId ? message.receiverId : message.senderId;
        const contact = await findContact(senderId, otherUserId);
        if (!contact) {
          return fail(socket, callback, 'You can only remove reactions with your contacts');
        }

        const blocked = await isEitherBlocked(senderId, otherUserId);
        if (blocked) {
          return fail(socket, callback, 'Cannot remove reaction for blocked user');
        }

        // Remove only the authenticated user's reaction
        await MessageReaction.deleteOne({ messageId: message._id, userId: senderId });

        const allReactions = await MessageReaction.find({ messageId: message._id });
        const reactionCounts = countReactions(allReactions);

        const reactionData = {
          messageId: message._id.toString(),
          userId: senderId,
          reaction: null,
          counts: reactionCounts,
        };

        emitToConversation(io, message, 'reaction_updated', reactionData);

        callback?.({ success: true, reaction: reactionData });

      } catch (error) {
        console.error('Remove reaction error:', error.message);
        callback?.({ error: 'Failed to remove reaction' }) ||
          socket.emit('chat_error', { message: 'Failed to remove reaction' });
      }
    });

    // Handle delete_message event
    socket.on('delete_message', async (data, callback) => {
      try {
        const senderId = userId;
        const { messageId } = data;

        // Validate messageId
        if (!messageId) {
          return callback?.({ error: 'Message ID is required' }) ||
                 socket.emit('chat_error', { message: 'Message ID is required' });
        }

        // Find the message
        const message = await Message.findById(messageId);
        if (!message) {
          return callback?.({ error: 'Message not found' }) ||
                 socket.emit('chat_error', { message: 'Message not found' });
        }

        // Verify the user is the sender
        if (message.senderId !== senderId) {
          return callback?.({ error: 'You can only delete your own messages' }) ||
                 socket.emit('chat_error', { message: 'You can only delete your own messages' });
        }

        // Soft delete the existing message (do not remove the document)
        const deletedMessage = await Message.findByIdAndUpdate(
          message._id,
          {
            isDeleted: true,
            deletedAt: new Date(),
          },
          { new: true }
        );

        const deleteData = {
          messageId: deletedMessage._id.toString(),
          isDeleted: deletedMessage.isDeleted,
          deletedAt: deletedMessage.deletedAt,
        };

        emitToConversation(io, deletedMessage, 'message_deleted', deleteData);

        callback?.({ success: true, message: deleteData });

      } catch (error) {
        console.error('Delete message error:', error.message);
        callback?.({ error: 'Failed to delete message' }) ||
          socket.emit('chat_error', { message: 'Failed to delete message' });
      }
    });

    // ==================== CALL SIGNALING ====================

    // Handle call_initiate - caller wants to start a voice/video call
    socket.on('call_initiate', async (data, callback) => {
      try {
        const callerId = userId;
        const { receiverId, callType } = data; // callType: 'voice' or 'video'

        if (!receiverId || Number(receiverId) <= 0) {
          return fail(socket, callback, 'Invalid receiver ID');
        }
        if (!['voice', 'video'].includes(callType)) {
          return fail(socket, callback, 'Invalid call type');
        }

        const receiverIdNum = Number(receiverId);
        if (receiverIdNum === callerId) {
          return fail(socket, callback, 'Cannot call yourself');
        }

        const receiver = await findUserById(receiverIdNum);
        if (!receiver) {
          return fail(socket, callback, 'User not found');
        }

        const contact = await findContact(callerId, receiverIdNum);
        if (!contact) {
          return fail(socket, callback, 'You can only call your contacts');
        }

        const blocked = await isEitherBlocked(callerId, receiverIdNum);
        if (blocked) {
          return fail(socket, callback, 'Cannot call this user');
        }

        const receiverSocketIds = getUserSocketIds(receiverIdNum);
        if (receiverSocketIds.length === 0) {
          return fail(socket, callback, 'User is offline');
        }

        const caller = await findUserById(callerId);
        const callId = `call_${callerId}_${receiverIdNum}_${Date.now()}`;

        // Create call record in database
        const call = await Call.create({
          callerId,
          receiverId: receiverIdNum,
          callType: callType === 'video' ? 'video' : 'audio',
          status: 'ringing'
        });

        // Send incoming call to receiver
        receiverSocketIds.forEach(sid => {
          io.to(sid).emit('call_incoming', {
            callId: call._id.toString(),
            callerId,
            callerName: caller ? caller.username : `User ${callerId}`,
            callType,
          });
        });

        callback?.({ success: true, callId: call._id.toString() });
      } catch (error) {
        console.error('Call initiate error:', error.message);
        fail(socket, callback, 'Failed to initiate call');
      }
    });

    // Handle call_accept - receiver accepts the call
    socket.on('call_accept', async (data, callback) => {
      try {
        const { callId, callerId } = data;
        if (!callId || !callerId) {
          return fail(socket, callback, 'Missing call data');
        }

        // Update call status to connected
        await Call.findByIdAndUpdate(callId, {
          status: 'connected',
          startTime: new Date()
        });

        const callerSocketIds = getUserSocketIds(Number(callerId));
        callerSocketIds.forEach(sid => {
          io.to(sid).emit('call_accepted', { callId, accepterId: userId });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('Call accept error:', error.message);
        fail(socket, callback, 'Failed to accept call');
      }
    });

    // Handle call_reject - receiver rejects/declines the call
    socket.on('call_reject', async (data, callback) => {
      try {
        const { callId, callerId, reason } = data;
        if (!callId || !callerId) {
          return fail(socket, callback, 'Missing call data');
        }

        // Update call status to rejected
        await Call.findByIdAndUpdate(callId, {
          status: 'rejected',
          endTime: new Date()
        });

        const callerSocketIds = getUserSocketIds(Number(callerId));
        callerSocketIds.forEach(sid => {
          io.to(sid).emit('call_rejected', {
            callId,
            rejecterId: userId,
            reason: reason || 'declined',
          });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('Call reject error:', error.message);
        fail(socket, callback, 'Failed to reject call');
      }
    });

    // Handle call_end - either party ends the call
    socket.on('call_end', async (data, callback) => {
      try {
        const { callId, remoteUserId } = data;
        if (!callId || !remoteUserId) {
          return fail(socket, callback, 'Missing call data');
        }

        // Update call status and calculate duration
        const call = await Call.findById(callId);
        if (call && call.status === 'connected' && call.startTime) {
          const endTime = new Date();
          const duration = Math.floor((endTime - call.startTime) / 1000); // in seconds

          await Call.findByIdAndUpdate(callId, {
            status: 'ended',
            endTime,
            duration,
            endedBy: userId
          });
        } else if (call) {
          await Call.findByIdAndUpdate(callId, {
            status: (call.status === 'ringing' || call.status === 'initiated') ? 'missed' : 'ended',
            endTime: new Date(),
            endedBy: userId
          });
        }

        const remoteSocketIds = getUserSocketIds(Number(remoteUserId));
        remoteSocketIds.forEach(sid => {
          io.to(sid).emit('call_ended', { callId, endedBy: userId });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('Call end error:', error.message);
        fail(socket, callback, 'Failed to end call');
      }
    });

    // Handle WebRTC offer
    socket.on('call_offer', async (data, callback) => {
      try {
        const { callId, receiverId, offer } = data;
        if (!callId || !receiverId || !offer) {
          return fail(socket, callback, 'Missing offer data');
        }

        const receiverSocketIds = getUserSocketIds(Number(receiverId));
        receiverSocketIds.forEach(sid => {
          io.to(sid).emit('call_offer', {
            callId,
            callerId: userId,
            offer,
          });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('Call offer error:', error.message);
        fail(socket, callback, 'Failed to send offer');
      }
    });

    // Handle WebRTC answer
    socket.on('call_answer', async (data, callback) => {
      try {
        const { callId, callerId, answer } = data;
        if (!callId || !callerId || !answer) {
          return fail(socket, callback, 'Missing answer data');
        }

        const callerSocketIds = getUserSocketIds(Number(callerId));
        callerSocketIds.forEach(sid => {
          io.to(sid).emit('call_answer', {
            callId,
            answererId: userId,
            answer,
          });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('Call answer error:', error.message);
        fail(socket, callback, 'Failed to send answer');
      }
    });

    // Handle ICE candidates
    socket.on('call_ice_candidate', async (data, callback) => {
      try {
        const { callId, remoteUserId, candidate } = data;
        if (!callId || !remoteUserId || !candidate) {
          return fail(socket, callback, 'Missing ICE candidate data');
        }

        const remoteSocketIds = getUserSocketIds(Number(remoteUserId));
        remoteSocketIds.forEach(sid => {
          io.to(sid).emit('call_ice_candidate', {
            callId,
            fromUserId: userId,
            candidate,
          });
        });

        callback?.({ success: true });
      } catch (error) {
        console.error('ICE candidate error:', error.message);
        fail(socket, callback, 'Failed to relay ICE candidate');
      }
    });

    // ==================== END CALL SIGNALING ====================

    // Handle disconnect
    socket.on('disconnect', async () => {
      console.log(`User ${userId} disconnected socket ${socketId}`);

      // Remove socket from online presence
      const isUserOffline = removeUserSocket(userId, socketId);

      // Update last_seen when user goes offline
      if (isUserOffline) {
        await updateLastSeen(userId);

        // Broadcast offline event respecting privacy
        try {
          const allSocketIds = await io.fetchSockets();
          for (const s of allSocketIds) {
            const viewerId = Number(s.user.id);
            const canSee = await canSeeOnlineStatus(userId, viewerId);
            if (canSee) {
              s.emit('user_offline', { userId });
            }
          }
        } catch (error) {
          console.error('Error checking online status privacy on disconnect:', error.message);
        }
      }
    });
  });
}

module.exports = {
  registerChatHandlers,
};
