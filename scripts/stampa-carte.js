#!/usr/bin/env node
// Genera il PDF stampabile (A4) con tutte le carte di Fuego, riusando il disegno delle carte del gioco.
//   node scripts/stampa-carte.js            ->  docs/fuego-carte-a4.pdf
// Pagine: una per fuego (5 carisma + 4 effetti = 9 carte), 12 figure, segnalini e tabella dei punti.
// Le carte sono 63x88 mm (formato poker), 3x3 per foglio, con segni di taglio nei margini.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'docs', 'fuego-carte-a4.pdf');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort()); // niente rete: font e firebase non servono
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof SCORE === 'object');

  await page.evaluate(() => {
    const css = `
      @page{size:A4;margin:0}
      html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{padding:0!important}
      #app{display:none}
      :root{--face:#fff;--faceline:#b9bcc8}
      .pg{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;break-after:page;background:#fff}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .grid{position:absolute;left:10.5mm;top:16.5mm;display:grid;grid-template-columns:repeat(3,63mm);grid-auto-rows:88mm}
      .grid .card{--cw:63mm;width:63mm;height:88mm;aspect-ratio:auto;border-radius:0;box-shadow:none;border:0}
      .grid .fig{display:block;width:63mm;height:88mm}
      .grid .fig .card.fgc{--cw:63mm;width:63mm;height:88mm;aspect-ratio:auto;border-radius:0;box-shadow:none}
      .grid .card:not(.fgc){box-shadow:0 0 0 .25mm #c9ccd6 inset}
      .tk{position:absolute;background:#555}
      .tk.v{width:.2mm;height:5mm}.tk.h{height:.2mm;width:5mm}
      .cap-pg{position:absolute;left:0;right:0;bottom:6mm;text-align:center;font:500 8pt system-ui,sans-serif;color:#777}
      .sheet{position:absolute;left:10.5mm;top:16.5mm;width:189mm;font:400 10pt/1.4 system-ui,sans-serif;color:#222}
      .tokens{display:flex;gap:10mm;margin-top:6mm}
      .tok{width:30mm;height:30mm;border-radius:50%;border:.25mm dashed #555;background:#f2b705;display:flex;align-items:center;justify-content:center;font:800 26pt var(--disp);color:#15181e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .sheet h2{font:800 16pt var(--disp);margin:0 0 2mm}
      .sheet table{border-collapse:collapse;margin-top:3mm;background:#fff!important}
      .sheet th{background:#eceef3!important;color:#222!important}
      .sheet td{background:#fff!important;color:#222!important;font-weight:500}
      .sheet th,.sheet td{border:.2mm solid #999;padding:2.2mm 5mm;text-align:center;font-size:11pt}
      .sheet th:first-child,.sheet td:first-child{text-align:left}
      .sheet svg.fl{width:4mm;height:4mm;vertical-align:-.7mm;margin-right:1.5mm}
      .sheet p{margin:2mm 0}
    `;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);

    const ticks = () => {
      let h = '';
      for (let i = 0; i <= 3; i++) {
        const x = 10.5 + 63 * i;
        h += `<i class="tk v" style="left:${x - .1}mm;top:9.5mm"></i><i class="tk v" style="left:${x - .1}mm;top:282.5mm"></i>`;
      }
      for (let j = 0; j <= 3; j++) {
        const y = 16.5 + 88 * j;
        h += `<i class="tk h" style="top:${y - .1}mm;left:4.5mm"></i><i class="tk h" style="top:${y - .1}mm;left:200.5mm"></i>`;
      }
      return h;
    };
    const pages = [];
    const flameSvg = k => `<svg class="fl" viewBox="0 0 100 100" style="fill:${{ r: '#d62828', g: '#2a9d4b', b: '#1d6fd1', n: '#222', x: '#9a9a9a' }[k]}"><use href="#fl-${k}"/></svg>`;
    for (const k of ORDER) {
      const ids = [1, 2, 3, 4, 5].map(v => k + v).concat(EFFKEYS[k].map(e => k + e));
      pages.push(`<section class="pg">${ticks()}<div class="grid">${ids.map(c => cardHTML(c, { full: true })).join('')}</div><div class="cap-pg">Fuego · carte ${FU[k].name} · 5 carisma e 4 effetti</div></section>`);
    }
    const figs = FIGS.map(f => cardTmp(f));
    function cardTmp(f) { const k = f[1], n = +f[2] - 1; return `<div class="fig f-${k}">${figCardHTML(k, n)}</div>`; }
    pages.push(`<section class="pg">${ticks()}<div class="grid">${figs.slice(0, 9).join('')}</div><div class="cap-pg">Fuego · figure (1/2) · si girano al centro del tavolo, tante quanti i giocatori</div></section>`);
    const rows = ['r', 'b', 'g', 'n', 'x'].map(i => `<tr><td>${flameSvg(i)}${FU[i].name}</td>${ORDER.map(f => `<td>${SCORE[i][f]}</td>`).join('')}</tr>`).join('');
    pages.push(`<section class="pg">${ticks()}<div class="grid">${figs.slice(9).join('')}</div>
      <div class="sheet" style="top:${16.5 + 88 + 4}mm">
        <h2>Segnalini x2 (Flirt spinto)</h2>
        <p>Ne serve uno solo; gli altri sono di scorta. Ritaglia lungo il bordo tratteggiato.</p>
        <div class="tokens"><div class="tok">×2</div><div class="tok">×2</div><div class="tok">×2</div></div>
        <h2 style="margin-top:12mm">Punti delle figure</h2>
        <p>La tua identità è il fuego con più carte tra le 5 in mano (con un pari al primo posto sei «senza fuego»). A fine round, ogni figura che vinci vale:</p>
        <table><tr><th>Identità \\ Figura</th>${ORDER.map(f => `<th>${flameSvg(f)}${FU[f].name}</th>`).join('')}</tr>${rows}</table>
      </div>
      <div class="cap-pg">Fuego · figure (2/2), segnalini e punteggio</div></section>`);
    const wrap = document.createElement('div'); wrap.id = 'print'; wrap.innerHTML = pages.join('');
    document.body.append(wrap);
  });

  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
