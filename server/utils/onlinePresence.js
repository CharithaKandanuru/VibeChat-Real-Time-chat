/**
 * Online presence tracking
 * Maps userId -> Set of socket IDs
 * Supports multiple connections per user
 */

const onlineUsers = new Map(); // userId -> Set of socket IDs

/**
 * Add a socket connection for a user
 */
function addUserSocket(userId, socketId) {
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socketId);
}

/**
 * Remove a socket connection for a user
 * Returns true if user has no more connections
 */
function removeUserSocket(userId, socketId) {
  const sockets = onlineUsers.get(userId);
  if (!sockets) {
    return true;
  }
  
  sockets.delete(socketId);
  
  if (sockets.size === 0) {
    onlineUsers.delete(userId);
    return true;
  }
  
  return false;
}

/**
 * Check if a user is online
 */
function isUserOnline(userId) {
  return onlineUsers.has(userId) && onlineUsers.get(userId).size > 0;
}

/**
 * Get all online user IDs
 */
function getOnlineUserIds() {
  return Array.from(onlineUsers.keys());
}

/**
 * Get socket IDs for a user
 */
function getUserSocketIds(userId) {
  const sockets = onlineUsers.get(userId);
  return sockets ? Array.from(sockets) : [];
}

module.exports = {
  addUserSocket,
  removeUserSocket,
  isUserOnline,
  getOnlineUserIds,
  getUserSocketIds,
};
