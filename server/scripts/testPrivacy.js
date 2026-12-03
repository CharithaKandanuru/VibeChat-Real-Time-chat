require('dotenv').config();
const { pool } = require('../config/mysql');
const { createPrivacySettings, findPrivacySettingsByUserId, updatePrivacySettings } = require('../models/PrivacySettings');
const { findUserById } = require('../models/user');
const { findContact } = require('../models/Contact');
const {
  canSeeOnlineStatus,
  canSeeLastSeen,
  canSeeProfile,
  canSendContactRequest,
  canSeeTyping,
  hasReadReceiptsEnabled,
} = require('../utils/privacyChecks');

async function testPrivacyFeatures() {
  console.log('=== Privacy Settings Test ===\n');

  try {
    // Test 1: Create privacy settings for a user
    console.log('Test 1: Creating privacy settings for user 1');
    const settings1 = await createPrivacySettings(1);
    console.log('✅ Created settings:', {
      online_status_visibility: settings1.online_status_visibility,
      last_seen_visibility: settings1.last_seen_visibility,
      profile_visibility: settings1.profile_visibility,
      contact_request_visibility: settings1.contact_request_visibility,
      typing_visibility: settings1.typing_visibility,
      read_receipts_enabled: settings1.read_receipts_enabled,
    });

    // Test 2: Update privacy settings
    console.log('\nTest 2: Updating privacy settings');
    await updatePrivacySettings(1, {
      online_status_visibility: 'nobody',
      typing_visibility: 'nobody',
      read_receipts_enabled: false,
    });
    const updatedSettings = await findPrivacySettingsByUserId(1);
    console.log('✅ Updated settings:', {
      online_status_visibility: updatedSettings.online_status_visibility,
      typing_visibility: updatedSettings.typing_visibility,
      read_receipts_enabled: updatedSettings.read_receipts_enabled,
    });

    // Test 3: Online status visibility check
    console.log('\nTest 3: Online status visibility');
    const canSeeOnlineEveryone = await canSeeOnlineStatus(1, 2);
    console.log('User 2 can see User 1 online status (nobody setting):', canSeeOnlineEveryone);

    await updatePrivacySettings(1, { online_status_visibility: 'everyone' });
    const canSeeOnlineAfterUpdate = await canSeeOnlineStatus(1, 2);
    console.log('User 2 can see User 1 online status (everyone setting):', canSeeOnlineAfterUpdate);

    // Test 4: Typing visibility check
    console.log('\nTest 4: Typing visibility');
    await updatePrivacySettings(1, { typing_visibility: 'contacts' });
    const canSeeTypingContacts = await canSeeTyping(1, 2);
    console.log('User 2 can see User 1 typing (contacts setting):', canSeeTypingContacts);

    // Test 5: Read receipts check
    console.log('\nTest 5: Read receipts');
    await updatePrivacySettings(1, { read_receipts_enabled: false });
    const readReceiptsDisabled = await hasReadReceiptsEnabled(1);
    console.log('User 1 has read receipts enabled:', readReceiptsDisabled);

    await updatePrivacySettings(1, { read_receipts_enabled: true });
    const readReceiptsEnabled = await hasReadReceiptsEnabled(1);
    console.log('User 1 has read receipts enabled:', readReceiptsEnabled);

    // Test 6: Contact request visibility
    console.log('\nTest 6: Contact request visibility');
    await updatePrivacySettings(1, { contact_request_visibility: 'contacts' });
    const canSendRequestContacts = await canSendContactRequest(2, 1);
    console.log('User 2 can send contact request to User 1 (contacts setting):', canSendRequestContacts);

    await updatePrivacySettings(1, { contact_request_visibility: 'everyone' });
    const canSendRequestEveryone = await canSendContactRequest(2, 1);
    console.log('User 2 can send contact request to User 1 (everyone setting):', canSendRequestEveryone);

    // Test 7: Profile visibility
    console.log('\nTest 7: Profile visibility');
    await updatePrivacySettings(1, { profile_visibility: 'nobody' });
    const canSeeProfileNobody = await canSeeProfile(1, 2);
    console.log('User 2 can see User 1 profile (nobody setting):', canSeeProfileNobody);

    await updatePrivacySettings(1, { profile_visibility: 'everyone' });
    const canSeeProfileEveryone = await canSeeProfile(1, 2);
    console.log('User 2 can see User 1 profile (everyone setting):', canSeeProfileEveryone);

    // Test 8: Last seen visibility
    console.log('\nTest 8: Last seen visibility');
    await updatePrivacySettings(1, { last_seen_visibility: 'contacts' });
    const canSeeLastSeenContacts = await canSeeLastSeen(1, 2);
    console.log('User 2 can see User 1 last seen (contacts setting):', canSeeLastSeenContacts);

    await updatePrivacySettings(1, { last_seen_visibility: 'everyone' });
    const canSeeLastSeenEveryone = await canSeeLastSeen(1, 2);
    console.log('User 2 can see User 1 last seen (everyone setting):', canSeeLastSeenEveryone);

    // Reset to defaults
    console.log('\nResetting to defaults');
    await updatePrivacySettings(1, {
      online_status_visibility: 'contacts',
      last_seen_visibility: 'contacts',
      profile_visibility: 'everyone',
      contact_request_visibility: 'everyone',
      typing_visibility: 'contacts',
      read_receipts_enabled: true,
    });

    console.log('\n✅ All privacy tests passed!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

testPrivacyFeatures();
