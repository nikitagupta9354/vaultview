import jwt from 'jsonwebtoken';
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
export const signUser = (u) => jwt.sign({ typ: 'user', id: String(u._id) }, SECRET, { expiresIn: '7d' });
export const signViewer = (p) => jwt.sign({ typ: 'viewer', ...p }, SECRET, { expiresIn: '15m' });
const verify = (req, typ) => {
  try { const p = jwt.verify((req.headers.authorization || '').slice(7), SECRET); return p.typ === typ ? p : null; }
  catch { return null; }
};
export const requireAuth = (req, res, next) => {
  const p = verify(req, 'user'); if (!p) return res.status(401).json({ error: 'Please sign in again' });
  req.uid = p.id; next();
};
export const requireViewer = (req, res, next) => {
  const p = verify(req, 'viewer'); if (!p) return res.status(401).json({ error: 'Session expired. Reopen the link.' });
  req.viewer = p; next();
};
// async route wrapper with sane error codes
export const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((e) => {
  res.status(e.name === 'CastError' ? 400 : 500).json({ error: e.name === 'CastError' ? 'Bad request' : 'Server error' });
});
