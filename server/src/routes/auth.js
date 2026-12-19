import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User } from '../models.js';
import { requireAuth, signUser, wrap } from '../auth.js';

const r = Router();
r.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 60 }));
const pub = (u) => ({ id: u._id, name: u.name, email: u.email });

r.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60);
  const email = String(req.body.email || '').trim().toLowerCase();
  const pw = String(req.body.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || pw.length < 8)
    return res.status(400).json({ error: 'Enter your name, a valid email and a password of 8+ characters' });
  if (await User.findOne({ email })) return res.status(409).json({ error: 'That email is already registered' });
  const u = await User.create({ name, email, hash: await bcrypt.hash(pw, 12) });
  res.json({ token: signUser(u), user: pub(u) });
}));

r.post('/login', wrap(async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() });
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.hash)))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  res.json({ token: signUser(u), user: pub(u) });
}));

r.get('/me', requireAuth, wrap(async (req, res) => {
  const u = await User.findById(req.uid); if (!u) return res.status(401).json({ error: 'Unknown user' });
  res.json({ user: pub(u) });
}));

export default r;
