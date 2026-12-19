import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { fetchBlob } from '../api';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// Tile the reader's identity across a canvas so any capture stays traceable.
function mark(ctx, w, h, text) {
  ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = '#1b2a3a';
  ctx.font = `${Math.max(14, w / 46)}px sans-serif`; ctx.rotate(-Math.PI / 7);
  const sx = ctx.measureText(text).width + 90, sy = Math.max(90, w / 8);
  let row = 0;
  for (let y = -w; y < h + w; y += sy, row++)
    for (let x = -w; x < w * 1.5; x += sx) ctx.fillText(text, x + (row % 2 ? sx / 2 : 0), y);
  ctx.restore();
}

export default function SecureViewer({ src, token, mime, watermark, onEvent }) {
  const box = useRef(null);
  const [state, setState] = useState('loading');
  const [err, setErr] = useState('');
  const [locked, setLocked] = useState(false);
  const lockedRef = useRef(false);

  // Render pages to canvas: no <img>/<embed> to save, no selectable text layer.
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        setState('loading');
        const blob = await fetchBlob(src, token);
        const el = box.current; el.replaceChildren();
        if (mime === 'application/pdf') {
          const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
          for (let i = 1; i <= pdf.numPages; i++) {
            if (dead) return;
            const page = await pdf.getPage(i);
            const vp = page.getViewport({ scale: 1.6 });
            const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
            const ctx = c.getContext('2d');
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            mark(ctx, c.width, c.height, watermark);
            el.appendChild(c);
          }
        } else {
          const bmp = await createImageBitmap(blob); // already watermarked by the server
          const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
          c.getContext('2d').drawImage(bmp, 0, 0); el.appendChild(c);
        }
        if (!dead) setState('ready');
      } catch (e) { if (!dead) { setErr(e.message); setState('error'); } }
    })();
    return () => { dead = true; };
  }, [src, token, mime, watermark]);

  // Capture deterrents. These raise the bar; they cannot stop a camera or OS-level capture.
  useEffect(() => {
    const lock = (type) => {
      if (!lockedRef.current) { lockedRef.current = true; setLocked(true); onEvent?.(type); }
    };
    const onKey = (e) => {
      const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
      const shot = k === 'printscreen' || (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(k)) ||
        (e.ctrlKey && e.shiftKey && k === 's') || (e.key === 'Meta' && e.shiftKey);
      if (shot || (mod && ['p', 's'].includes(k))) {
        e.preventDefault(); navigator.clipboard?.writeText(' ').catch(() => {});
        lock(k === 'p' && mod ? 'print-attempt' : 'blocked-key');
      }
    };
    const stop = (e) => e.preventDefault();
    const vis = () => document.hidden && lock('tab-hidden');
    const blur = () => lock('focus-lost');
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', vis);
    window.addEventListener('beforeprint', () => lock('print-attempt'));
    ['contextmenu', 'dragstart', 'copy', 'cut', 'selectstart'].forEach((t) => document.addEventListener(t, stop));
    return () => {
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', vis);
      ['contextmenu', 'dragstart', 'copy', 'cut', 'selectstart'].forEach((t) => document.removeEventListener(t, stop));
    };
  }, [onEvent]);

  const resume = () => { lockedRef.current = false; setLocked(false); };

  return (
    <div className={'viewer' + (locked ? ' locked' : '')}>
      {state === 'loading' && <p className="empty">Preparing a protected view…</p>}
      {state === 'error' && <p className="err">{err}</p>}
      <div ref={box} className="pages" />
      {locked && (
        <div className="veil">
          <strong>Content hidden</strong>
          <p>The document is hidden whenever this window loses focus or a capture shortcut is used. This was recorded.</p>
          <button className="btn primary" onClick={resume}>Resume reading</button>
        </div>
      )}
    </div>
  );
}
