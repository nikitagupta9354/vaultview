import { Router } from 'express';
import bcrypt from 'bcryptjs';
import path from 'path';
import rateLimit from 'express-rate-limit';
import { FileDoc, Share, Log } from '../models.js';
import { requireViewer, signViewer, wrap } from '../auth.js';
import { UPLOADS, sendPreview } from '../content.js';

const r = Router();
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 40 });

const live = (s) => !s ? 'This link does not exist' : s.revoked ? 'This link was revoked by the owner'
  : s.expiresAt && s.expiresAt < new Date() ? 'This link has expired' : null;
const find = (token) => Share.findOne({ token: String(token) });
const log = (s, type, who, meta) => Log.create({ file: s.file, owner: s.owner, share: s._id, type, who, meta });

r.get('/:token/info', limiter, wrap(async (req, res) => {
  const s = await find(req.params.token);
  const bad = live(s) || (s.maxViews && s.views >= s.maxViews ? 'This link has reached its view limit' : null);
  if (bad) return res.status(403).json({ error: bad });
  const f = await FileDoc.findById(s.file);
  res.json({ fileName: f.name, mime: f.mime, needsPass: !!s.passHash, allowDownload: s.allowDownload, expiresAt: s.expiresAt });
}));

r.post('/:token/open', limiter, wrap(async (req, res) => {
  const s = await find(req.params.token);
  const bad = live(s); if (bad) return res.status(403).json({ error: bad });
  const name = String(req.body.name || '').trim().slice(0, 60);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 100);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter your name and a valid email' });
  const who = `${name} <${email}>`;
  if (s.passHash && !(await bcrypt.compare(String(req.body.passcode || ''), s.passHash))) {
    await log(s, 'denied', who, 'wrong passcode');
    return res.status(403).json({ error: 'Passcode is incorrect' });
  }
  // atomic view counting so the limit can't be raced
  const upd = await Share.findOneAndUpdate(
    { _id: s._id, $or: [{ maxViews: null }, { $expr: { $lt: ['$views', '$maxViews'] } }] },
    { $inc: { views: 1 } }, { new: true });
  if (!upd) return res.status(403).json({ error: 'This link has reached its view limit' });
  const f = await FileDoc.findById(s.file);
  await log(s, 'open', who, req.ip);
  res.json({ session: signViewer({ share: String(s._id), who, name, email }), fileName: f.name, mime: f.mime, allowDownload: s.allowDownload });
}));

async function session(req, res) {
  const s = await Share.findById(req.viewer.share);
  const bad = live(s); if (bad) { res.status(403).json({ error: bad }); return null; }
  const f = await FileDoc.findById(s.file);
  return { s, f };
}

r.get('/:token/content', requireViewer, wrap(async (req, res) => {
  const ctx = await session(req, res); if (!ctx) return;
  await sendPreview(res, ctx.f, `${req.viewer.who} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`);
}));

r.get('/:token/download', requireViewer, wrap(async (req, res) => {
  const ctx = await session(req, res); if (!ctx) return;
  if (!ctx.s.allowDownload) { await log(ctx.s, 'denied', req.viewer.who, 'download not allowed'); return res.status(403).json({ error: 'Download is disabled for this link' }); }
  await log(ctx.s, 'download', req.viewer.who, req.ip);
  res.set('Cache-Control', 'no-store').type(ctx.f.mime).sendFile(path.join(UPLOADS, ctx.f.stored));
}));

const EVENTS = ['focus-lost', 'tab-hidden', 'blocked-key', 'print-attempt'];
r.post('/:token/event', requireViewer, wrap(async (req, res) => {
  const t = String(req.body.type || '');
  if (EVENTS.includes(t)) { const s = await Share.findById(req.viewer.share); if (s) await log(s, t, req.viewer.who, ''); }
  res.json({ ok: true });
}));

export default r;
