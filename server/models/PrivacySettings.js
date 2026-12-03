const { pool } = require('../config/mysql');

async function createPrivacySettings(userId, connection) {
  const db = connection || pool;
  const [result] = await db.execute(
    `INSERT INTO privacy_settings (user_id)
     VALUES (?)
     ON DUPLICATE KEY UPDATE id = id`,
    [userId]
  );
  return findPrivacySettingsByUserId(userId, connection);
}

async function findPrivacySettingsByUserId(userId, connection) {
  const db = connection || pool;
  const [rows] = await db.execute(
    `SELECT * FROM privacy_settings WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function updatePrivacySettings(userId, settings, connection) {
  const db = connection || pool;
  const {
    online_status_visibility,
    last_seen_visibility,
    profile_visibility,
    contact_request_visibility,
    typing_visibility,
    read_receipts_enabled,
  } = settings;

  const [result] = await db.execute(
    `UPDATE privacy_settings
     SET online_status_visibility = ?,
         last_seen_visibility = ?,
         profile_visibility = ?,
         contact_request_visibility = ?,
         typing_visibility = ?,
         read_receipts_enabled = ?
     WHERE user_id = ?`,
    [
      online_status_visibility,
      last_seen_visibility,
      profile_visibility,
      contact_request_visibility,
      typing_visibility,
      read_receipts_enabled,
      userId,
    ]
  );

  return result.affectedRows > 0;
}

async function ensurePrivacySettings(userId, connection) {
  const existing = await findPrivacySettingsByUserId(userId, connection);
  if (existing) {
    return existing;
  }
  return createPrivacySettings(userId, connection);
}

module.exports = {
  createPrivacySettings,
  findPrivacySettingsByUserId,
  updatePrivacySettings,
  ensurePrivacySettings,
};
