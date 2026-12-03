const { findPrivacySettingsByUserId } = require('../models/PrivacySettings');
const { findContact } = require('../models/Contact');

/**
 * Check if viewer can see target's online status
 */
async function canSeeOnlineStatus(targetUserId, viewerUserId, connection) {
  if (targetUserId === viewerUserId) {
    return true; // Users can always see their own status
  }

  const settings = await findPrivacySettingsByUserId(targetUserId, connection);
  if (!settings) {
    return true; // Default to visible if no settings
  }

  const { online_status_visibility } = settings;

  if (online_status_visibility === 'everyone') {
    return true;
  }

  if (online_status_visibility === 'contacts') {
    const contact = await findContact(targetUserId, viewerUserId, connection);
    return !!contact;
  }

  // nobody
  return false;
}

/**
 * Check if viewer can see target's last seen
 */
async function canSeeLastSeen(targetUserId, viewerUserId, connection) {
  if (targetUserId === viewerUserId) {
    return true;
  }

  const settings = await findPrivacySettingsByUserId(targetUserId, connection);
  if (!settings) {
    return true;
  }

  const { last_seen_visibility } = settings;

  if (last_seen_visibility === 'everyone') {
    return true;
  }

  if (last_seen_visibility === 'contacts') {
    const contact = await findContact(targetUserId, viewerUserId, connection);
    return !!contact;
  }

  return false;
}

/**
 * Check if viewer can see target's profile
 */
async function canSeeProfile(targetUserId, viewerUserId, connection) {
  if (targetUserId === viewerUserId) {
    return true;
  }

  const settings = await findPrivacySettingsByUserId(targetUserId, connection);
  if (!settings) {
    return true;
  }

  const { profile_visibility } = settings;

  if (profile_visibility === 'everyone') {
    return true;
  }

  if (profile_visibility === 'contacts') {
    const contact = await findContact(targetUserId, viewerUserId, connection);
    return !!contact;
  }

  return false;
}

/**
 * Check if sender can send contact request to receiver
 */
async function canSendContactRequest(senderId, receiverId, connection) {
  if (senderId === receiverId) {
    return false;
  }

  const settings = await findPrivacySettingsByUserId(receiverId, connection);
  if (!settings) {
    return true;
  }

  const { contact_request_visibility } = settings;

  if (contact_request_visibility === 'everyone') {
    return true;
  }

  if (contact_request_visibility === 'contacts') {
    const contact = await findContact(senderId, receiverId, connection);
    return !!contact;
  }

  return false;
}

/**
 * Check if viewer can see target's typing indicators
 */
async function canSeeTyping(targetUserId, viewerUserId, connection) {
  if (targetUserId === viewerUserId) {
    return true;
  }

  const settings = await findPrivacySettingsByUserId(targetUserId, connection);
  if (!settings) {
    return true;
  }

  const { typing_visibility } = settings;

  if (typing_visibility === 'everyone') {
    return true;
  }

  if (typing_visibility === 'contacts') {
    const contact = await findContact(targetUserId, viewerUserId, connection);
    return !!contact;
  }

  return false;
}

/**
 * Check if target has read receipts enabled
 */
async function hasReadReceiptsEnabled(targetUserId, connection) {
  const settings = await findPrivacySettingsByUserId(targetUserId, connection);
  if (!settings) {
    return true; // Default to enabled
  }

  return Boolean(settings.read_receipts_enabled);
}

module.exports = {
  canSeeOnlineStatus,
  canSeeLastSeen,
  canSeeProfile,
  canSendContactRequest,
  canSeeTyping,
  hasReadReceiptsEnabled,
};
