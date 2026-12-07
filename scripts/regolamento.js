#!/usr/bin/env node
// Genera il regolamento illustrato (A4) in PDF, nello stile delle carte.
//   node scripts/regolamento.js   ->  docs/regolamento-fuego-v0.6.pdf
// Il testo sta in docs/regolamento/regolamento.html, lo stile in regolamento.css; i disegni delle carte, i testi degli effetti
// e la tabella dei punti si prendono da fuego.html, cosi' restano sempre allineati al gioco (img/hires/ per le carte illustrate).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'docs', 'regolamento');
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', 'regolamento-fuego-v0.6.pdf');

(async () => {
  const css = fs.readFileSync(path.join(DIR, 'regolamento.css'), 'utf8');
  const html = fs.readFileSync(path.join(DIR, 'regolamento.html'), 'utf8');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof EFFL === 'object');

  await page.evaluate(({ css, html }) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const wrap = document.createElement('div'); wrap.id = 'rb'; wrap.innerHTML = html;
    document.body.append(wrap);
    const COL = { r: 'var(--r)', g: 'var(--g)', b: 'var(--b)', n: 'var(--n)' };
    const hires = h => h.replace(/src="img\/([^"\/]+)\.jpg"/g, 'src="img/hires/$1.jpg"');
    const put = (el, markup, w) => {
      const t = document.createElement('div'); t.innerHTML = hires(markup);
      const node = t.firstElementChild;
      if (w) node.style.setProperty('--cw', w + 'mm');
      if (el.getAttribute('style')) node.style.cssText += ';' + el.getAttribute('style');
      el.replaceWith(node);
    };
    wrap.querySelectorAll('x-card').forEach(el => put(el, cardHTML(el.getAttribute('c'), { full: true }), el.getAttribute('w')));
    wrap.querySelectorAll('x-fig').forEach(el => put(el, figCardHTML(el.getAttribute('f'), 0), el.getAttribute('w')));
    wrap.querySelectorAll('x-back').forEach(el => put(el, '<img class="card" src="img/hires/back.jpg" alt="" style="width:var(--cw);height:auto;aspect-ratio:647/1225;display:block;border-radius:calc(var(--cw)*.04)">', el.getAttribute('w')));
    wrap.querySelectorAll('x-orb').forEach(el => {
      const w = el.getAttribute('w');
      put(el, `<img src="docs/regolamento/img/orb-${el.getAttribute('k')}.png" alt="" style="width:${w}mm;height:${w}mm;flex:none;display:block">`, null);
    });
    wrap.querySelectorAll('x-eff').forEach(el => {
      const c = el.getAttribute('c');
      put(el, `<div class="eff" style="--c:${COL[c[0]]}">${cardHTML(c, { full: true })}<div><h4>${esc(cardName(c))}</h4><p>${esc(EFFL[eff(c)] || '')}</p></div></div>`, null);
      // la carta dentro .eff ha la sua larghezza fissa
    });
    wrap.querySelectorAll('.effs .eff .card').forEach(c => c.style.setProperty('--cw', c.closest('.effs').classList.contains('big') ? '32mm' : '22mm'));

    // tabella dei punti
    const flame = k => `<img src="docs/regolamento/img/orb-${k}.png" alt="">`;
    const names = { r: 'Rosso', b: 'Blu', g: 'Verde', n: 'Nero', x: 'Senza fuego' };
    const rows = ['r', 'g', 'b', 'n', 'x'].map(i => `<tr><td>${i === 'x' ? '' : `<span class="chip">${flame(i)}</span> `}<b>${names[i]}</b></td>${ORDER.map(f => `<td class="pt${SCORE[i][f] < 0 ? ' neg' : ''}">${SCORE[i][f] > 0 ? '+' : ''}${SCORE[i][f]}</td>`).join('')}</tr>`).join('');
    wrap.querySelectorAll('[data-score]').forEach(el => {
      el.innerHTML = `<table><tr><th>La tua identità ↓ &nbsp;·&nbsp; Figura →</th>${ORDER.map(f => `<th>${flame(f)}</th>`).join('')}</tr>${rows}</table>`;
    });

    // cornici (le quattro sfere come sul retro delle carte) e numero di pagina
    [...wrap.querySelectorAll('.pg')].forEach((pg, i) => {
      if (pg.hasAttribute('data-nofolio')) return; // la copertina resta pulita: niente sfere ne' numero
      ['r:tl', 'g:tr', 'b:bl', 'n:br'].forEach(s => { const [k, pos] = s.split(':'); pg.insertAdjacentHTML('beforeend', `<img class="orb ${pos}" src="docs/regolamento/img/orb-${k}.png" alt="">`); });
      pg.insertAdjacentHTML('beforeend', `<div class="folio">FUEGO · ${i + 1}</div>`);
    });
  }, { css, html });

  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
