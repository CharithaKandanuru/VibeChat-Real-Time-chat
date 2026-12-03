require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { pool, testMySQLConnection } = require('../config/mysql');

async function runSqlFile(filePath) {
  const sql = fs.readFileSync(filePath, 'utf8');
  const statements = sql
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

  for (const statement of statements) {
    await pool.query(statement);
  }

  console.log(`Applied ${path.basename(filePath)}`);
}

async function initDatabase() {
  await testMySQLConnection();

  const sqlDir = path.join(__dirname, '../sql');
  const files = fs
    .readdirSync(sqlDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    try {
      await runSqlFile(path.join(sqlDir, file));
    } catch (error) {
      if (error.code === 'ER_DUP_KEYNAME' || error.code === 'ER_DUP_DUP' || error.errno === 1061) {
        console.log(`Skipped ${file}: index already exists`);
        continue;
      }
      throw error;
    }
  }

  const tables = ['users', 'contacts', 'contact_requests', 'blocked_users'];
  for (const table of tables) {
    const [columns] = await pool.query(`DESCRIBE ${table}`);
    console.log(`${table} structure:`);
    console.table(columns);
  }
}

initDatabase()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error) => {
    console.error('Database initialization failed:', error.message);
    await pool.end().catch(() => {});
    process.exit(1);
  });
