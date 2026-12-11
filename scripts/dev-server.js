// Tiny local server for trying the app without Vercel: `npm run dev`.
// Serves the static files and runs api/lead.js the way Vercel would.
//
// If .env.local has SUPABASE_URL and SUPABASE_SECRET_KEY, leads go to your
// real Supabase table. If not, it runs in "mock" mode: leads are checked and
// printed here in the terminal instead of being saved.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import handler, { buildLeadRow } from '../api/lead.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;

// Load .env.local (simple KEY=value lines).
const envFile = path.join(root, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (match) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}
// Missing values, or the "PASTE-..." placeholders from .env.local, mean mock mode.
const isSet = (value) => Boolean(value) && !value.includes('PASTE-');
const mockMode = !isSet(process.env.SUPABASE_URL) || !isSet(process.env.SUPABASE_SECRET_KEY);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// Adds the res.status().json() helpers that Vercel provides.
function vercelResponse(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
    return res;
  };
  return res;
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw); } catch { return null; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/lead') {
    req.body = await readJson(req);
    vercelResponse(res);
    if (mockMode && req.method === 'POST') {
      const { row, error } = buildLeadRow(req.body);
      if (error) return res.status(400).json({ error });
      console.log('[mock] lead received (not saved):', row);
      return res.status(200).json({ ok: true, mock: true });
    }
    return handler(req, res);
  }

  // Static files. Only serve what's inside the project folder.
  const filePath = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  if (!filePath.startsWith(root + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  res.setHeader('Content-Type', types[path.extname(filePath)] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, () => {
  console.log(`SPV calculator running at http://localhost:${port}`);
  console.log(mockMode
    ? 'Mock mode: no Supabase keys in .env.local, so leads are printed here, not saved.'
    : `Saving leads to ${process.env.SUPABASE_URL}`);
});
