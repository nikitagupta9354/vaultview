import { useEffect, useRef, useState } from 'react';
import { api, fmtSize, fmtDate } from '../api';
import FilePanel from '../components/FilePanel.jsx';

export default function Dashboard({ user, onLogout }) {
  const [files, setFiles] = useState([]);
  const [open, setOpen] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const input = useRef();

  const load = () => api('/files').then(setFiles).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function upload(list) {
    setErr(''); setBusy(true);
    for (const file of list) {
      const form = new FormData(); form.append('file', file);
      try { const f = await api('/files', { method: 'POST', form }); setFiles((x) => [f, ...x]); }
      catch (e) { setErr(`${file.name}: ${e.message}`); }
    }
    setBusy(false);
  }

  const shown = files.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  const totalViews = files.reduce((a, f) => a + f.views, 0);
  const activeLinks = files.reduce((a, f) => a + f.shares, 0);

  return (
    <div className="shell">
      <header className="top">
        <div className="brand"><span className="mark" />VaultView</div>
        <div className="who"><span>{user.name}</span><button className="btn ghost" onClick={onLogout}>Sign out</button></div>
      </header>

      <main className="wrap">
        <section className="stats">
          <div><b>{files.length}</b><span>documents</span></div>
          <div><b>{activeLinks}</b><span>active links</span></div>
          <div><b>{totalViews}</b><span>times opened</span></div>
        </section>

        <section
          className={'drop' + (drag ? ' on' : '')}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload([...e.dataTransfer.files]); }}
        >
          <p><b>{busy ? 'Uploading…' : 'Drop documents here'}</b><br /><small>PDF, PNG, JPG or WebP, up to 15 MB each</small></p>
          <button className="btn primary" onClick={() => input.current.click()} disabled={busy}>Choose files</button>
          <input ref={input} type="file" hidden multiple accept=".pdf,.png,.jpg,.jpeg,.webp"
            onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
        </section>
        {err && <p className="err">{err}</p>}

        <div className="bar">
          <h2>Your documents</h2>
          <input className="search" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {shown.length === 0 ? <p className="empty">{files.length ? 'No documents match your search.' : 'Nothing here yet. Upload a document to create your first protected link.'}</p> : (
          <div className="grid">
            {shown.map((f) => (
              <button key={f._id} className="card" onClick={() => setOpen(f)}>
                <span className={'type ' + (f.mime === 'application/pdf' ? 'pdf' : 'img')}>{f.mime === 'application/pdf' ? 'PDF' : 'IMG'}</span>
                <strong>{f.name}</strong>
                <small>{fmtSize(f.size)} · added {fmtDate(f.createdAt)}</small>
                <small>{f.shares} active {f.shares === 1 ? 'link' : 'links'} · opened {f.views}×</small>
              </button>
            ))}
          </div>
        )}
      </main>

      {open && <FilePanel file={open} user={user} onClose={() => { setOpen(null); load(); }}
        onDeleted={(id) => { setFiles((x) => x.filter((f) => f._id !== id)); setOpen(null); }} />}
    </div>
  );
}
