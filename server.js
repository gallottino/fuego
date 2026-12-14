// Server locale di Fuego: nessuna dipendenza, serve solo Node 18 o più recente.
// Uso: node server.js   (porta 3000, oppure: PORT=4000 node server.js)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const wrapPage = require('./lib/wrap');

const PORT = +process.env.PORT || 3000;
const PAGE = path.join(__dirname, 'fuego.html');
const PAGE2 = path.join(__dirname, 'fuego-v2.html');
const DATA = path.join(__dirname, 'data.json');

// Archivio: percorso del documento ("games/ABCD/log/r00-p0001") -> oggetto JSON
let store = {};
try { store = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (_) {}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(DATA, JSON.stringify(store), () => {}), 300);
}

const parentOf = p => p.split('/').slice(0, -1).join('/');
const idOf = p => p.split('/').pop();
const validPath = p => typeof p === 'string' && /^[A-Za-z0-9_\-.~:@+]{1,200}(\/[A-Za-z0-9_\-.~:@+]{1,200}){0,15}$/.test(p) && !p.split('/').some(s => s === '.' || s === '..');
const children = col => Object.keys(store)
  .filter(p => parentOf(p) === col)
  .sort()
  .map(p => ({ id: idOf(p), data: store[p] }));

// Chi sta guardando cosa: ogni connessione ha una lista di osservazioni
const clients = new Set();
function snapshot(w) { return w.kind === 'doc' ? (store[w.path] ?? null) : children(w.path); }
function send(c, w) { c.res.write('data: ' + JSON.stringify({ k: w.k, v: snapshot(w) }) + '\n\n'); }
function notify(docPath) {
  for (const c of clients) for (const w of c.watches) {
    if ((w.kind === 'doc' && w.path === docPath) || (w.kind === 'col' && w.path === parentOf(docPath))) send(c, w);
  }
}

function body(req) {
  return new Promise((ok, ko) => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 1e6) { ko(new Error('troppo grande')); req.destroy(); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { ko(e); } });
  });
}
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/v2/api/')) u.pathname = u.pathname.slice(3); // la v2 chiama 'api/...' relativo a /v2/
  try {
    if (u.pathname === '/' || u.pathname === '/index.html') {
      const page = fs.readFileSync(PAGE, 'utf8');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(wrapPage(page));
    }
    if (u.pathname === '/v2' || u.pathname === '/v2/') { // versione 2 (plancia dell'influenza)
      if (u.pathname === '/v2') { res.writeHead(301, { location: '/v2/' }); return res.end(); }
      const page = fs.readFileSync(PAGE2, 'utf8');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(wrapPage(page, { v2: true }));
    }
    const im = u.pathname.match(/^\/img\/([A-Za-z0-9_-]+\.(jpg|png))$/);
    if (im) { // illustrazioni delle carte
      const f = path.join(__dirname, 'img', im[1]);
      if (fs.existsSync(f)) { res.writeHead(200, { 'content-type': im[2] === 'png' ? 'image/png' : 'image/jpeg', 'cache-control': 'public, max-age=300' }); return fs.createReadStream(f).pipe(res); }
    }
    if (u.pathname === '/api/doc') {
      const p = u.searchParams.get('path');
      if (!validPath(p) || p.split('/').length % 2) return json(res, 400, { error: 'percorso non valido' });
      if (req.method === 'GET') return json(res, 200, { data: store[p] ?? null });
      if (req.method === 'PUT' || req.method === 'PATCH') {
        const b = await body(req);
        if (b === null || typeof b !== 'object' || Array.isArray(b)) return json(res, 400, { error: 'serve un oggetto' });
        store[p] = req.method === 'PUT' ? b : { ...(store[p] || {}), ...b };
        save(); notify(p);
        return json(res, 200, { ok: true });
      }
    }
    if (u.pathname === '/api/col' && req.method === 'GET') {
      const p = u.searchParams.get('path');
      if (!validPath(p) || p.split('/').length % 2 === 0) return json(res, 400, { error: 'percorso non valido' });
      return json(res, 200, { items: children(p) });
    }
    if (u.pathname === '/api/stream') {
      const watches = (u.searchParams.get('w') || '').split('\n').filter(Boolean).slice(0, 64).map(line => {
        const [k, kind, p] = line.split('|');
        return { k, kind, path: p };
      }).filter(w => /^w\d+$/.test(w.k) && (w.kind === 'doc' || w.kind === 'col') && validPath(w.path));
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      const c = { res, watches };
      clients.add(c);
      watches.forEach(w => send(c, w));
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => { clearInterval(ping); clients.delete(c); });
      return;
    }
    json(res, 404, { error: 'non trovato' });
  } catch (e) { json(res, 500, { error: String(e.message || e) }); }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\nFuego è acceso.\n');
  console.log('  Su questo computer:  http://localhost:' + PORT);
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) console.log('  Per gli altri (stessa rete):  http://' + i.address + ':' + PORT);
  console.log('\nPer spegnere: Ctrl+C\n');
});
