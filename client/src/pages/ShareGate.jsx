import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, fetchBlob, saveBlob } from '../api';
import SecureViewer from '../components/SecureViewer.jsx';

export default function ShareGate() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', email: '', passcode: '' });
  const [sess, setSess] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api(`/share/${token}/info`, { token: '' }).then(setInfo).catch((e) => setErr(e.message)); }, [token]);

  async function open(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { setSess(await api(`/share/${token}/open`, { method: 'POST', body: f, token: '' })); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  const watermark = useMemo(() => sess ? `${f.name} <${f.email}> · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC` : '', [sess]);
  const report = useCallback((type) => {
    if (sess) api(`/share/${token}/event`, { method: 'POST', body: { type }, token: sess.session }).catch(() => {});
  }, [sess, token]);

  if (sess) {
    return (
      <div className="shell reader">
        <header className="top">
          <div className="brand"><span className="mark" />{sess.fileName}</div>
          <div className="who">
            <small>Confidential. Opened by {f.email}</small>
            {sess.allowDownload && <button className="btn" onClick={async () => saveBlob(await fetchBlob(`/share/${token}/download`, sess.session), sess.fileName)}>Download</button>}
          </div>
        </header>
        <main className="wrap narrow">
          <SecureViewer src={`/share/${token}/content`} token={sess.session} mime={sess.mime} watermark={watermark} onEvent={report} />
        </main>
      </div>
    );
  }

  return (
    <div className="gate">
      <form className="gate-card" onSubmit={open}>
        <div className="brand"><span className="mark" />VaultView</div>
        {!info && !err && <p className="empty">Checking link…</p>}
        {!info && err && <><h2>Link unavailable</h2><p className="err">{err}</p></>}
        {info && <>
          <h2>{info.fileName}</h2>
          <p className="muted">Shared with you in view-only mode{info.allowDownload ? ' (download allowed)' : ''}. Your name and email will appear on every page.</p>
          <label>Your name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
          <label>Your email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
          {info.needsPass && <label>Passcode<input type="password" value={f.passcode} onChange={(e) => setF({ ...f, passcode: e.target.value })} required /></label>}
          {err && <p className="err">{err}</p>}
          <button className="btn primary" disabled={busy}>Open document</button>
        </>}
      </form>
    </div>
  );
}
