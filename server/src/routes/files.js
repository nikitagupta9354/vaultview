import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { FileDoc, Share, Log } from '../models.js';
import { requireAuth, wrap } from '../auth.js';
import { UPLOADS, sendPreview } from '../content.js';

const r = Router();
r.use(requireAuth);

const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const up = multer({
  storage: multer.diskStorage({ destination: UPLOADS, filename: (_, __, cb) => cb(null, crypto.randomUUID()) }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_, f, cb) => cb(null, ALLOWED.includes(f.mimetype)),
});

// Trust the bytes, not the declared mime type.
function sniff(p) {
  const b = Buffer.alloc(12); const fd = fs.openSync(p, 'r'); fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
  if (b.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
  if (b[0] === 0x89 && b.subarray(1, 4).toString() === 'PNG') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
const owned = (req) => FileDoc.findOne({ _id: req.params.id, owner: req.uid });
const status = (s) => s.revoked ? 'revoked' : s.expiresAt && s.expiresAt < new Date() ? 'expired'
  : s.maxViews && s.views >= s.maxViews ? 'exhausted' : 'active';

r.get('/', wrap(async (req, res) => {
  const files = await FileDoc.find({ owner: req.uid }).sort('-createdAt').lean();
  const counts = await Share.aggregate([
    { $match: { owner: new mongoose.Types.ObjectId(req.uid), revoked: false } },
    { $group: { _id: '$file', n: { $sum: 1 }, views: { $sum: '$views' } } },
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c]));
  res.json(files.map((f) => ({ ...f, stored: undefined, shares: map[f._id]?.n || 0, views: map[f._id]?.views || 0 })));
}));

r.post('/', up.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a PDF, PNG, JPG or WebP up to 15 MB' });
  const real = sniff(req.file.path);
  if (!real) { fs.unlinkSync(req.file.path); return res.status(400).json({ error: 'File content does not match an allowed type' }); }
  const f = await FileDoc.create({ owner: req.uid, name: path.basename(req.file.originalname).slice(0, 120), mime: real, size: req.file.size, stored: req.file.filename });
  res.json({ ...f.toObject(), stored: undefined, shares: 0, views: 0 });
}));

r.delete('/shares/:sid', wrap(async (req, res) => {
  await Share.updateOne({ _id: req.params.sid, owner: req.uid }, { revoked: true });
  res.json({ ok: true });
}));

r.delete('/:id', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  fs.rmSync(path.join(UPLOADS, f.stored), { force: true });
  await Promise.all([f.deleteOne(), Share.deleteMany({ file: f._id }), Log.deleteMany({ file: f._id })]);
  res.json({ ok: true });
}));

r.get('/:id/preview', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  await sendPreview(res, f, req.query.mark || 'Owner preview');
}));

r.get('/:id/download', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store').type(f.mime).sendFile(path.join(UPLOADS, f.stored));
}));

r.get('/:id/logs', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  res.json(await Log.find({ file: f._id }).sort('-createdAt').limit(100).lean());
}));

r.get('/:id/shares', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  const list = await Share.find({ file: f._id }).sort('-createdAt').lean();
  res.json(list.map((s) => ({ ...s, passHash: undefined, hasPass: !!s.passHash, status: status(s) })));
}));

r.post('/:id/shares', wrap(async (req, res) => {
  const f = await owned(req); if (!f) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const hours = Math.min(Math.max(Number(b.hours) || 24, 1), 24 * 90);
  const maxViews = b.maxViews ? Math.min(Math.max(parseInt(b.maxViews, 10) || 1, 1), 1000) : null;
  const pass = String(b.passcode || '');
  const s = await Share.create({
    file: f._id, owner: req.uid, token: crypto.randomBytes(18).toString('base64url'),
    label: String(b.label || '').slice(0, 60), expiresAt: new Date(Date.now() + hours * 3600e3),
    maxViews, allowDownload: !!b.allowDownload, passHash: pass ? await bcrypt.hash(pass, 10) : undefined,
  });
  res.json({ ...s.toObject(), passHash: undefined, hasPass: !!pass, status: 'active' });
}));

export default r;
