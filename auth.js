const crypto = require('crypto');
const { promisify } = require('util');
const express = require('express');
const { pool } = require('./db');

const scrypt = promisify(crypto.scrypt);
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) console.warn('JWT_SECRET not set: logins reset on every restart');

const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const hmac = data => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

function sign(userId, ttlSeconds = 7 * 24 * 3600) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.` +
    b64({ sub: userId, exp: Math.floor(Date.now() / 1000) + ttlSeconds });
  return `${body}.${hmac(body)}`;
}

// Returns the user id, or null if the token is bad or expired
function verify(token) {
  const [head, payload, sig] = String(token).split('.');
  if (!sig) return null;
  const want = Buffer.from(hmac(`${head}.${payload}`));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url'));
  return exp > Date.now() / 1000 ? sub : null;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), await scrypt(password, salt, 64));
}

const publicUser = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });
const text = v => (typeof v === 'string' ? v.trim() : '');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(e => {
  console.error(e.message);
  res.status(500).json({ error: 'Something went wrong' });
});

const router = express.Router();

router.post('/signup', wrap(async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const name = text(req.body?.name);
  const password = req.body?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return res.status(400).json({ error: 'Enter a valid email' });
  if (!name || name.length > 50) return res.status(400).json({ error: 'Enter a name (max 50)' });
  if (typeof password !== 'string' || password.length < 6 || password.length > 100)
    return res.status(400).json({ error: 'Password needs 6 to 100 characters' });

  // Role is never taken from the request: every signup is a fan
  const { rows } = await pool.query(
    `INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO NOTHING RETURNING *`,
    [email, name, await hashPassword(password)]);
  if (!rows[0]) return res.status(409).json({ error: 'Email already registered' });
  res.status(201).json({ token: sign(rows[0].id), user: publicUser(rows[0]) });
}));

router.post('/login', wrap(async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const password = req.body?.password;
  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
  if (!rows[0] || typeof password !== 'string' ||
      !(await checkPassword(password, rows[0].password_hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(rows[0].id), user: publicUser(rows[0]) });
}));

// Middleware: the role is read from the database on every request
const requireRole = (...roles) => wrap(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  let id = null;
  try { id = verify(token); } catch { /* malformed token */ }
  const user = id && (await pool.query('SELECT * FROM users WHERE id=$1', [id])).rows[0];
  if (!user) return res.status(401).json({ error: 'Log in first' });
  if (!roles.includes(user.role)) return res.status(403).json({ error: 'Not allowed' });
  req.user = publicUser(user);
  next();
});

async function seedAdmin() {
  // Public demo fan for reviewers (fan role only, safe to publish)
  await pool.query(
    `INSERT INTO users (email, name, password_hash) VALUES ($1,'Demo Fan',$2)
     ON CONFLICT (email) DO NOTHING`,
    ['fan@demo.krikbuzz.app', await hashPassword('demo-fan-123')]);
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await pool.query(
    `INSERT INTO users (email, name, password_hash, role) VALUES ($1,'Admin',$2,'admin')
     ON CONFLICT (email) DO UPDATE SET password_hash=$2, role='admin'`,
    [ADMIN_EMAIL.trim().toLowerCase(), await hashPassword(ADMIN_PASSWORD)]);
}

module.exports = { router, requireRole, seedAdmin, sign, verify, hashPassword, checkPassword };
