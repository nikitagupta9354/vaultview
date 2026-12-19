import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import auth from './routes/auth.js';
import files from './routes/files.js';
import share from './routes/share.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', auth);
app.use('/api/files', files);
app.use('/api/share', share);

const dist = path.join(here, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')));
}

await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/vaultview');
const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`VaultView API on :${port}`));
