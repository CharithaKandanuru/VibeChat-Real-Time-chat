const { pool } = require('../config/mysql');
const { orderedContactPair } = require('./profile');

function getExecutor(connection) {
  return connection || pool;
}

async function createContact(userIdA, userIdB, connection) {
  if (Number(userIdA) === Number(userIdB)) {
    throw new Error('Cannot create a contact with yourself');
  }

  const pair = orderedContactPair(userIdA, userIdB);
  const db = getExecutor(connection);

  await db.execute(
    `INSERT INTO contacts (user_id, contact_user_id)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE id = id`,
    [pair.userId, pair.contactUserId]
  );

  return pair;
}

async function findContact(userIdA, userIdB, connection) {
  const pair = orderedContactPair(userIdA, userIdB);
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT * FROM contacts
     WHERE user_id = ? AND contact_user_id = ?
     LIMIT 1`,
    [pair.userId, pair.contactUserId]
  );

  return rows[0] || null;
}

async function listContactsForUser(userId, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT u.id, u.username, u.display_name, u.profile_image
     FROM contacts c
     INNER JOIN users u
       ON u.id = IF(c.user_id = ?, c.contact_user_id, c.user_id)
     WHERE c.user_id = ? OR c.contact_user_id = ?
     ORDER BY u.username ASC`,
    [userId, userId, userId]
  );

  return rows;
}

async function lockContactPair(userIdA, userIdB, connection) {
  const pair = orderedContactPair(userIdA, userIdB);
  const db = getExecutor(connection);
  await db.execute(
    `SELECT id FROM contacts
     WHERE user_id = ? AND contact_user_id = ?
     FOR UPDATE`,
    [pair.userId, pair.contactUserId]
  );
}

async function deleteContact(userIdA, userIdB, connection) {
  const pair = orderedContactPair(userIdA, userIdB);
  const db = getExecutor(connection);
  const [result] = await db.execute(
    `DELETE FROM contacts
     WHERE user_id = ? AND contact_user_id = ?`,
    [pair.userId, pair.contactUserId]
  );

  return result.affectedRows;
}

module.exports = {
  createContact,
  findContact,
  listContactsForUser,
  lockContactPair,
  deleteContact,
};
