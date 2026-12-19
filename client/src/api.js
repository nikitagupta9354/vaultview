export const tok = {
  get: () => localStorage.getItem('vv_token'),
  set: (t) => localStorage.setItem('vv_token', t),
  clear: () => localStorage.removeItem('vv_token'),
};

export async function api(path, { method = 'GET', body, form, token } = {}) {
  const headers = {};
  const t = token ?? tok.get();
  if (t) headers.Authorization = 'Bearer ' + t;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch('/api' + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong');
  return r.json();
}

export async function fetchBlob(path, token) {
  const r = await fetch('/api' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not load the document');
  return r.blob();
}

export function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export const fmtSize = (n) => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export const fmtDate = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
