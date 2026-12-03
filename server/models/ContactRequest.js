const { pool } = require('../config/mysql');

function getExecutor(connection) {
  return connection || pool;
}

function assertNotSelf(senderId, receiverId) {
  if (Number(senderId) === Number(receiverId)) {
    throw new Error('Cannot create a contact request to yourself');
  }
}

async function createRequest(senderId, receiverId, connection) {
  assertNotSelf(senderId, receiverId);
  const db = getExecutor(connection);
  const [result] = await db.execute(
    `INSERT INTO contact_requests (sender_id, receiver_id, status)
     VALUES (?, ?, 'pending')`,
    [senderId, receiverId]
  );

  return findRequestById(result.insertId, connection);
}

async function upsertPendingRequest(senderId, receiverId, connection) {
  assertNotSelf(senderId, receiverId);
  const db = getExecutor(connection);
  await db.execute(
    `INSERT INTO contact_requests (sender_id, receiver_id, status)
     VALUES (?, ?, 'pending')
     ON DUPLICATE KEY UPDATE
       status = 'pending',
       updated_at = CURRENT_TIMESTAMP`,
    [senderId, receiverId]
  );

  return findRequestByPair(senderId, receiverId, connection);
}

async function findRequestById(id, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    'SELECT * FROM contact_requests WHERE id = ? LIMIT 1',
    [id]
  );

  return rows[0] || null;
}

async function findRequestByPair(senderId, receiverId, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT * FROM contact_requests
     WHERE sender_id = ? AND receiver_id = ?
     LIMIT 1`,
    [senderId, receiverId]
  );

  return rows[0] || null;
}

async function lockRequestsBetween(userIdA, userIdB, connection) {
  const db = getExecutor(connection);
  await db.execute(
    `SELECT id FROM contact_requests
     WHERE (sender_id = ? AND receiver_id = ?)
        OR (sender_id = ? AND receiver_id = ?)
     FOR UPDATE`,
    [userIdA, userIdB, userIdB, userIdA]
  );
}

async function findPendingBetween(userIdA, userIdB, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT * FROM contact_requests
     WHERE status = 'pending'
       AND (
         (sender_id = ? AND receiver_id = ?)
         OR (sender_id = ? AND receiver_id = ?)
       )`,
    [userIdA, userIdB, userIdB, userIdA]
  );

  return rows;
}

async function listPendingIncoming(receiverId, connection) {
  const db = getExecutor(connection);
  const [rows] = await db.execute(
    `SELECT
       r.id,
       r.created_at,
       u.id AS sender_user_id,
       u.username,
       u.display_name,
       u.profile_image
     FROM contact_requests r
     INNER JOIN users u ON u.id = r.sender_id
     WHERE r.receiver_id = ? AND r.status = 'pending'
     ORDER BY r.created_at DESC`,
    [receiverId]
  );

  return rows;
}

async function updateRequestStatus(id, status, connection) {
  const db = getExecutor(connection);
  const [result] = await db.execute(
    `UPDATE contact_requests
     SET status = ?
     WHERE id = ?`,
    [status, id]
  );

  return result.affectedRows;
}

async function rejectPendingBetween(userIdA, userIdB, connection) {
  const db = getExecutor(connection);
  const [result] = await db.execute(
    `UPDATE contact_requests
     SET status = 'rejected'
     WHERE status = 'pending'
       AND (
         (sender_id = ? AND receiver_id = ?)
         OR (sender_id = ? AND receiver_id = ?)
       )`,
    [userIdA, userIdB, userIdB, userIdA]
  );

  return result.affectedRows;
}

module.exports = {
  createRequest,
  upsertPendingRequest,
  findRequestById,
  findRequestByPair,
  lockRequestsBetween,
  findPendingBetween,
  listPendingIncoming,
  updateRequestStatus,
  rejectPendingBetween,
};
