const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://auth_user:auth_pass@postgres:5432/auth_db',
});

async function findByEmail(email) {
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return rows[0] || null;
}

async function createUser({ user_id, email, password_hash, role }) {
  const { rows } = await pool.query(
    'INSERT INTO users (user_id, email, password_hash, role) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING RETURNING user_id, email, role, created_at',
    [user_id, email, password_hash, role]
  );
  return rows[0] || null;
}

module.exports = { findByEmail, createUser };
