const {
  findNotificationsByUserId,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadCount,
} = require('../services/notificationService');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function getNotifications(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const result = await findNotificationsByUserId(userId, page, limit);

    return res.status(200).json(result);
  } catch (error) {
    console.error('Get notifications failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function markAsRead(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const notificationId = Number(req.params.id);

    if (!notificationId || notificationId <= 0) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }

    const updated = await markNotificationAsRead(notificationId, userId);

    if (!updated) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    return res.status(200).json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Mark notification as read failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function markAllAsRead(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);

    const count = await markAllNotificationsAsRead(userId);

    return res.status(200).json({
      message: 'All notifications marked as read',
      count,
    });
  } catch (error) {
    console.error('Mark all notifications as read failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function getUnreadCountHandler(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);

    const count = await getUnreadCount(userId);

    return res.status(200).json({ count });
  } catch (error) {
    console.error('Get unread count failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCountHandler,
};
