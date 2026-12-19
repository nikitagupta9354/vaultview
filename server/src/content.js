import path from 'path';
import fs from 'fs';
import sharp from 'sharp';

export const UPLOADS = path.resolve('uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));

// Images get the viewer's identity burned into the pixels on the server.
// PDFs are streamed to the viewer, which rasterises + watermarks them on canvas.
export async function sendPreview(res, f, mark) {
  const p = path.join(UPLOADS, f.stored);
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  if (f.mime === 'application/pdf') return res.type('pdf').sendFile(p);
  const buf = await sharp(p).rotate().resize({ width: 1600, withoutEnlargement: true }).toBuffer();
  const { width, height } = await sharp(buf).metadata();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><pattern id="w" width="460" height="190" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
    <text x="10" y="100" font-size="24" font-family="sans-serif" fill="rgba(40,40,40,0.28)">${esc(mark)}</text></pattern></defs>
    <rect width="100%" height="100%" fill="url(#w)"/></svg>`;
  const out = await sharp(buf).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 82 }).toBuffer();
  res.type('jpeg').send(out);
}
