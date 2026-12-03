const { pool } = require('../config/mysql');

function getExecutor(connection) {
  return connection || pool;
}

async function createBlock(blockerId, blockedUserId, connection) {
  if (Number(blockerId) === Number(blockedUserId)) {
    throw new Error('Cannot block yourself');
  }

  const db = getExecutor(connection);
  await db.execute(
    `INSERT INTO blocked_users (blocker_id, blocked_user_id)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE id = id`,
    [blockerId, blockedUserId]
  );

  return findBlock(blockerId, blockedUserId, connection);
}

async function findBlock(blockerId, blockedUserId, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT * FROM blocked_users
     WHERE blocker_id = ? AND blocked_user_id = ?
     LIMIT 1`,
    [blockerId, blockedUserId]
  );

  return rows[0] || null;
}

async function lockBlocksBetween(userIdA, userIdB, connection) {
  const db = getExecutor(connection);
  await db.execute(
    `SELECT id FROM blocked_users
     WHERE (blocker_id = ? AND blocked_user_id = ?)
        OR (blocker_id = ? AND blocked_user_id = ?)
     FOR UPDATE`,
    [userIdA, userIdB, userIdB, userIdA]
  );
}

async function isEitherBlocked(userIdA, userIdB, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT id FROM blocked_users
     WHERE (blocker_id = ? AND blocked_user_id = ?)
        OR (blocker_id = ? AND blocked_user_id = ?)
     LIMIT 1`,
    [userIdA, userIdB, userIdB, userIdA]
  );

  return rows.length > 0;
}

async function deleteBlock(blockerId, blockedUserId, connection) {
  const db = getExecutor(connection);
  const [result] = await db.execute(
    `DELETE FROM blocked_users
     WHERE blocker_id = ? AND blocked_user_id = ?`,
    [blockerId, blockedUserId]
  );

  return result.affectedRows;
}

async function listBlockedUsers(blockerId, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT u.id, u.username, u.display_name, u.profile_image
     FROM blocked_users b
     INNER JOIN users u ON u.id = b.blocked_user_id
     WHERE b.blocker_id = ?
     ORDER BY u.username ASC`,
    [blockerId]
  );

  return rows;
}

module.exports = {
  createBlock,
  findBlock,
  lockBlocksBetween,
  isEitherBlocked,
  deleteBlock,
  listBlockedUsers,
};
