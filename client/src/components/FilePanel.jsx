import { useEffect, useMemo, useState } from 'react';
import { api, fetchBlob, saveBlob, tok, fmtDate } from '../api';
import SecureViewer from './SecureViewer.jsx';

export default function FilePanel({ file, user, onClose, onDeleted }) {
  const [tab, setTab] = useState('preview');
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel">
        <div className="panel-head">
          <div><strong>{file.name}</strong></div>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
        <nav className="tabs">
          {[['preview', 'Preview'], ['shares', 'Share links'], ['activity', 'Activity']].map(([k, l]) =>
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </nav>
        <div className="panel-body">
          {tab === 'preview' && <Preview file={file} user={user} onDeleted={onDeleted} />}
          {tab === 'shares' && <Shares file={file} />}
          {tab === 'activity' && <Activity file={file} />}
        </div>
      </div>
    </div>
  );
}

function Preview({ file, user, onDeleted }) {
  const mark = useMemo(() => `${user.email} · owner preview · ${new Date().toISOString().slice(0, 10)}`, [user]);
  const [err, setErr] = useState('');
  const download = async () => saveBlob(await fetchBlob(`/files/${file._id}/download`, tok.get()), file.name);
  async function del() {
    if (!confirm('Delete this document and all of its links?')) return;
    try { await api(`/files/${file._id}`, { method: 'DELETE' }); onDeleted(file._id); } catch (e) { setErr(e.message); }
  }
  return (
    <>
      <div className="row">
        <button className="btn" onClick={download}>Download original</button>
        <button className="btn danger" onClick={del}>Delete</button>
        {err && <span className="err">{err}</span>}
      </div>
      <SecureViewer src={`/files/${file._id}/preview?mark=${encodeURIComponent(mark)}`} token={tok.get()} mime={file.mime} watermark={mark} />
    </>
  );
}

function Shares({ file }) {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ label: '', hours: 24, maxViews: '', passcode: '', allowDownload: false });
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');
  const load = () => api(`/files/${file._id}/shares`).then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault(); setErr('');
    try { await api(`/files/${file._id}/shares`, { method: 'POST', body: f }); setF({ ...f, label: '', passcode: '' }); load(); }
    catch (x) { setErr(x.message); }
  }
  const revoke = async (id) => { await api(`/files/shares/${id}`, { method: 'DELETE' }); load(); };
  const copy = (t) => { navigator.clipboard.writeText(`${location.origin}/s/${t}`); setCopied(t); setTimeout(() => setCopied(''), 1500); };

  return (
    <>
      <form className="share-form" onSubmit={create}>
        <label>Recipient or label<input value={f.label} placeholder="e.g. Priya, auditor" onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label>Expires in
          <select value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })}>
            <option value={1}>1 hour</option><option value={24}>24 hours</option><option value={168}>7 days</option><option value={720}>30 days</option>
          </select></label>
        <label>Max opens<input type="number" min="1" placeholder="Unlimited" value={f.maxViews} onChange={(e) => setF({ ...f, maxViews: e.target.value })} /></label>
        <label>Passcode<input value={f.passcode} placeholder="Optional" onChange={(e) => setF({ ...f, passcode: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={f.allowDownload} onChange={(e) => setF({ ...f, allowDownload: e.target.checked })} /> Allow download</label>
        <button className="btn primary">Create link</button>
      </form>
      {err && <p className="err">{err}</p>}
      {list.length === 0 ? <p className="empty">No links yet. Create one above to share this document.</p> : (
        <ul className="list">
          {list.map((s) => (
            <li key={s._id}>
              <div>
                <strong>{s.label || 'Untitled link'}</strong> <span className={'pill ' + s.status}>{s.status}</span>
                <small>Expires {fmtDate(s.expiresAt)} · opened {s.views}{s.maxViews ? ` of ${s.maxViews}` : ''}× · {s.hasPass ? 'passcode' : 'no passcode'} · {s.allowDownload ? 'download on' : 'view only'}</small>
              </div>
              {s.status === 'active' && <div className="row">
                <button className="btn" onClick={() => copy(s.token)}>{copied === s.token ? 'Copied' : 'Copy link'}</button>
                <button className="btn danger" onClick={() => revoke(s._id)}>Revoke</button>
              </div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Activity({ file }) {
  const [logs, setLogs] = useState(null);
  useEffect(() => { api(`/files/${file._id}/logs`).then(setLogs); }, []);
  if (!logs) return <p className="empty">Loading…</p>;
  if (!logs.length) return <p className="empty">No activity yet. Opens, downloads and capture attempts will show here.</p>;
  const warn = ['focus-lost', 'tab-hidden', 'blocked-key', 'print-attempt', 'denied'];
  return (
    <table className="log">
      <thead><tr><th>When</th><th>Event</th><th>Reader</th><th>Detail</th></tr></thead>
      <tbody>{logs.map((l) => (
        <tr key={l._id}><td>{fmtDate(l.createdAt)}</td><td><span className={'pill ' + (warn.includes(l.type) ? 'warn' : 'active')}>{l.type}</span></td><td>{l.who}</td><td>{l.meta}</td></tr>
      ))}</tbody>
    </table>
  );
}
