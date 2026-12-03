const { pool } = require('../config/mysql');

async function createUser({
  username,
  email,
  passwordHash,
  displayName,
  profileImage = null,
  phoneNumber = null,
}) {
  const normalizedPhone = phoneNumber ? normalizePhone(phoneNumber) : null;
  const [result] = await pool.execute(
    `INSERT INTO users (username, email, password_hash, display_name, profile_image, phone_number)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [username, email, passwordHash, displayName, profileImage, normalizedPhone]
  );

  return findUserById(result.insertId);
}

function normalizePhone(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^\d+]/g, '');
}

function phoneDigitsTail(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

async function updateUserPhoneNumber(userId, phoneNumber) {
  const normalized = phoneNumber ? normalizePhone(phoneNumber) : null;
  const [result] = await pool.execute(
    'UPDATE users SET phone_number = ? WHERE id = ?',
    [normalized || null, userId]
  );
  return result.affectedRows > 0;
}

async function findUsersByPhonesOrEmails(phones = [], emails = [], excludeUserId) {
  const normalizedPhones = [...new Set(phones.map(normalizePhone).filter(Boolean))];
  const tailPhones = [...new Set(phones.map(phoneDigitsTail).filter((p) => p.length >= 7))];
  const normalizedEmails = [...new Set(emails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))];

  if (normalizedPhones.length === 0 && tailPhones.length === 0 && normalizedEmails.length === 0) {
    return [];
  }

  const [rows] = await pool.execute(
    'SELECT id, username, email, display_name, profile_image, phone_number FROM users WHERE id <> ?',
    [excludeUserId]
  );

  const matched = [];
  for (const user of rows) {
    const userEmail = String(user.email || '').trim().toLowerCase();
    const userPhone = normalizePhone(user.phone_number);
    const userTail = phoneDigitsTail(user.phone_number);

    let matchedBy = null;
    let matchedValue = null;

    if (userEmail && normalizedEmails.includes(userEmail)) {
      matchedBy = 'email';
      matchedValue = user.email;
    } else if (userPhone && (normalizedPhones.includes(userPhone) || (userTail && tailPhones.includes(userTail)))) {
      matchedBy = 'phone';
      matchedValue = user.phone_number;
    }

    if (matchedBy) {
      matched.push({ ...user, matchedBy, matchedValue });
    }
  }

  return matched;
}

async function findUserByUsername(username) {
  const [rows] = await pool.execute(
    'SELECT * FROM users WHERE username = ? LIMIT 1',
    [username]
  );

  return rows[0] || null;
}

async function findUserByEmail(email) {
  const [rows] = await pool.execute(
    'SELECT * FROM users WHERE email = ? LIMIT 1',
    [email]
  );

  return rows[0] || null;
}

async function findUserById(id) {
  const [rows] = await pool.execute(
    'SELECT * FROM users WHERE id = ? LIMIT 1',
    [id]
  );

  return rows[0] || null;
}

async function updateLastSeen(userId) {
  const [result] = await pool.execute(
    'UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = ?',
    [userId]
  );
  return result.affectedRows > 0;
}

async function searchUsersByUsername(query, excludeUserId, limit = 20) {
  const escapedQuery = String(query).replace(/[%_\\]/g, '\\$&');
  const safeLimit = Number.isInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : 20;
  const [rows] = await pool.execute(
    `SELECT id, username, display_name, profile_image
     FROM users
     WHERE username LIKE ? ESCAPE '\\\\'
       AND id <> ?
     ORDER BY username ASC
     LIMIT ?`,
    [`%${escapedQuery}%`, excludeUserId, safeLimit]
  );

  return rows;
}

async function getAllUsers() {
  const [rows] = await pool.execute(
    'SELECT id, username, display_name, profile_image FROM users ORDER BY username ASC'
  );
  return rows;
}

module.exports = {
  createUser,
  findUserByUsername,
  findUserByEmail,
  findUserById,
  searchUsersByUsername,
  getAllUsers,
  updateLastSeen,
  updateUserPhoneNumber,
  findUsersByPhonesOrEmails,
};
