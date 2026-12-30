const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepo = require('../repositories/userRepo');

const JWT_SECRET = process.env.JWT_SECRET || 'shopmini-super-secret-jwt-key-2026';

async function seedDefaultUsers() {
  const defaults = [
    { user_id: 'USR-ADMIN', email: 'admin@shopmini.local', pass: 'admin123', role: 'ADMIN' },
    { user_id: 'USR-001', email: 'student01@fit.hcmus.edu.vn', pass: '123456', role: 'CUSTOMER' },
  ];
  for (const u of defaults) {
    const existing = await userRepo.findByEmail(u.email);
    if (!existing) {
      const hash = await bcrypt.hash(u.pass, 8);
      await userRepo.createUser({ user_id: u.user_id, email: u.email, password_hash: hash, role: u.role });
    }
  }
}

async function register({ email, password }) {
  if (!email || !email.includes('@') || !password || password.length < 4) {
    throw Object.assign(new Error('Invalid email or password (min 4 chars)'), { status: 400 });
  }
  const existing = await userRepo.findByEmail(email);
  if (existing) {
    throw Object.assign(new Error('Email already registered'), { status: 409 });
  }
  // Security: Public registration always assigns CUSTOMER (prevents privilege escalation)
  const safeRole = 'CUSTOMER';
  const user_id = `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const password_hash = await bcrypt.hash(password, 8);
  return userRepo.createUser({ user_id, email, password_hash, role: safeRole });
}

async function login({ email, password }) {
  const user = await userRepo.findByEmail(email);
  if (!user) throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  const ok = await bcrypt.compare(password || '', user.password_hash);
  if (!ok) throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  const token = jwt.sign({ sub: user.user_id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '2h' });
  return { token, user: { user_id: user.user_id, email: user.email, role: user.role } };
}

module.exports = { seedDefaultUsers, register, login };
