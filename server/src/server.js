import http from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const port = Number(process.env.PORT || 8080);
const corsOrigin = process.env.CORS_ORIGIN || '*';
const dataDir = process.env.DATA_DIR || '';
const saves = new Map();

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Headers': 'Content-Type, X-Player-Id',
    'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
  });
  res.end(JSON.stringify(body));
}

function playerId(req) {
  const value = req.headers['x-player-id'];
  return typeof value === 'string' && value.length >= 8 ? value : '';
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function loadSave(id) {
  if (saves.has(id)) {
    return saves.get(id);
  }
  if (!dataDir) {
    return null;
  }
  try {
    const raw = await readFile(path.join(dataDir, `${id}.json`), 'utf8');
    const parsed = JSON.parse(raw);
    saves.set(id, parsed);
    return parsed;
  } catch {
    return null;
  }
}

async function storeSave(id, save) {
  saves.set(id, save);
  if (!dataDir) {
    return;
  }
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(dataDir, `${id}.json`), JSON.stringify(save), 'utf8');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 204, {});
    return;
  }

  if (req.url === '/health' || req.url === '/api/health') {
    send(res, 200, { ok: true });
    return;
  }

  if (req.url === '/api/progress' && req.method === 'GET') {
    const id = playerId(req);
    if (!id) {
      send(res, 400, { error: 'missing player id' });
      return;
    }
    const save = await loadSave(id);
    if (!save) {
      send(res, 404, { error: 'not found' });
      return;
    }
    send(res, 200, save);
    return;
  }

  if (req.url === '/api/progress' && req.method === 'PUT') {
    const id = playerId(req);
    if (!id) {
      send(res, 400, { error: 'missing player id' });
      return;
    }
    try {
      const save = JSON.parse(await readBody(req));
      if (!save || save.playerId !== id) {
        send(res, 400, { error: 'invalid save' });
        return;
      }
      await storeSave(id, save);
      send(res, 200, { ok: true, updatedAt: save.updatedAt });
    } catch {
      send(res, 400, { error: 'invalid json' });
    }
    return;
  }

  send(res, 404, { error: 'not found' });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`CuteSiege API listening on ${port}`);
});
