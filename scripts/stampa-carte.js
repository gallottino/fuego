#!/usr/bin/env node
// Genera il PDF stampabile (A4) con tutte le carte di Fuego, riusando il disegno delle carte del gioco.
//   node scripts/stampa-carte.js            ->  docs/fuego-carte-a4.pdf           (solo fronti)
//   node scripts/stampa-carte.js --duplex   ->  docs/fuego-carte-fronte-retro-a4.pdf (fronte e retro alternati: stampa fronte-retro sul lato lungo)
//   node scripts/stampa-carte.js --retro    ->  docs/fuego-carte-retro-a4.pdf     (solo i due fogli di retro)
// Pagine: una per fuego (5 carisma + 4 effetti = 9 carte), 12 figure, segnalini e tabella dei punti.
// Le carte sono 63x88 mm (formato poker), 3x3 per foglio, con segni di taglio nei margini.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const MODE = process.argv.includes('--duplex') ? 'duplex' : process.argv.includes('--retro') ? 'retro' : 'fronte';
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', { fronte: 'fuego-carte-a4.pdf', duplex: 'fuego-carte-fronte-retro-a4.pdf', retro: 'fuego-carte-retro-a4.pdf' }[MODE]);

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort()); // niente rete: font e firebase non servono
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof SCORE === 'object');

  await page.evaluate((MODE) => {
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
      .tokens{display:flex;flex-wrap:wrap;gap:5mm;margin:3mm 0 6mm}
      .tok{width:24mm;height:24mm;border-radius:50%;border:.25mm dashed #555;background:#f2b705;display:flex;align-items:center;justify-content:center;font:800 20pt var(--disp);color:#15181e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .tok.x3{background:#f2b705}.tok.p1{background:#8fd694}.tok.p2{background:#3fae5a}
      .tok.pr{background:#bcd3f2;font-size:8.5pt;text-align:center;line-height:1.1;padding:2mm;box-sizing:border-box}
      .tok.fg{border-radius:3mm;width:34mm;height:16mm;background:#e8e0f4;font-size:9pt;text-align:center;line-height:1.1;padding:1.5mm;box-sizing:border-box}
      .sheet h3{font:700 11pt var(--disp);margin:2mm 0 0}
      .sheet h2{font:800 16pt var(--disp);margin:0 0 2mm}
      .sheet table{border-collapse:collapse;margin-top:3mm;background:#fff!important}
      .sheet th{background:#eceef3!important;color:#222!important}
      .sheet td{background:#fff!important;color:#222!important;font-weight:500}
      .sheet th,.sheet td{border:.2mm solid #999;padding:2.2mm 5mm;text-align:center;font-size:11pt}
      .sheet th:first-child,.sheet td:first-child{text-align:left}
      .sheet svg.fl{width:4mm;height:4mm;vertical-align:-.7mm;margin-right:1.5mm}
      .sheet p{margin:2mm 0}
      .bk{width:63mm;height:88mm;position:relative;box-sizing:border-box;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact;--c1:#1d2744;--c2:#2d3a63;--gold:#f2b705;
        background:linear-gradient(135deg,var(--c2) 25%,transparent 25%) -3mm 0/6mm 6mm,linear-gradient(225deg,var(--c2) 25%,transparent 25%) -3mm 0/6mm 6mm,linear-gradient(315deg,var(--c2) 25%,transparent 25%) 0 0/6mm 6mm,linear-gradient(45deg,var(--c2) 25%,transparent 25%) 0 0/6mm 6mm,var(--c1)}
      .bk.fg{--c1:#3a1212;--c2:#5e1f1f}
      .bk::before{content:"";position:absolute;inset:3.5mm;border:.6mm solid var(--gold);border-radius:2.5mm}
      .bk::after{content:"";position:absolute;inset:6mm;border:.25mm solid rgba(242,183,5,.55);border-radius:1.5mm}
      .bk .em{position:absolute;left:50%;top:50%;width:27mm;height:27mm;margin:-13.5mm 0 0 -13.5mm;border-radius:50%;background:var(--c1);border:.6mm solid var(--gold);display:flex;align-items:center;justify-content:center;z-index:2}
      .bk .em{display:grid!important;grid-template-columns:repeat(2,9.5mm);grid-auto-rows:9.5mm;gap:.5mm;align-content:center;justify-content:center}
      .bk .em svg{width:9.5mm;height:9.5mm}.bk .em .cut{fill:var(--c1)}
      .grid.bks .bk{display:block}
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
        <h2>Punti delle figure</h2>
        <p>La tua identità è il fuego con più carte tra le 5 in mano (con un pari al primo posto sei «senza fuego»). A fine round, ogni figura che vinci vale:</p>
        <table><tr><th>Identità \\ Figura</th>${ORDER.map(f => `<th>${flameSvg(f)}${FU[f].name}</th>`).join('')}</tr>${rows}</table>
      </div>
      <div class="cap-pg">Fuego · figure (2/2) e punteggio</div></section>`);
    const tk = (cls, txt, n) => Array.from({ length: n }, () => `<div class="tok ${cls}">${txt}</div>`).join('');
    pages.push(`<section class="pg"><div class="sheet" style="top:14mm">
        <h2>Segnalini</h2>
        <p>Ritaglia lungo il bordo tratteggiato. I segnalini si mettono sopra il carisma e valgono finché il carisma resta in tavola: si perdono se la carta torna in mano o viene scartata.</p>
        <h3>×3 · Flirt spinto (ne serve uno, gli altri sono di scorta)</h3>
        <div class="tokens">${tk('x3', '×3', 3)}</div>
        <h3>+1 · Re della serata, uno per ogni tuo carisma (si sommano)</h3>
        <div class="tokens">${tk('p1', '+1', 12)}</div>
        <h3>+2 · Premuroso (si sommano agli altri segnalini)</h3>
        <div class="tokens">${tk('p2', '+2', 6)}</div>
        <h3>Protetto · Al centro dell'attenzione (uno alla volta)</h3>
        <div class="tokens">${tk('pr', 'Protetto', 4)}</div>
        <h3>Segnalini figura · da mettere accanto alla figura</h3>
        <div class="tokens">${tk('fg', 'Lontano da tutti', 3)}${tk('fg', 'Prepotente', 3)}</div>
      </div><div class="cap-pg">Fuego · segnalini</div></section>`);
    /* retro: stesso disegno per tutte le carte (blu) e uno diverso per le figure (rosso scuro); la griglia e' simmetrica, quindi combacia stampando fronte-retro sul lato lungo */
    const bk = (cls, n) => `<div class="bk ${cls}"><div class="em">${['r', 'g', 'b', 'n'].map(k => `<svg viewBox="0 0 100 100" style="fill:${{ r: '#e5483f', g: '#3cc065', b: '#3f8ef0', n: '#e9e9ee' }[k]}"><use href="#fl-${k}"/></svg>`).join('')}</div></div>`.repeat(n);
    const backPage = (cls, n, cap) => `<section class="pg"><div class="grid bks">${bk(cls, n)}</div><div class="cap-pg" style="color:#fff0">${cap}</div></section>`;
    const blank = '<section class="pg"></section>';
    let out;
    if (MODE === 'retro') out = [backPage('', 9, 'retro carte'), backPage('fg', 9, 'retro figure')];
    else if (MODE === 'duplex') {
      /* pagine: 0-3 fuego, 4 figure (9), 5 figure (3) + punteggio, 6 segnalini */
      out = [];
      pages.forEach((pg, i) => { out.push(pg); out.push(i < 4 ? backPage('', 9) : i === 4 ? backPage('fg', 9) : i === 5 ? backPage('fg', 3) : blank); });
    } else out = pages;
    const wrap = document.createElement('div'); wrap.id = 'print'; wrap.innerHTML = out.join('');
    document.body.append(wrap);
  }, MODE);

  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
