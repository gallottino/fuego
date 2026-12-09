#!/usr/bin/env node
// Prototipo stampabile della "plancia classifica del carisma" (solo per provare dal vivo l'idea).
//   node scripts/prototipo-plancia.js
//     ->  docs/prototipo-plancia-carisma.pdf   (A3 orizzontale, plancia vuota)
//     ->  docs/prototipo-segnalini-giocatore.pdf (A4, 36 segnalini da ritagliare)
//     ->  docs/prototipo-figure-quadrate.pdf   (A4, 12 figure quadrate 38 mm: prova di formato, nella sede della plancia)
//     ->  <scratch>/plancia-esempio.png        (solo anteprima: la plancia con una partita a 6 giocatori in corso; passa un percorso come argomento)
// Le facce dei segnalini sono ritagli in grigio delle figure NON usate nelle corsie: sono segnaposto, le illustrazioni vere dei giocatori vanno ancora fatte.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PREVIEW = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', 'prototipo-plancia-esempio.png');
const U = p => 'file://' + path.join(ROOT, p);

const COL = { r: '#b3312b', g: '#3f8f4f', b: '#2f5fc0', n: '#2a2b30' };
// corsie (figure in gioco) e giocatori (facce di figure non in gioco); x,y = centro del volto nell'immagine (frazione)
const LANES = [['Fr1', 'Molly', 'r'], ['Fg1', 'Leo', 'g'], ['Fb1', 'Elara', 'b'], ['Fn1', 'Silas', 'n'], ['Fg3', 'Amara', 'g'], ['Fn3', 'Cain', 'n']];
const PLAYERS = [['Fr2', 'Emily', .43, .27], ['Fr3', 'Mike', .40, .24], ['Fg2', 'Sam', .50, .27], ['Fb2', 'Kai', .60, .26], ['Fb3', 'Zaya', .40, .29], ['Fn2', 'Malvina', .47, .23]];
// esempio di partita in corso: [giocatore, corsia, valore]
const SAMPLE = [[0, 0, 9], [1, 0, 6], [2, 1, 11], [3, 1, 11], [0, 1, 3], [4, 2, 7], [5, 2, 4], [1, 3, 12], [3, 3, 5], [5, 3, 5], [2, 4, 8], [4, 5, 10], [0, 5, 2], [3, 5, 6]];

const FOOT = 'Pari: nessuno prende la figura, segnalini affiancati sulla stessa riga · oltre 15: resta su 15 e contano le carte · ×3, +1, +2: conta i passi in più';
const MAXV = 15, HEADW = 58, ROWH = 44, CELL = +((392 - HEADW) / (MAXV + 1)).toFixed(2), TOK = 15, SQ = 38; // mm

const avatar = (pl, size) => {
  const [f, , x, y] = PLAYERS[pl];
  // ritaglio quadrato attorno al volto: l'immagine e' alta circa 1.9 volte la larghezza, la scala 2.6 la mostra a "mezzo busto"
  return `<div class="av" style="width:${size}mm;height:${size}mm;background:#ccc url('${U('img/hires/' + f + '.jpg')}') ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%/260% auto no-repeat;filter:grayscale(1) brightness(${/^F[bn]/.test(f) ? 2.1 : 1.15}) contrast(1.05)"></div>`;
};

const board = withSample => {
  const cells = Array.from({ length: MAXV + 1 }, (_, v) => `<i class="c${v % 5 === 0 ? ' m' : ''}" style="left:${v * CELL}mm;width:${CELL}mm"><b>${v}</b></i>`).join('');
  const rows = LANES.map(([f, name, c], li) => {
    const toks = withSample ? SAMPLE.filter(s => s[1] === li) : [];
    const seen = {};
    const tk = toks.map(([pl, , v]) => { const k = seen[v] = (seen[v] || 0); seen[v]++; return `<div class="tk" style="left:${v * CELL + (CELL - TOK) / 2}mm;top:${6 + k * 9}mm">${avatar(pl, TOK)}</div>`; }).join('');
    const art = withSample ? `<div class="sq" style="background-image:url('${U('img/hires/' + f + '.jpg')}')"></div>` : `<div class="sq slot"><span>carta figura</span></div>`;
    return `<div class="lane" style="--c:#8d8774;top:${25 + li * ROWH}mm">
      <div class="head"><b class="num">${li + 1}</b>${art}</div>
      <div class="track">${cells}${tk}</div></div>`;
  }).join('');
  return `<section class="pg a3"><div class="title">FUEGO · <em>CLASSIFICA DEL CARISMA</em></div>
    <div class="sub">Gioca i carisma davanti a te e fai avanzare il tuo segnalino, sulla corsia di quella figura, di tanti passi quanto vale. Le carte davanti a te decidono, la plancia serve a vedere chi è in testa.</div>
    ${rows}
    <div class="foot"><span><b>Pari?</b> nessuno prende la figura: impila i segnalini sulla stessa casella.</span><span><b>×3 · +1 · +2:</b> conta i passi in più. <b>Oltre 15:</b> resta su 15 e contano le carte.</span><span><b>Carisma spostato o scartato:</b> torna indietro (o avanza) del suo valore.</span></div></section>`;
};

// variante verticale: figure in fila in alto, classifica dal basso verso l'alto (0 in basso, 15 vicino alla figura)
const VW = 66, VR = 14.4, VTOP = 54; // larghezza colonna, altezza riga, inizio del tracciato (mm)
const boardV = (lanes, withSample, x0) => {
  const cols = lanes.map(li => {
    const [f, name] = LANES[li];
    const x = x0 + (li - lanes[0]) * VW;
    const rows = Array.from({ length: MAXV + 1 }, (_, i) => { const v = 15 - i; return `<i class="vr${v % 5 === 0 ? ' m' : ''}" style="top:${VTOP + i * VR}mm;height:${VR}mm"><b>${v}</b></i>`; }).join('');
    const toks = withSample ? SAMPLE.filter(t => t[1] === li) : [];
    const seen = {};
    const tk = toks.map(([pl, , v]) => { const k = seen[v] = (seen[v] || 0); seen[v]++; const dx = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9; return `<div class="tk" style="left:${(VW - TOK) / 2 + dx}mm;top:${VTOP + (15 - v) * VR + (VR - TOK) / 2}mm">${avatar(pl, TOK)}</div>`; }).join('');
    const art = withSample ? `<div class="sq" style="background-image:url('${U('img/hires/' + f + '.jpg')}')"></div>` : `<div class="sq slot"><span>carta figura</span></div>`;
    return `<div class="vcol" style="left:${x}mm"><b class="num v">${li + 1}</b>${art}${rows}${tk}</div>`;
  }).join('');
  return cols;
};

const figSheet = () => {
  const all = ['Fr1', 'Fr2', 'Fr3', 'Fg1', 'Fg2', 'Fg3', 'Fb1', 'Fb2', 'Fb3', 'Fn1', 'Fn2', 'Fn3'];
  return `<section class="pg a4"><div class="title s">Figure quadrate (prova)</div>
    <div class="sub s">12 figure da ${SQ} × ${SQ} mm: ritaglia lungo il bordo scuro e incolla su cartoncino. Prova di formato: i ritagli sono dalle illustrazioni attuali, in quadrato andrebbero ridisegnate a mezzo busto.</div>
    <div class="fgrid">${all.map(f => `<div class="sq" style="background-image:url('${U('img/hires/' + f + '.jpg')}')"></div>`).join('')}</div></section>`;
};

const tokenSheet = () => {
  const D = TOK;
  const rows = PLAYERS.map((p, pl) => Array.from({ length: 6 }, () => `<div class="td">${avatar(pl, D)}</div>`).join('')).join('');
  return `<section class="pg a4"><div class="title s">Segnalini giocatore</div>
    <div class="sub s">6 segnalini per giocatore, uno per ogni figura in gioco (con 4 giocatori ne servono 4 a testa). Ritaglia lungo il cerchio e incolla su cartoncino. Le facce sono provvisorie.</div>
    <div class="tgrid">${rows}</div>
    <div class="names">${PLAYERS.map(p => p[1]).join(' · ')}</div></section>`;
};

const cssV = `
.vcol{position:absolute;top:0;width:${VW}mm;height:297mm}
.vcol .sq{position:absolute;left:${(VW - SQ) / 2}mm;top:9mm}
.vcol .num.v{position:absolute;left:2mm;top:7mm;font:400 30pt/1 Bangers;color:#15161a;width:auto}
.vr{position:absolute;left:1.2mm;right:1.2mm;border-top:.2mm solid #c9bf9f;background:#f7f1de}
.vr:nth-of-type(odd){background:#f1ead3}
.vr.m{background:#e4dcc2;border-top:.5mm solid #8d8774}
.vr b{position:absolute;left:1.2mm;top:.8mm;font:700 7.5pt Comic Neue;color:#8d8774}
.vr.m b{font:400 13pt/1 Bangers;color:#15161a}
.vend{position:absolute;left:1.2mm;right:1.2mm;top:${VTOP + (MAXV + 1) * VR}mm;border-top:.5mm solid #8d8774}
.vfoot{position:absolute;left:6mm;right:6mm;bottom:2.5mm;font:400 7.5pt 'Comic Neue';color:#3a3a40;text-align:center}
`;
const css = `
@font-face{font-family:'Bangers';src:url('${U('docs/regolamento/fonts/bangers-latin-400-normal.woff2')}') format('woff2')}
@font-face{font-family:'Comic Neue';src:url('${U('docs/regolamento/fonts/comic-neue-latin-400-normal.woff2')}') format('woff2');font-weight:400}
@font-face{font-family:'Comic Neue';src:url('${U('docs/regolamento/fonts/comic-neue-latin-700-normal.woff2')}') format('woff2');font-weight:700}
@page{size:420mm 297mm;margin:0}
html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
*{box-sizing:border-box}
.pg{position:relative;overflow:hidden;background:#ebe3cc;break-after:page;page-break-after:always;font-family:'Comic Neue',sans-serif;color:#15161a}
.pg:last-child{break-after:auto;page-break-after:auto}
.a3{width:420mm;height:297mm}
.a4{width:210mm;height:297mm;background:#fff}
.title{position:absolute;left:14mm;top:5mm;font:400 28pt/1 Bangers;letter-spacing:.04em}
.title em{font-style:normal;color:#b3312b}
.title.s{font-size:24pt;top:12mm}
.sub{position:absolute;left:14mm;right:14mm;top:17.5mm;font:700 10.5pt/1.2 'Comic Neue';color:#3a3a40}
.sub.s{top:25mm;font-size:9.5pt}
.lane{position:absolute;left:14mm;height:${ROWH - 3}mm;width:392mm;display:flex;background:#f7f1de;border:.6mm solid #15161a;border-radius:3mm;overflow:hidden}
.head{position:relative;width:${HEADW}mm;flex:none;border-right:.6mm solid #15161a;box-shadow:inset 2.4mm 0 0 var(--c);background:#e4dcc2;display:flex;align-items:center;padding-left:4mm;gap:2mm}
.sq{width:${SQ}mm;height:${SQ}mm;flex:none;border-radius:1.6mm;border:.6mm solid #15161a;background-size:100% auto;background-position:0 -1.3mm;background-color:#222;box-shadow:0 .3mm 1mm rgba(0,0,0,.5)}
.sq.slot{background:#efe8d2;border:.5mm dashed #8d8774;box-shadow:none;display:flex;align-items:center;justify-content:center;text-align:center;font:700 9pt/1.2 'Comic Neue';color:#8d8774}
.sq.slot span{writing-mode:horizontal-tb;transform:none;font:inherit;color:inherit}
.head .num{font:400 34pt/1 Bangers;color:#15161a;width:11mm;text-align:center;margin-left:-1mm}
.head span{font:400 17pt/1 Bangers;letter-spacing:.05em;color:#15161a;writing-mode:vertical-rl;transform:rotate(180deg)}
.track{position:relative;flex:1}
.c{position:absolute;top:0;bottom:0;border-left:.2mm solid #c9bf9f}
.c:nth-child(odd){background:rgba(0,0,0,.025)}
.c.m{border-left:.5mm solid #8d8774;background:rgba(0,0,0,.07)}
.c b{position:absolute;left:1.4mm;top:1mm;font:700 8pt Comic Neue;color:#8d8774}
.c.m b{font:400 15pt/1 Bangers;color:#15161a;left:1.2mm;top:.6mm}
.tk{position:absolute;width:${TOK}mm;height:${TOK}mm;border-radius:50%;border:.5mm solid #15161a;box-shadow:0 .3mm .8mm rgba(0,0,0,.5);overflow:hidden;background:#ccc}
.av{border-radius:50%}
.tk .av{width:100%!important;height:100%!important}
.foot{position:absolute;left:14mm;right:14mm;bottom:3mm;display:flex;gap:10mm;font:400 10pt/1.2 'Comic Neue'}
.foot b{font-weight:700}
.tgrid{position:absolute;left:15mm;top:50mm;display:grid;grid-template-columns:repeat(6,24mm);grid-auto-rows:24mm;justify-items:center;align-items:center}
.td{width:${TOK + 1.4}mm;height:${TOK + 1.4}mm;border-radius:50%;border:.25mm dashed #555;display:flex;align-items:center;justify-content:center}
.td .av{box-shadow:inset 0 0 0 .6mm #15161a}
.fgrid{position:absolute;left:17mm;top:50mm;display:grid;grid-template-columns:repeat(4,${SQ + 6}mm);grid-auto-rows:${SQ + 6}mm;gap:0;justify-items:center;align-items:center}
.names{position:absolute;left:15mm;top:204mm;font:400 11pt Bangers;letter-spacing:.06em;color:#555}
`;

(async () => {
  const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${board(false)}</body>`;
  const tmp = path.join(ROOT, 'docs', '.proto-plancia.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1588, height: 1123 } });
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.emulateMedia({ media: 'print' });
  // PDF: prima pagina A3, seconda A4
  await page.addStyleTag({ content: '@page{size:420mm 297mm}' });
  await page.pdf({ path: path.join(ROOT, 'docs', 'prototipo-plancia-carisma.pdf'), printBackground: true, width: '420mm', height: '297mm', preferCSSPageSize: false, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  // segnalini: foglio A4 a parte
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${tokenSheet()}</body>`);
  await page.goto('file://' + tmp);
  await page.addStyleTag({ content: '@page{size:210mm 297mm}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: path.join(ROOT, 'docs', 'prototipo-segnalini-giocatore.pdf'), printBackground: true, width: '210mm', height: '297mm', margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${figSheet()}</body>`);
  await page.goto('file://' + tmp);
  await page.addStyleTag({ content: '@page{size:210mm 297mm}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: path.join(ROOT, 'docs', 'prototipo-figure-quadrate.pdf'), printBackground: true, width: '210mm', height: '297mm', margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  // variante verticale: due fogli A4 verticali (3 figure per foglio) da affiancare, e anteprima A3 con la partita in corso
  const vpage = (lanes, sample, x0, cls) => `<section class="pg ${cls} v">${boardV(lanes, sample, x0)}<div class="vend"></div><div class="vfoot">%FOOT%</div></section>`.replace('%FOOT%', FOOT);
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}${cssV}.pg.v{background:#ebe3cc}.vend{display:none}</style><body>${vpage([0, 1, 2], false, 6, 'a4')}${vpage([3, 4, 5], false, 6, 'a4')}</body>`);
  await page.goto('file://' + tmp);
  await page.addStyleTag({ content: '@page{size:210mm 297mm}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: path.join(ROOT, 'docs', 'prototipo-plancia-verticale.pdf'), printBackground: true, width: '210mm', height: '297mm', margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}${cssV}.pg.v{background:#ebe3cc}.vend{display:none}</style><body>${vpage([0, 1, 2, 3, 4, 5], true, 12, 'a3')}</body>`);
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.emulateMedia({ media: 'screen' });
  await page.screenshot({ path: path.join(ROOT, 'docs', 'prototipo-plancia-verticale-esempio.png'), clip: { x: 0, y: 0, width: 1588, height: 1123 } });
  // anteprima con la partita in corso
  fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${board(true)}</body>`);
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.emulateMedia({ media: 'screen' });
  await page.screenshot({ path: PREVIEW, clip: { x: 0, y: 0, width: 1588, height: 1123 } });
  await browser.close();
  fs.unlinkSync(tmp);
  console.log('scritti: docs/prototipo-plancia-carisma.pdf, docs/prototipo-segnalini-giocatore.pdf e', PREVIEW);
})().catch(e => { console.error(e); process.exit(1); });
