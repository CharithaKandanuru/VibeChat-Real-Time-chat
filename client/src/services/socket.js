import { io } from 'socket.io-client';

let socket = null;

/**
 * Initialize Socket.IO connection with JWT authentication
 * @param {string} token - JWT token
 * @returns {Socket} Socket.IO instance
 */
export function initializeSocket(token) {
  if (socket) {
    socket.disconnect();
  }

  const serverUrl = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';

  socket = io(serverUrl, {
    auth: {
      token,
    },
    transports: ['websocket'],
  });

  return socket;
}

/**
 * Get the current socket instance
 * @returns {Socket|null} Socket.IO instance or null if not initialized
 */
export function getSocket() {
  return socket;
}

/**
 * Disconnect the socket connection
 */
export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

/**
 * Send a message
 * @param {number} receiverId - ID of the receiver
 * @param {string} content - Message content
 * @param {string} replyTo - Optional ID of message being replied to
 * @returns {Promise} Promise that resolves when message is sent
 */
export function sendMessage(receiverId, content, replyTo = null) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  const replyToId = replyTo && typeof replyTo === 'object'
    ? (replyTo.id || replyTo._id || null)
    : replyTo;
  return new Promise((resolve, reject) => {
    socket.emit('send_message', { receiverId, content, replyTo: replyToId || null }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Start typing indicator
 * @param {number} receiverId - ID of the receiver
 * @returns {Promise} Promise that resolves when typing is started
 */
export function startTyping(receiverId) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('typing_start', { receiverId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Stop typing indicator
 * @param {number} receiverId - ID of the receiver
 * @returns {Promise} Promise that resolves when typing is stopped
 */
export function stopTyping(receiverId) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('typing_stop', { receiverId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Mark messages as read
 * @param {number} senderId - ID of the sender whose messages to mark as read
 * @returns {Promise} Promise that resolves when messages are marked as read
 */
export function markMessagesRead(senderId) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('mark_messages_read', { senderId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Listen for message status updates
 * @param {Function} callback - Callback function for message status events
 */
export function onMessageStatus(callback) {
  if (!socket) {
    return;
  }
  socket.on('message_status', callback);
}

/**
 * Listen for message received events
 * @param {Function} callback - Callback function for message received events
 */
export function onMessageReceived(callback) {
  if (!socket) {
    return;
  }
  socket.on('message_received', callback);
}

/**
 * Listen for user online events
 * @param {Function} callback - Callback function for user online events
 */
export function onUserOnline(callback) {
  if (!socket) {
    return;
  }
  socket.on('user_online', callback);
}

/**
 * Listen for user offline events
 * @param {Function} callback - Callback function for user offline events
 */
export function onUserOffline(callback) {
  if (!socket) {
    return;
  }
  socket.on('user_offline', callback);
}

/**
 * Remove message received listener
 * @param {Function} callback - Callback function to remove
 */
export function offMessageReceived(callback) {
  if (!socket) {
    return;
  }
  socket.off('message_received', callback);
}

/**
 * Remove user online listener
 * @param {Function} callback - Callback function to remove
 */
export function offUserOnline(callback) {
  if (!socket) {
    return;
  }
  socket.off('user_online', callback);
}

/**
 * Remove user offline listener
 * @param {Function} callback - Callback function to remove
 */
export function offUserOffline(callback) {
  if (!socket) {
    return;
  }
  socket.off('user_offline', callback);
}

/**
 * Listen for typing start events
 * @param {Function} callback - Callback function for typing start events
 */
export function onTypingStart(callback) {
  if (!socket) {
    return;
  }
  socket.on('typing_start', callback);
}

/**
 * Listen for typing stop events
 * @param {Function} callback - Callback function for typing stop events
 */
export function onTypingStop(callback) {
  if (!socket) {
    return;
  }
  socket.on('typing_stop', callback);
}

/**
 * Remove message status listener
 * @param {Function} callback - Callback function to remove
 */
export function offMessageStatus(callback) {
  if (!socket) {
    return;
  }
  socket.off('message_status', callback);
}

/**
 * Remove typing start listener
 * @param {Function} callback - Callback function to remove
 */
export function offTypingStart(callback) {
  if (!socket) {
    return;
  }
  socket.off('typing_start', callback);
}

/**
 * Remove typing stop listener
 * @param {Function} callback - Callback function to remove
 */
export function offTypingStop(callback) {
  if (!socket) {
    return;
  }
  socket.off('typing_stop', callback);
}

/**
 * Add reaction to a message
 * @param {string} messageId - ID of the message
 * @param {string} reaction - Reaction emoji
 * @returns {Promise} Promise that resolves when reaction is added
 */
export function addReaction(messageId, reaction) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('add_reaction', { messageId, reaction }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Remove reaction from a message
 * @param {string} messageId - ID of the message
 * @returns {Promise} Promise that resolves when reaction is removed
 */
export function removeReaction(messageId) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('remove_reaction', { messageId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Delete a message
 * @param {string} messageId - ID of the message
 * @returns {Promise} Promise that resolves when message is deleted
 */
export function deleteMessage(messageId) {
  if (!socket) {
    return Promise.reject(new Error('Socket not initialized'));
  }
  return new Promise((resolve, reject) => {
    socket.emit('delete_message', { messageId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

/**
 * Listen for reaction updates
 * @param {Function} callback - Callback function for reaction update events
 */
export function onReactionUpdated(callback) {
  if (!socket) {
    return;
  }
  socket.on('reaction_updated', callback);
}

/**
 * Listen for message deleted events
 * @param {Function} callback - Callback function for message deleted events
 */
export function onMessageDeleted(callback) {
  if (!socket) {
    return;
  }
  socket.on('message_deleted', callback);
}

/**
 * Remove reaction updated listener
 * @param {Function} callback - Callback function to remove
 */
export function offReactionUpdated(callback) {
  if (!socket) {
    return;
  }
  socket.off('reaction_updated', callback);
}

/**
 * Remove message deleted listener
 * @param {Function} callback - Callback function to remove
 */
export function offMessageDeleted(callback) {
  if (!socket) {
    return;
  }
  socket.off('message_deleted', callback);
}

/**
 * Listen for notification events
 * @param {Function} callback - Callback function for notification events
 */
export function onNotification(callback) {
  if (!socket) {
    return;
  }
  socket.on('notification', callback);
}

/**
 * Remove notification listener
 * @param {Function} callback - Callback function to remove
 */
export function offNotification(callback) {
  if (!socket) {
    return;
  }
  socket.off('notification', callback);
}

// ==================== CALL FUNCTIONS ====================

/**
 * Initiate a call
 */
export function callInitiate(receiverId, callType) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_initiate', { receiverId, callType }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * Accept an incoming call
 */
export function callAccept(callId, callerId) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_accept', { callId, callerId }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * Reject an incoming call
 */
export function callReject(callId, callerId, reason = 'declined') {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_reject', { callId, callerId, reason }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * End an active call
 */
export function callEnd(callId, remoteUserId) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_end', { callId, remoteUserId }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * Send WebRTC offer
 */
export function callSendOffer(callId, receiverId, offer) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_offer', { callId, receiverId, offer }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * Send WebRTC answer
 */
export function callSendAnswer(callId, callerId, answer) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_answer', { callId, callerId, answer }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

/**
 * Send ICE candidate
 */
export function callSendIceCandidate(callId, remoteUserId, candidate) {
  if (!socket) return Promise.reject(new Error('Socket not initialized'));
  return new Promise((resolve, reject) => {
    socket.emit('call_ice_candidate', { callId, remoteUserId, candidate }, (response) => {
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}
