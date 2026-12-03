// Prepara la cartella dist/ da pubblicare su GitHub Pages: dist/index.html
'use strict';
const fs = require('fs');
const path = require('path');
const wrapPage = require('../lib/wrap');
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), wrapPage(fs.readFileSync(path.join(root, 'fuego.html'), 'utf8')));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log('Creato dist/index.html');
