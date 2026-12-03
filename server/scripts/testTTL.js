require('dotenv').config();
const mongoose = require('mongoose');
const { connectMongoDB } = require('../config/mongodb');

// This script is for TESTING ONLY - uses short TTL to verify mechanism
// DO NOT use this in production - it modifies the model TTL to 60 seconds
// The production model uses 86400 seconds (24 hours)

async function testTTLWithShortExpiration() {
  try {
    await connectMongoDB();
    console.log('Connected to MongoDB\n');

    console.log('⚠️  WARNING: This is a TEST script with 60-second TTL');
    console.log('⚠️  DO NOT use in production\n');

    // Create a test schema with short TTL
    const testMessageSchema = new mongoose.Schema({
      conversationId: { type: String, required: true },
      senderId: { type: Number, required: true },
      receiverId: { type: Number, required: true },
      content: { type: String, required: true },
      messageType: { type: String, default: 'text' },
      status: { type: String, default: 'sent' },
      createdAt: { type: Date, default: Date.now, index: true },
    });

    // Short TTL for testing (60 seconds)
    testMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 });

    const TestMessage = mongoose.model('TestMessage', testMessageSchema, 'test_messages');

    console.log('=== Creating Test Collection with 60-second TTL ===');
    await TestMessage.createIndexes();
    console.log('✅ Test collection created with 60-second TTL\n');

    // Create test messages
    console.log('=== Creating Test Messages ===');
    const msg1 = await TestMessage.create({
      conversationId: 'test-1',
      senderId: 1,
      receiverId: 2,
      content: 'Test message 1 - will expire in 60 seconds',
    });
    console.log('Message 1 created:', msg1._id, 'at', msg1.createdAt);

    const msg2 = await TestMessage.create({
      conversationId: 'test-1',
      senderId: 2,
      receiverId: 1,
      content: 'Test message 2 - will expire in 60 seconds',
    });
    console.log('Message 2 created:', msg2._id, 'at', msg2.createdAt);

    // Verify messages exist
    console.log('\n=== Verifying Messages Exist ===');
    const countBefore = await TestMessage.countDocuments();
    console.log('Messages in collection:', countBefore);

    // Check indexes
    console.log('\n=== Test Collection Indexes ===');
    const indexes = await TestMessage.collection.getIndexes();
    console.log('Indexes:', JSON.stringify(indexes, null, 2));

    const ttlIndex = indexes['createdAt_1'];
    if (ttlIndex && ttlIndex.expireAfterSeconds === 60) {
      console.log('✅ TTL index configured: 60 seconds');
    } else {
      console.log('❌ TTL index not found or incorrect');
    }

    console.log('\n=== Test Instructions ===');
    console.log('1. Wait 60+ seconds');
    console.log('2. Run: node scripts/testTTL.js again');
    console.log('3. Check if messages are automatically deleted by MongoDB TTL');
    console.log('\nTo manually check after 60 seconds:');
    console.log('  const count = await TestMessage.countDocuments();');
    console.log('  console.log("Messages remaining:", count);');

    console.log('\n✅ Test setup complete');
    console.log('⚠️  Remember: Production uses 86400 seconds (24 hours)');
    console.log('⚠️  This test collection is separate from production messages');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error in TTL test:', error.message);
    process.exit(1);
  }
}

testTTLWithShortExpiration();
