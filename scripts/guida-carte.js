#!/usr/bin/env node
// Genera il PDF "guida alle carte" (A4): per ogni carta il disegno e la spiegazione dell'effetto.
//   node scripts/guida-carte.js   ->  docs/fuego-guida-carte.pdf
// Riusa il disegno delle carte e i testi di fuego.html (img/hires/ per le carte illustrate).
// Le immagini in img/proposte/ (id.jpg, 647x1225) hanno la precedenza: servono per provare nuove illustrazioni nella guida
// senza toccare ancora il gioco.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PROP = path.join(ROOT, 'img', 'proposte');
const props = fs.existsSync(PROP) ? fs.readdirSync(PROP).filter(f => /\.jpg$/.test(f)).map(f => f.slice(0, -4)) : [];
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', 'fuego-guida-carte.pdf');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof EFFL === 'object');

  await page.evaluate((props) => {
    const css = `
      @page{size:A4;margin:0}
      html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{padding:0!important}
      #app{display:none}
      .pg{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;break-after:page;background:#fff;padding:13mm 14mm 10mm;box-sizing:border-box;font:400 10pt/1.42 system-ui,sans-serif;color:#1d2230;display:flex;flex-direction:column;gap:6mm}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .hd{display:flex;align-items:center;gap:4mm;border-bottom:.6mm solid var(--c);padding-bottom:3mm}
      .hd svg{width:11mm;height:11mm;fill:var(--c);--face:#fff}
      .hd h1{margin:0;font:800 24pt/1 var(--disp);color:var(--c);letter-spacing:.02em}
      .hd p{margin:0 0 0 auto;font-size:9pt;color:#5a6275;max-width:80mm;text-align:right}
      h2{margin:0;font:700 11pt var(--disp);color:#1d2230}
      .car{display:grid;grid-template-columns:repeat(5,1fr);gap:3mm}
      .car .it{display:flex;flex-direction:column;align-items:center;gap:1.6mm;text-align:center;font-size:8.5pt}
      .car .card{--cw:30mm;box-shadow:none;border:.2mm solid #999}
      .car b{font-weight:700}
      .car span{color:#5a6275}
      .eff{display:grid;grid-template-columns:1fr 1fr;gap:5mm 6mm}
      .eff .it{display:grid;grid-template-columns:38mm 1fr;gap:4mm;align-items:start}
      .eff .card{--cw:38mm;box-shadow:none;border:.2mm solid #999}
      .eff h3{margin:0 0 1mm;font:800 12pt/1.15 var(--disp);color:var(--c)}
      .eff .ty{font-size:8pt;text-transform:uppercase;letter-spacing:.08em;color:#5a6275;margin-bottom:1.5mm}
      .eff p{margin:0;font-size:9.4pt}
      .note{font-size:8.5pt;color:#5a6275;margin-top:auto}
      .figs{display:grid;grid-template-columns:repeat(6,1fr);gap:3mm}
      .figs .it{display:flex;flex-direction:column;align-items:center;gap:1mm;font-size:8pt;text-align:center}
      .figs .fig .card.fgc{--cw:27mm;box-shadow:none;border:.2mm solid #999}
      .figs .fig{display:block}
      table{border-collapse:collapse;margin-top:1mm;font-size:10pt}
      th,td{border:.2mm solid #999;padding:2mm 5mm;text-align:center;background:#fff!important;color:#1d2230!important}
      th{background:#eceef3!important;font-weight:600}
      th:first-child,td:first-child{text-align:left}
      .cap{position:absolute;left:0;right:0;bottom:5mm;text-align:center;font:500 8pt system-ui,sans-serif;color:#888}
    `;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    props.forEach(id => ART.add(id));
    const hires = h => h.replace(/src="img\/([^"\/]+)\.jpg"/g, (m, id) => props.includes(id) ? `src="img/proposte/${id}.jpg"` : `src="img/hires/${id}.jpg"`);
    const COL = { r: '#c1301f', g: '#12864a', b: '#2562d4', n: '#1d1f29' };
    const fl = k => `<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#fl-${k}"/></svg>`;
    const total = ORDER.length + 1; let n = 0;
    const pages = ORDER.map(k => {
      const car = [1, 2, 3, 4, 5].map(v => k + v).map(c => `<div class="it">${cardHTML(c, { full: true })}<b>${esc(cardName(c))}</b><span>Carisma ${val(c)}</span></div>`).join('');
      const effs = EFFKEYS[k].map(e => k + e).map(c => `<div class="it">${cardHTML(c, { full: true })}<div><h3>${esc(cardName(c))}</h3><div class="ty">Effetto</div><p>${esc(EFFL[eff(c)] || '')}</p></div></div>`).join('');
      return `<section class="pg f-${k}" style="--c:${COL[k]}"><div class="hd">${fl(k)}<h1>${FU[k].name}</h1><p>5 carisma (valore da 1 a 5) e 4 effetti. Un carisma va vicino a una figura e vale come offerta, un effetto si applica subito.</p></div>
        <h2>Carisma</h2><div class="car">${car}</div>
        <h2>Effetti</h2><div class="eff">${effs}</div>
        <div class="cap">Fuego · guida alle carte ${++n}/${total}</div></section>`;
    });
    const figs = FIGS.map((f, i) => { const k = figCol(f); return `<div class="it f-${k}"><div class="fig f-${k}">${figCardHTML(f, 0)}</div><span>${FIGART[f] ? esc(FIGART[f]) + ' · ' : ''}${FU[k].name}</span></div>`; }).join('');
    const rows = ['r', 'b', 'g', 'n', 'x'].map(i => `<tr><td>${FU[i].name}</td>${ORDER.map(f => `<td>${SCORE[i][f]}</td>`).join('')}</tr>`).join('');
    pages.push(`<section class="pg" style="--c:#1d2230"><div class="hd"><h1>Figure e punti</h1><p>In tavola ci sono tante figure quanti sono i giocatori. Vince una figura chi ha più carisma sopra.</p></div>
      <h2>Le 12 figure</h2><div class="figs">${figs}</div>
      <h2>Punti per figura vinta, secondo la tua identità</h2>
      <table><tr><th>Identità \\ Figura</th>${ORDER.map(f => `<th>${FU[f].name}</th>`).join('')}</tr>${rows}</table>
      <p>La tua identità è il fuego con più carte tra le 5 in mano. Con un pareggio al primo posto sei «senza fuego».</p>
      <div class="cap">Fuego · guida alle carte ${++n}/${total}</div></section>`);
    const wrap = document.createElement('div'); wrap.id = 'print'; wrap.innerHTML = hires(pages.join(''));
    document.body.append(wrap);
  }, props);

  await page.emulateMedia({ media: 'print' });
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
