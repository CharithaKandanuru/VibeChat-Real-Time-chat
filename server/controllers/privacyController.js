const { findPrivacySettingsByUserId, updatePrivacySettings, ensurePrivacySettings } = require('../models/PrivacySettings');

function getAuthenticatedUserId(req) {
  return Number(req.user.id);
}

async function getPrivacySettings(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);

    const settings = await ensurePrivacySettings(userId);

    return res.status(200).json({
      online_status_visibility: settings.online_status_visibility,
      last_seen_visibility: settings.last_seen_visibility,
      profile_visibility: settings.profile_visibility,
      contact_request_visibility: settings.contact_request_visibility,
      typing_visibility: settings.typing_visibility,
      read_receipts_enabled: settings.read_receipts_enabled,
    });
  } catch (error) {
    console.error('Get privacy settings failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

async function updatePrivacySettingsHandler(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);

    const {
      online_status_visibility,
      last_seen_visibility,
      profile_visibility,
      contact_request_visibility,
      typing_visibility,
      read_receipts_enabled,
    } = req.body;

    // Validate enum values
    const validOnlineStatus = ['everyone', 'contacts', 'nobody'];
    const validLastSeen = ['everyone', 'contacts', 'nobody'];
    const validProfile = ['everyone', 'contacts', 'nobody'];
    const validContactRequest = ['everyone', 'contacts'];
    const validTyping = ['everyone', 'contacts', 'nobody'];

    if (online_status_visibility && !validOnlineStatus.includes(online_status_visibility)) {
      return res.status(400).json({ message: 'Invalid online_status_visibility value' });
    }

    if (last_seen_visibility && !validLastSeen.includes(last_seen_visibility)) {
      return res.status(400).json({ message: 'Invalid last_seen_visibility value' });
    }

    if (profile_visibility && !validProfile.includes(profile_visibility)) {
      return res.status(400).json({ message: 'Invalid profile_visibility value' });
    }

    if (contact_request_visibility && !validContactRequest.includes(contact_request_visibility)) {
      return res.status(400).json({ message: 'Invalid contact_request_visibility value' });
    }

    if (typing_visibility && !validTyping.includes(typing_visibility)) {
      return res.status(400).json({ message: 'Invalid typing_visibility value' });
    }

    if (read_receipts_enabled !== undefined && typeof read_receipts_enabled !== 'boolean') {
      return res.status(400).json({ message: 'Invalid read_receipts_enabled value' });
    }

    // Build update object with only provided fields
    const updates = {};
    if (online_status_visibility !== undefined) updates.online_status_visibility = online_status_visibility;
    if (last_seen_visibility !== undefined) updates.last_seen_visibility = last_seen_visibility;
    if (profile_visibility !== undefined) updates.profile_visibility = profile_visibility;
    if (contact_request_visibility !== undefined) updates.contact_request_visibility = contact_request_visibility;
    if (typing_visibility !== undefined) updates.typing_visibility = typing_visibility;
    if (read_receipts_enabled !== undefined) updates.read_receipts_enabled = read_receipts_enabled;

    await updatePrivacySettings(userId, updates);

    // Return updated settings
    const updatedSettings = await findPrivacySettingsByUserId(userId);

    return res.status(200).json({
      online_status_visibility: updatedSettings.online_status_visibility,
      last_seen_visibility: updatedSettings.last_seen_visibility,
      profile_visibility: updatedSettings.profile_visibility,
      contact_request_visibility: updatedSettings.contact_request_visibility,
      typing_visibility: updatedSettings.typing_visibility,
      read_receipts_enabled: updatedSettings.read_receipts_enabled,
    });
  } catch (error) {
    console.error('Update privacy settings failed:', error.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

module.exports = {
  getPrivacySettings,
  updatePrivacySettingsHandler,
};
