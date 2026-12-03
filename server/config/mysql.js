const fs = require('fs');
const mysql = require('mysql2/promise');

if (!process.env.MYSQL_SSL_CA) {
  throw new Error('MYSQL_SSL_CA is not configured');
}

const ca = fs.readFileSync(process.env.MYSQL_SSL_CA);

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT) || 4000,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  ssl: {
    ca,
    rejectUnauthorized: true
  }
});

async function testMySQLConnection() {
  const required = [
    'MYSQL_HOST',
    'MYSQL_USER',
    'MYSQL_PASSWORD',
    'MYSQL_DATABASE',
    'MYSQL_SSL_CA'
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }

  const connection = await pool.getConnection();

  try {
    await connection.ping();
    console.log('TiDB Cloud connected successfully');

    // Ensure optional phone_number column exists for mobile contact discovery
    const [cols] = await connection.query("SHOW COLUMNS FROM users LIKE 'phone_number'");
    if (cols.length === 0) {
      await connection.query('ALTER TABLE users ADD COLUMN phone_number VARCHAR(30) NULL');
      console.log('Added phone_number column to users table');
    }
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  testMySQLConnection,
};
