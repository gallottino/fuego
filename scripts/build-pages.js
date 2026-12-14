// Prepara la cartella dist/ da pubblicare su GitHub Pages: dist/index.html
'use strict';
const fs = require('fs');
const path = require('path');
const wrapPage = require('../lib/wrap');
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), wrapPage(fs.readFileSync(path.join(root, 'fuego.html'), 'utf8')));
// versione 2 (plancia dell'influenza) in dist/v2/, accanto a quella attuale
if (fs.existsSync(path.join(root, 'fuego-v2.html'))) {
  fs.mkdirSync(path.join(dist, 'v2'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'v2', 'index.html'), wrapPage(fs.readFileSync(path.join(root, 'fuego-v2.html'), 'utf8'), { v2: true }));
}
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
// illustrazioni delle carte (la cartella hires serve solo per la stampa e non viene pubblicata)
fs.mkdirSync(path.join(dist, 'img'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'img'))) {
  if (/\.(jpg|png)$/.test(f)) fs.copyFileSync(path.join(root, 'img', f), path.join(dist, 'img', f));
}
console.log('Creati dist/index.html e dist/v2/index.html');
