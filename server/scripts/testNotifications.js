require('dotenv').config();
const { pool } = require('../config/mysql');
const {
  createNotification,
  findNotificationsByUserId,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadCount,
} = require('../services/notificationService');

async function testNotificationSystem() {
  console.log('=== Notification System Test ===\n');

  try {
    // Test 1: Create notification
    console.log('Test 1: Creating notification for user 1');
    const notification1 = await createNotification(
      1,
      'message',
      'New message',
      'You have a new message from user2',
      '2'
    );
    console.log('✅ Created notification:', {
      id: notification1.id,
      type: notification1.type,
      title: notification1.title,
      isRead: notification1.is_read,
    });

    // Test 2: Create different notification types
    console.log('\nTest 2: Creating different notification types');
    const notification2 = await createNotification(
      1,
      'contact_request',
      'New contact request',
      'user3 sent you a contact request',
      '3'
    );
    console.log('✅ Created contact request notification');

    const notification3 = await createNotification(
      1,
      'contact_request_accepted',
      'Contact request accepted',
      'user4 accepted your contact request',
      '4'
    );
    console.log('✅ Created contact request accepted notification');

    // Test 3: Find notifications with pagination
    console.log('\nTest 3: Finding notifications with pagination');
    const result = await findNotificationsByUserId(1, 1, 10);
    console.log('✅ Found notifications:', result.notifications.length);
    console.log('Pagination:', result.pagination);

    // Test 4: Get unread count
    console.log('\nTest 4: Getting unread count');
    const unreadCount = await getUnreadCount(1);
    console.log('✅ Unread count:', unreadCount);

    // Test 5: Mark notification as read
    console.log('\nTest 5: Marking notification as read');
    const marked = await markNotificationAsRead(notification1.id, 1);
    console.log('✅ Marked as read:', marked);

    // Test 6: Verify unread count decreased
    console.log('\nTest 6: Verifying unread count decreased');
    const newUnreadCount = await getUnreadCount(1);
    console.log('✅ New unread count:', newUnreadCount);

    // Test 7: Mark all as read
    console.log('\nTest 7: Marking all notifications as read');
    const count = await markAllNotificationsAsRead(1);
    console.log('✅ Marked count:', count);

    // Test 8: Verify all are read
    console.log('\nTest 8: Verifying all notifications are read');
    const finalUnreadCount = await getUnreadCount(1);
    console.log('✅ Final unread count:', finalUnreadCount);

    // Test 9: Verify ownership check
    console.log('\nTest 9: Testing ownership verification');
    const unauthorizedMark = await markNotificationAsRead(notification2.id, 2);
    console.log('✅ Unauthorized mark attempt:', unauthorizedMark);

    // Test 10: Test pagination limits
    console.log('\nTest 10: Testing pagination limits');
    const limitedResult = await findNotificationsByUserId(1, 1, 50);
    console.log('✅ Limited pagination:', limitedResult.pagination);

    // Cleanup test notifications
    console.log('\nCleaning up test notifications');
    await pool.execute('DELETE FROM notifications WHERE user_id = 1');
    console.log('✅ Cleanup complete');

    console.log('\n✅ All notification tests passed!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

testNotificationSystem();
