const { pool } = require('../config/mysql');
const { findUserById } = require('../models/user');
const { getUserSocketIds } = require('../utils/onlinePresence');

/**
 * Create a notification for a user
 * @param {number} userId - The recipient user ID
 * @param {string} type - Notification type (message, contact_request, contact_request_accepted, incoming_call)
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string|null} referenceId - Optional reference ID
 * @param {object} connection - Optional database connection for transactions
 * @returns {Promise<object>} Created notification
 */
async function createNotification(userId, type, title, message, referenceId = null, connection = null) {
  const db = connection || pool;
  const [result] = await db.execute(
    `INSERT INTO notifications (user_id, type, title, message, reference_id)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, type, title, message, referenceId]
  );

  const [rows] = await db.execute(
    'SELECT * FROM notifications WHERE id = ?',
    [result.insertId]
  );

  return rows[0];
}

/**
 * Create notification and emit to online user via Socket.IO
 * @param {object} io - Socket.IO instance (optional, will use global.io if not provided)
 * @param {number} userId - The recipient user ID
 * @param {string} type - Notification type
 * @param {string} title - Notification title
 * @param {string} message - Notification message
 * @param {string|null} referenceId - Optional reference ID
 * @param {object} connection - Optional database connection
 * @returns {Promise<object>} Created notification
 */
async function createAndEmitNotification(io, userId, type, title, message, referenceId = null, connection = null) {
  const notification = await createNotification(userId, type, title, message, referenceId, connection);

  // Use global.io if not provided
  const ioInstance = io || global.io;

  // Emit to online user if connected and io instance is available
  if (ioInstance) {
    const socketIds = getUserSocketIds(userId);
    if (socketIds.length > 0) {
      const notificationData = {
        id: notification.id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        referenceId: notification.reference_id,
        isRead: notification.is_read,
        createdAt: notification.created_at,
      };

      socketIds.forEach(socketId => {
        ioInstance.to(socketId).emit('notification', notificationData);
      });
    }
  }

  return notification;
}

/**
 * Find notifications for a user with pagination
 * @param {number} userId - User ID
 * @param {number} page - Page number (default 1)
 * @param {number} limit - Items per page (max 50)
 * @returns {Promise<object>} Notifications with pagination info
 */
async function findNotificationsByUserId(userId, page = 1, limit = 20) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const safePage = Math.max(1, Number(page) || 1);
  const offset = (safePage - 1) * safeLimit;

  const [notifications] = await pool.execute(
    `SELECT * FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [userId, safeLimit, offset]
  );

  const [countResult] = await pool.execute(
    'SELECT COUNT(*) as total FROM notifications WHERE user_id = ?',
    [userId]
  );

  const total = countResult[0].total;

  return {
    notifications: notifications.map(n => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      referenceId: n.reference_id,
      isRead: n.is_read,
      createdAt: n.created_at,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
}

/**
 * Mark a notification as read
 * @param {number} notificationId - Notification ID
 * @param {number} userId - User ID (for ownership verification)
 * @returns {Promise<boolean>} True if updated
 */
async function markNotificationAsRead(notificationId, userId) {
  const [result] = await pool.execute(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = ? AND user_id = ?`,
    [notificationId, userId]
  );

  return result.affectedRows > 0;
}

/**
 * Mark all notifications as read for a user
 * @param {number} userId - User ID
 * @returns {Promise<number>} Number of updated notifications
 */
async function markAllNotificationsAsRead(userId) {
  const [result] = await pool.execute(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE user_id = ? AND is_read = FALSE`,
    [userId]
  );

  return result.affectedRows;
}

/**
 * Get unread count for a user
 * @param {number} userId - User ID
 * @returns {Promise<number>} Unread count
 */
async function getUnreadCount(userId) {
  const [result] = await pool.execute(
    'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = FALSE',
    [userId]
  );

  return result[0].count;
}

module.exports = {
  createNotification,
  createAndEmitNotification,
  findNotificationsByUserId,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadCount,
};
