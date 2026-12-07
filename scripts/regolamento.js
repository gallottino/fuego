#!/usr/bin/env node
// Genera il regolamento illustrato (A4) in PDF, nello stile delle carte.
//   node scripts/regolamento.js            ->  docs/regolamento-fuego-v0.6.pdf            (A4, 12 pagine)
//   node scripts/regolamento.js --a5        ->  docs/regolamento-fuego-v0.6-a5.pdf         (A5, una pagina per foglio)
//   node scripts/regolamento.js --libretto  ->  docs/regolamento-fuego-v0.6-libretto-a4.pdf (A4 orizzontale, 2 pagine A5 per facciata:
//        stampa fronte-retro "capovolgi sul lato corto", poi piega a meta' i fogli e impilali)
//   node scripts/regolamento.js --libretto --lato-lungo  ->  stesso libretto ma per stampanti che capovolgono sul lato lungo
// Il testo sta in docs/regolamento/regolamento.html, lo stile in regolamento.css; i disegni delle carte, i testi degli effetti
// e la tabella dei punti si prendono da fuego.html, cosi' restano sempre allineati al gioco (img/hires/ per le carte illustrate).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'docs', 'regolamento');
const LUNGO = process.argv.includes('--lato-lungo'); // libretto per stampanti che capovolgono sul lato lungo: le facciate di retro sono ruotate di 180 gradi
const MODE = process.argv.includes('--libretto') ? 'libretto' : process.argv.includes('--a5') ? 'a5' : 'a4';
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', { a4: 'regolamento-fuego-v0.6.pdf', a5: 'regolamento-fuego-v0.6-a5.pdf', libretto: LUNGO ? 'regolamento-fuego-v0.6-libretto-a4-lato-lungo.pdf' : 'regolamento-fuego-v0.6-libretto-a4.pdf' }[MODE]);

(async () => {
  const css = fs.readFileSync(path.join(DIR, 'regolamento.css'), 'utf8');
  const html = fs.readFileSync(path.join(DIR, 'regolamento.html'), 'utf8');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof EFFL === 'object');

  const report = await page.evaluate(({ css, html, MODE, LUNGO }) => {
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

    // A5 e libretto: la pagina A4 viene rimpicciolita; i testi piu' piccoli si ingrandiscono per restare leggibili
    const out = [];
    if (MODE !== 'a4') {
      const S = 0.665, W = 148, H = 210, MIN = 10.6, BIG = 1.3;
      const pgs = [...wrap.querySelectorAll('.pg')];
      pgs.forEach(pg => pg.querySelectorAll('*').forEach(el => {
        if (el.closest('.card') || el.closest('svg') || el.closest('.cover') || el.closest('.mk')) return;
        const pt = parseFloat(getComputedStyle(el).fontSize) * 0.75;
        if (pt < MIN && el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) el.style.fontSize = Math.min(MIN, pt * BIG).toFixed(2) + 'pt';
      }));
      const mm = 96 / 25.4;
      pgs.forEach((pg, i) => { if (pg.classList.contains('cover')) return; // controllo che nulla esca in basso
        const r0 = pg.getBoundingClientRect(), lim = r0.top + (297 - 11) * mm;
        let worst = 0;
        pg.querySelectorAll(':scope > *:not(.orb):not(.folio)').forEach(el => { worst = Math.max(worst, el.getBoundingClientRect().bottom - lim); });
        if (worst > 0) out.push(`pagina ${i + 1}: eccede di ${(worst / mm).toFixed(1)} mm`);
      });
      const wrapPg = pg => {
        const w = document.createElement('div'); w.className = 'a5'; const dark = pg.classList.contains('cover');
        w.style.cssText = `position:relative;display:flex;align-items:center;justify-content:center;width:${W}mm;height:${H}mm;overflow:hidden;background:${dark ? '#0e0f12' : '#ebe3cc'}`;
        pg.style.cssText += `;flex:none;zoom:${S};break-after:auto;page-break-after:auto`;
        w.append(pg); return w;
      };
      const wrapped = pgs.map(wrapPg), n = wrapped.length;
      wrap.innerHTML = '';
      const st2 = document.createElement('style');
      if (MODE === 'a5') {
        st2.textContent = `@page{size:${W}mm ${H}mm;margin:0}#rb .a5{break-after:page;page-break-after:always}#rb .a5:last-child{break-after:auto;page-break-after:auto}`;
        wrapped.forEach(w => wrap.append(w));
      } else {
        st2.textContent = `@page{size:297mm 210mm;margin:0}#rb .sheet{display:flex;width:297mm;height:210mm;overflow:hidden;break-after:page;page-break-after:always;background:#fff}#rb .sheet:last-child{break-after:auto;page-break-after:auto}#rb .sheet .a5{flex:none;width:148.5mm}`;
        const side = (l, r, retro) => { const d = document.createElement('div'); d.className = 'sheet'; if (LUNGO && retro) d.style.transform = 'rotate(180deg)'; [l, r].forEach(k => { const c = wrapped[k - 1].cloneNode(true); c.style.width = '148.5mm'; d.append(c); }); wrap.append(d); };
        for (let k = 0; k < n / 4; k++) { side(n - 2 * k, 2 * k + 1, false); side(2 * k + 2, n - 2 * k - 1, true); }
      }
      document.head.append(st2);
    }
    return out;
  }, { css, html, MODE, LUNGO });
  if (report.length) console.warn('ATTENZIONE:', report.join('; '));

  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  await page.pdf({ path: OUT, width: MODE === 'libretto' ? '297mm' : MODE === 'a5' ? '148mm' : '210mm', height: MODE === 'a4' ? '297mm' : '210mm', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
