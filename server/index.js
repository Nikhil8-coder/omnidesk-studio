import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const dataDir = path.join(__dirname, 'data');
const sharesFile = path.join(dataDir, 'shares.json');

fs.mkdirSync(dataDir, { recursive: true });

function loadShares() {
  try {
    if (fs.existsSync(sharesFile)) {
      return JSON.parse(fs.readFileSync(sharesFile, 'utf8'));
    }
  } catch {
    // ignore corrupt cache
  }
  return {};
}

function persistShares(map) {
  fs.writeFileSync(sharesFile, JSON.stringify(map, null, 2), 'utf8');
}

const sharesStore = loadShares();

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'omnidesk-studio',
    sharesCount: Object.keys(sharesStore).length,
    uptimeSec: Math.round(process.uptime()),
  });
});

app.post('/api/shares', (req, res) => {
  const { file, permission = 'view', author = 'Workspace User' } = req.body ?? {};
  if (!file || !file.payload) {
    return res.status(400).json({ error: 'Invalid share payload' });
  }
  const id = crypto.randomBytes(5).toString('base64url');
  sharesStore[id] = {
    version: 1,
    permission,
    author,
    sharedAt: Date.now(),
    file,
  };
  persistShares(sharesStore);
  return res.status(201).json({ id });
});

app.get('/api/shares/:id', (req, res) => {
  const found = sharesStore[req.params.id];
  if (!found) return res.status(404).json({ error: 'Share link not found' });
  return res.json(found);
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map(); // roomId -> Set<WebSocket>

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const roomId = url.searchParams.get('room') || 'default';
  if (!rooms.has(roomId)) rooms.set(roomId, new Set());
  rooms.get(roomId).add(ws);

  ws.on('message', (raw) => {
    const members = rooms.get(roomId);
    if (!members) return;
    const text = raw.toString();
    for (const peer of members) {
      if (peer !== ws && peer.readyState === 1) {
        peer.send(text);
      }
    }
  });

  ws.on('close', () => {
    const members = rooms.get(roomId);
    if (members) {
      members.delete(ws);
      if (members.size === 0) rooms.delete(roomId);
    }
  });
});

const port = Number(process.env.PORT) || 3001;
server.listen(port, '0.0.0.0', () => {
  console.log(`OmniDesk Studio server running on http://0.0.0.0:${port}`);
});
