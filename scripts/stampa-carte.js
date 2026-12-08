#!/usr/bin/env node
// Genera il PDF stampabile (A4) con tutte le carte di Fuego, riusando il disegno delle carte del gioco
// (le carte con illustrazione usano i file in img/hires/).
//   node scripts/stampa-carte.js            ->  docs/fuego-carte-a4.pdf           (solo fronti)
//   node scripts/stampa-carte.js --duplex   ->  docs/fuego-carte-fronte-retro-a4.pdf (fronte e retro alternati: stampa fronte-retro sul lato lungo)
//   node scripts/stampa-carte.js --retro    ->  docs/fuego-carte-retro-a4.pdf     (solo il foglio di retro)
//   node scripts/stampa-carte.js --6fogli   ->  docs/fuego-carte-6-fogli-fronte-retro.pdf (carte piu' piccole, 3x3 per foglio: un foglio per fuego
//        e due per le figure = 6 fogli di cartoncino in tutto, fronte-retro sul lato lungo; senza tabella e segnalini)
// Pagine: 36 carte (4 fuego x 5 carisma + 4 effetti) e 12 figure, 6 per foglio (3x2), poi tabella dei punti e segnalini.
// Le carte sono 63 mm di larghezza con il rapporto delle illustrazioni (647x1225, circa 63x119 mm), con segni di taglio nei margini.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const MODE = process.argv.includes('--6fogli') ? 'sei' : process.argv.includes('--duplex') ? 'duplex' : process.argv.includes('--retro') ? 'retro' : 'fronte';
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', { fronte: 'fuego-carte-a4.pdf', duplex: 'fuego-carte-fronte-retro-a4.pdf', retro: 'fuego-carte-retro-a4.pdf', sei: 'fuego-carte-6-fogli-fronte-retro.pdf' }[MODE]);

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort()); // niente rete: font e firebase non servono
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof SCORE === 'object');

  await page.evaluate((MODE) => {
    const SEI = MODE === 'sei'; // 6 fogli: 3 colonne x 3 righe di carte piu' piccole (49 mm di larghezza)
    const CW = SEI ? 49 : 63, CH = +(CW * 1225 / 647).toFixed(2); // mm
    const ROWS = SEI ? 3 : 2;
    const GX = +((210 - 3 * CW) / 2).toFixed(2), GY = +((297 - ROWS * CH) / 2).toFixed(2);
    const css = `
      @page{size:A4;margin:0}
      html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{padding:0!important}
      #app{display:none}
      .pg{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;break-after:page;background:#fff}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .grid{position:absolute;left:${GX}mm;top:${GY}mm;display:grid;grid-template-columns:repeat(3,${CW}mm);grid-auto-rows:${CH}mm}
      .grid .card,.grid .fig .card{--cw:${CW}mm;width:${CW}mm;height:${CH}mm;aspect-ratio:auto;border-radius:0;box-shadow:none;border:0}
      .grid .fig{display:block;width:${CW}mm;height:${CH}mm}
      .grid .card.back{background:#ddd9c6 url(img/hires/back.jpg) center/100% 100% no-repeat}
      .tk{position:absolute;background:#555}
      .tk.v{width:.2mm;height:5mm}.tk.h{height:.2mm;width:5mm}
      .cap-pg{position:absolute;left:0;right:0;bottom:6mm;text-align:center;font:500 8pt system-ui,sans-serif;color:#777}
      .sheet{position:absolute;left:${GX}mm;top:14mm;width:189mm;font:400 10pt/1.4 system-ui,sans-serif;color:#222}
      .tokens{display:flex;flex-wrap:wrap;gap:5mm;margin:3mm 0 6mm}
      .tok{width:24mm;height:24mm;border-radius:50%;border:.25mm dashed #555;background:#f2b705;display:flex;align-items:center;justify-content:center;font:800 20pt var(--disp);color:#15181e;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .tok.p1{background:#8fd694}.tok.p2{background:#3fae5a}
      .tok.pr{background:#bcd3f2;font-size:8.5pt;text-align:center;line-height:1.1;padding:2mm;box-sizing:border-box}
      .tok.fg{border-radius:3mm;width:34mm;height:16mm;background:#e8e0f4;font-size:9pt;text-align:center;line-height:1.1;padding:1.5mm;box-sizing:border-box}
      .sheet h2{font:800 16pt var(--disp);margin:0 0 2mm}
      .sheet h3{font:700 11pt var(--disp);margin:2mm 0 0}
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
        const x = GX + CW * i;
        h += `<i class="tk v" style="left:${x - .1}mm;top:${GY - 7}mm"></i><i class="tk v" style="left:${x - .1}mm;top:${GY + ROWS * CH + 2}mm"></i>`;
      }
      for (let j = 0; j <= ROWS; j++) {
        const y = GY + CH * j;
        h += `<i class="tk h" style="top:${y - .1}mm;left:${GX - 6}mm"></i><i class="tk h" style="top:${y - .1}mm;left:${GX + 3 * CW + 1}mm"></i>`;
      }
      return h;
    };
    const flameSvg = k => `<svg class="fl" viewBox="0 0 100 100" style="fill:${{ r: '#d62828', g: '#2a9d4b', b: '#1d6fd1', n: '#222', x: '#9a9a9a' }[k]}"><use href="#fl-${k}"/></svg>`;
    const hires = h => h.replace(/src="img\//g, 'src="img/hires/');

    /* tutte le carte in ordine: 36 carte dei fuego, poi le 12 figure; 6 per foglio */
    const faces = [];
    for (const k of ORDER) [1, 2, 3, 4, 5].map(v => k + v).concat(EFFKEYS[k].map(e => k + e)).forEach(c => faces.push(cardHTML(c, { full: true })));
    FIGS.forEach(f => faces.push(`<div class="fig f-${figCol(f)}">${figCardHTML(f, 0)}</div>`));
    const chunks = [];
    if (SEI) { for (let i = 0; i < 36; i += 9) chunks.push(faces.slice(i, i + 9)); chunks.push(faces.slice(36, 42), faces.slice(42, 48)); } // un foglio per fuego, poi 2 di figure
    else for (let i = 0; i < faces.length; i += 6) chunks.push(faces.slice(i, i + 6));
    const front = chunks.map((ch, i) => `<section class="pg">${ticks()}<div class="grid">${hires(ch.join(''))}</div><div class="cap-pg">Fuego · carte ${i + 1}/${chunks.length}</div></section>`);

    const rows = ['r', 'b', 'g', 'n', 'x'].map(i => `<tr><td>${flameSvg(i)}${FU[i].name}</td>${ORDER.map(f => `<td>${SCORE[i][f]}</td>`).join('')}</tr>`).join('');
    const tk = (cls, txt, n) => Array.from({ length: n }, () => `<div class="tok ${cls}">${txt}</div>`).join('');
    const table = `<section class="pg"><div class="sheet">
        <h2>Punti delle figure</h2>
        <p>La tua identità è il fuego con più carte tra le 5 in mano (con un pari al primo posto sei «senza fuego»). A fine round, ogni figura che vinci vale:</p>
        <table><tr><th>Identità \\ Figura</th>${ORDER.map(f => `<th>${flameSvg(f)}${FU[f].name}</th>`).join('')}</tr>${rows}</table>
      </div><div class="cap-pg">Fuego · punteggio</div></section>`;
    const tokens = `<section class="pg"><div class="sheet">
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
      </div><div class="cap-pg">Fuego · segnalini</div></section>`;

    /* retro: stessa immagine per tutte le carte; la griglia e' simmetrica, quindi combacia stampando fronte-retro sul lato lungo */
    const backPage = n => `<section class="pg"><div class="grid">${'<div class="card back"></div>'.repeat(n)}</div></section>`;
    const blank = '<section class="pg"></section>';
    let out;
    if (MODE === 'retro') out = [backPage(6)];
    else if (MODE === 'sei') { out = []; chunks.forEach((ch, i) => { out.push(front[i]); out.push(backPage(ch.length)); }); }
    else if (MODE === 'duplex') {
      out = [];
      chunks.forEach((ch, i) => { out.push(front[i]); out.push(backPage(ch.length)); });
      out.push(table, blank, tokens, blank);
    } else out = front.concat(table, tokens);
    const wrap = document.createElement('div'); wrap.id = 'print'; wrap.innerHTML = out.join('');
    document.body.append(wrap);
  }, MODE);

  await page.emulateMedia({ media: 'print' });
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
