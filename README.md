# VaultView

Secure document sharing on the MERN stack: owners upload PDFs/images, create expiring, passcode-protected,
view-capped links, and readers get a watermarked, capture-resistant preview. Every open and capture attempt is logged.

## Run it
```bash
docker compose up -d          # MongoDB (or point MONGO_URI at your own)
npm run install:all
npm run dev                   # API :5000, web :5173
```
Production: `npm run build && npm start` (Express serves `client/dist`). Set a long random `JWT_SECRET` in `server/.env`.

## How protection works
- Files live outside the web root under random names; there are no public file URLs.
- Share tokens are 144-bit random; links can expire, be revoked, require a passcode and cap opens (atomic counter).
- Readers get a 15-minute session token; content is fetched with it and drawn to `<canvas>` (no image URL, no text layer).
- Images are watermarked on the server; PDF pages are watermarked on canvas with the reader's name, email and time.
- The page hides itself on window blur, tab switch, PrintScreen / Cmd+Shift+3/4/5 / Ctrl+P / Ctrl+S, and logs the event.
- Right-click, drag, copy and print are blocked.

## Honest limits
No web page can truly block screenshots or a phone camera. These measures deter casual capture and make any leak
traceable to a named reader. OS-level blocking needs a native app (Android `FLAG_SECURE`, iOS capture detection) or DRM video.
