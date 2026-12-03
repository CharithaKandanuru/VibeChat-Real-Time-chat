require('dotenv').config();
const mongoose = require('mongoose');
const { connectMongoDB } = require('../config/mongodb');
const Message = require('../models/Message');
const { MessageReaction } = require('../models/MessageReaction');

async function verifyTTLIndexes() {
  try {
    await connectMongoDB();
    console.log('Connected to MongoDB\n');

    // Check Message indexes
    console.log('=== Message Collection Indexes ===');
    const messageIndexes = await Message.collection.getIndexes();
    console.log('Indexes:', JSON.stringify(messageIndexes, null, 2));

    // Check MessageReaction indexes
    console.log('\n=== MessageReaction Collection Indexes ===');
    const reactionIndexes = await MessageReaction.collection.getIndexes();
    console.log('Indexes:', JSON.stringify(reactionIndexes, null, 2));

    // Verify TTL configuration
    console.log('\n=== TTL Verification ===');
    const messageTTL = messageIndexes['createdAt_1'];
    if (messageTTL && messageTTL.expireAfterSeconds === 86400) {
      console.log('✅ Message TTL index: 86400 seconds (24 hours)');
    } else {
      console.log('❌ Message TTL index not found or incorrect');
    }

    const reactionTTL = reactionIndexes['createdAt_1'];
    if (reactionTTL && reactionTTL.expireAfterSeconds === 86400) {
      console.log('✅ MessageReaction TTL index: 86400 seconds (24 hours)');
    } else {
      console.log('❌ MessageReaction TTL index not found or incorrect');
    }

    // Create a test message to verify createdAt field
    console.log('\n=== Test Message Creation ===');
    const testMessage = await Message.create({
      conversationId: 'test-conversation',
      senderId: 999,
      receiverId: 999,
      content: 'Test message for TTL verification',
      messageType: 'text',
      status: 'sent',
    });
    console.log('Test message created:', testMessage._id);
    console.log('createdAt:', testMessage.createdAt);
    console.log('Will expire at:', new Date(testMessage.createdAt.getTime() + 86400 * 1000));

    // Clean up test message
    await Message.deleteOne({ _id: testMessage._id });
    console.log('Test message cleaned up');

    console.log('\n✅ TTL verification complete');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error verifying TTL:', error.message);
    process.exit(1);
  }
}

verifyTTLIndexes();
