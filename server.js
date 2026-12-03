'use strict';

require('dotenv').config();
const express = require('express');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGIN = 'https://ozentimeozen-web.github.io';
const ALLOWED_EMAIL = (process.env.ALLOWED_EMAIL || 'ozentimeozen@gmail.com').trim().toLowerCase();
const SECOND_PASSWORD = process.env.SECOND_PASSWORD;
const DATA_DIR = process.env.OZENTIME_DATA_DIR || path.join(__dirname, 'data');
const OTP_TTL = 5 * 60 * 1000;
const sessions = new Map();
const otps = new Map();

// GitHub Pages is the only browser origin allowed to call this API. Requests without
// Origin (for example Render health checks) remain usable; other browser origins fail.
app.use((req, res, next) => {
  const origin = req.get('Origin');
  res.vary('Origin');
  if (origin && origin !== ALLOWED_ORIGIN) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  if (origin === ALLOWED_ORIGIN) {
    res.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(origin === ALLOWED_ORIGIN ? 204 : 403);
  next();
});
app.use(express.json({ limit: '30kb' }));

function records() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return fs.readdirSync(DATA_DIR).filter(file => file.endsWith('.json')).map(file => {
    try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8')); }
    catch { return null; }
  }).filter(Boolean);
}
function saveRecord(record) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, record.id + '.json'), JSON.stringify(record, null, 2), { mode: 0o600 });
}
function auth(req, res, next) {
  const value = req.get('Authorization') || '';
  const sessionToken = value.replace(/^Bearer\s+/i, '');
  const session = sessions.get(sessionToken);
  if (!session || session.expires < Date.now()) {
    sessions.delete(sessionToken);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  next();
}
function transporter() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) throw new Error('SMTP settings missing in the backend environment.');
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

app.get('/health', (req, res) => res.status(200).json({ ok: true, service: 'ozentime-api' }));

app.post('/api/request-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (email !== ALLOWED_EMAIL) return res.status(403).json({ error: 'Email not approved.' });
    const code = String(crypto.randomInt(100000, 1000000));
    otps.set(email, { hash: crypto.createHash('sha256').update(code).digest('hex'), expires: Date.now() + OTP_TTL, tries: 0 });
    await transporter().sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: email,
      subject: 'Ozentime Command Center verification code',
      text: `Your Ozentime verification code is ${code}. It expires in 5 minutes. If you did not request this, ignore this email.`
    });
    return res.json({ ok: true, message: 'Verification code sent.' });
  } catch (error) {
    console.error('OTP email send failed:', error.message);
    return res.status(500).json({ error: 'Unable to send verification email. Check backend SMTP environment settings.' });
  }
});

app.post('/api/verify-otp', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '');
  const otp = otps.get(email);
  if (email !== ALLOWED_EMAIL || !otp || otp.expires < Date.now() || otp.tries >= 5) {
    return res.status(400).json({ error: 'Code expired or unavailable.' });
  }
  otp.tries++;
  const supplied = crypto.createHash('sha256').update(code).digest();
  const expected = Buffer.from(otp.hash, 'hex');
  if (!crypto.timingSafeEqual(supplied, expected)) return res.status(400).json({ error: 'Incorrect verification code.' });
  otps.delete(email);
  const proof = crypto.randomBytes(24).toString('hex');
  otps.set('proof:' + proof, { email, expires: Date.now() + OTP_TTL });
  return res.json({ ok: true, proof });
});

app.post('/api/verify-password', (req, res) => {
  const proof = String(req.body?.proof || '');
  const password = String(req.body?.password || '');
  const pending = otps.get('proof:' + proof);
  if (!pending || pending.expires < Date.now()) return res.status(400).json({ error: 'Verification session expired.' });
  otps.delete('proof:' + proof);
  if (!SECOND_PASSWORD || password !== SECOND_PASSWORD) return res.status(401).json({ error: 'Incorrect second password.' });
  const sessionToken = crypto.randomBytes(32).toString('hex');
  sessions.set(sessionToken, { email: pending.email, expires: Date.now() + 8 * 60 * 60 * 1000 });
  return res.json({ ok: true, token: sessionToken });
});

app.get('/api/feedback', auth, (req, res) => {
  res.json(records().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

app.patch('/api/feedback/:id', auth, (req, res) => {
  const id = String(req.params.id);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return res.status(400).json({ error: 'Invalid feedback ID.' });
  const filename = path.join(DATA_DIR, id + '.json');
  if (!fs.existsSync(filename)) return res.status(404).json({ error: 'Feedback not found.' });
  let record;
  try { record = JSON.parse(fs.readFileSync(filename, 'utf8')); }
  catch { return res.status(500).json({ error: 'Feedback record is invalid.' }); }
  if (typeof req.body?.reply === 'string') record.reply = req.body.reply.slice(0, 5000);
  if (['received', 'reviewing', 'replied', 'published'].includes(req.body?.status)) record.status = req.body.status;
  if (typeof req.body?.publicDisplay === 'boolean') record.publicDisplay = req.body.publicDisplay;
  record.updatedAt = new Date().toISOString();
  saveRecord(record);
  return res.json({ ok: true, record });
});

// Keep API errors JSON (including unknown paths/methods) instead of returning an HTML page.
app.use((req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status === 400 ? 400 : 500;
  console.error('Request failed:', error.message);
  return res.status(status).json({ error: status === 400 ? 'Invalid JSON request body.' : 'Internal server error.' });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Ozentime API listening on port ${PORT}`));
