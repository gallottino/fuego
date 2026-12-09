#!/usr/bin/env node
// PDF "valutazione delle carte": tutte le 48 carte (20 carisma, 16 effetti, 12 figure) con un giudizio (OK / da rivedere / problema),
// il motivo e, dove serve, una proposta. I numeri "lift" vengono dalla simulazione del 5/12 (sim/montecarlo-base.md, 4 giocatori, v0.5 prima del bonus colore).
//   node scripts/valutazione-carte.js   ->  docs/fuego-valutazione-carte.pdf
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || path.join(ROOT, 'docs', 'fuego-valutazione-carte.pdf');

// v: ok | rivedi | problema
const EFFV = {
  spinta: { v: 'ok', dati: 'Sempre giocabile (0,1% senza bersaglio) · lift +0,19', why: 'Semplice, chiara e utile in ogni fase: sposta il carisma di un rivale dove ti fa comodo. È tra i migliori effetti del rosso.', fix: '', plancia: '1 segnalino cambia corsia.' },
  brace: { v: 'rivedi', dati: 'Lift −0,25 a 4 giocatori, −0,56 a 6', why: 'Triplicare una sola carta la espone: basta uno Sgambetto o uno Sta sera calcetto per perdere carta e segnalino. Costa un turno e il guadagno sparisce spesso.', fix: 'Da provare: la carta con ×3 non può essere scartata (come protetta), oppure ×2 su più carisma.', plancia: 'Il segnalino si muove di 2 × valore passi in più. Sopra il 15 conta la carta.' },
  ritorno: { v: 'rivedi', dati: 'Non fa nulla l\'11% delle volte · lift −0,03', why: 'L\'effetto va bene, ma il testo stampato sulla carta («Riprendi una tua carta carisma, poi gioca una carta») non coincide con il regolamento (rigiochi una carta dagli scarti): è il testo di Metterci una pezza.', fix: 'Allineare il testo stampato al regolamento.', plancia: 'Come una carisma nuova: il segnalino entra in corsia.' },
  brucia: { v: 'problema', dati: 'Non fa nulla il 37% delle volte (4 gioc.) · lift −0,29', why: 'Costa un tuo carisma in tavola e se non ne hai l\'effetto è nullo, quindi nelle prime mosse è morto. È la carta più debole del rosso.', fix: 'Rendere il tuo carisma facoltativo («scarta fino a due carisma altrui, e se vuoi uno tuo») oppure toglierlo.', plancia: 'Fino a 3 segnalini scendono. È il più pesante da aggiornare.' },
  premuroso: { v: 'rivedi', dati: 'Non fa nulla l\'11% delle volte · lift −0,16 (−0,55 a 2 gioc.)', why: 'Obbliga a spostare un carisma già piazzato per avere +2: spesso quel carisma stava meglio dov\'era. Il bonus è piccolo rispetto al costo del turno.', fix: 'Da provare: +2 a un tuo carisma anche senza spostarlo; lo spostamento facoltativo.', plancia: '1 segnalino cambia corsia, più +2 di passi.' },
  pezza: { v: 'rivedi', dati: 'Non fa nulla il 12% delle volte · lift −0,06', why: 'La giocata in più è l\'unica eccezione alla regola dei turni uguali, e il testo deve spiegarla ogni volta. Funziona, ma si dimentica facilmente.', fix: 'Valutare di togliere la giocata in più: riprendi un carisma e giochi un\'altra carta, ma tutto dentro lo stesso turno.', plancia: '1 segnalino esce dalla corsia.' },
  re: { v: 'rivedi', dati: 'Sempre giocabile · lift −0,24', why: '+1 a tutti i tuoi carisma vale poco se lo giochi presto e va tenuto in mente carta per carta. Un segnalino su ognuna è una gestione pesante.', fix: 'Più semplice da giocare: «fino a fine round i tuoi carisma valgono +1», con un solo promemoria davanti a te.', plancia: 'Un passo in più per ogni tuo segnalino.' },
  centro: { v: 'rivedi', dati: 'Non fa nulla il 3% delle volte · lift −0,34', why: 'Due compiti in una carta: protezione (rara da usare bene) e punto bonus se vinci almeno 2 figure. Il testo è lungo e il vantaggio, nei dati, il più basso del verde.', fix: 'Tenere solo uno dei due compiti, oppure dare un bonus più alto a chi vince 2 figure.', plancia: 'Un segnalino «protetto» sulla carta, nessun segnalino da muovere.' },
  leggi: { v: 'rivedi', dati: 'Sempre giocabile · lift −0,35', why: 'Il dato è sfavorevole, ma i bot non sfruttano l\'informazione sulle identità degli altri: in partita vera può essere la carta più utile. Da giudicare solo con persone.', fix: 'Nessuna modifica finché non l\'hai provata dal vivo.', plancia: 'Nessuna. Non tocca la plancia.' },
  rubare: { v: 'rivedi', dati: 'Non fa nulla il 33% delle volte · lift −0,08', why: 'Spesso senza bersaglio (serve un tuo carisma e uno altrui) e la regola «restano sulla propria figura ma cambiano proprietario» è la più difficile da spiegare.', fix: 'Più semplice: scambia due carisma qualsiasi di due giocatori diversi.', plancia: '4 segnalini si muovono. È l\'effetto più pesante da aggiornare.' },
  lontano: { v: 'rivedi', dati: 'Sempre giocabile · lift −0,21', why: 'Il testo ha troppe eccezioni (dal secondo turno, mai l\'ultima figura libera, spostamenti liberi, ma niente Ritorno di fiamma né Metterci una pezza). Difficile da ricordare e da far rispettare.', fix: 'Ridurlo a una regola: «gli altri non possono giocare carisma dalla mano su questa figura fino a fine round».', plancia: 'Un segnalino figura accanto alla sede.' },
  strada: { v: 'ok', dati: 'Sempre giocabile · lift +0,05', why: 'È una scommessa chiara: punta a non prendere nulla e fa 1 punto. Si legge in un secondo e non tocca le altre carte.', fix: 'Il testo stampato («in questo turno») va allineato al regolamento («a fine round»).', plancia: 'Nessuna.' },
  sgambetto: { v: 'ok', dati: 'Sempre giocabile · lift +0,11', why: 'Semplice, tagliente e sempre utile. Conviene ritardarlo per usarlo all\'ultimo, ed è una risposta naturale a Flirt spinto e agli accumuli.', fix: 'Decidere la parola sul testo stampato: «altrui» oppure «anche tuo», come nel regolamento.', plancia: '1 segnalino scende.' },
  prepotente: { v: 'rivedi', dati: 'Sempre giocabile · lift −0,37 (il più basso)', why: 'Riduce a 1 i carisma degli altri su una figura, ma vale solo se sei già in vantaggio su quella figura. È difensivo e arriva tardi.', fix: 'Da provare: i carisma altrui valgono la metà (arrotondata per difetto), oppure vale per tutte le figure per un turno.', plancia: 'Un segnalino figura accanto alla sede.' },
  confondi: { v: 'rivedi', dati: 'Sempre giocabile · lift −0,17', why: 'Idea bella e con la nuova plancia è facilissima da fare: cambi la carta nella sede. Nei dati però vale poco e il punto extra è piccolo.', fix: 'Tenerla, ma provarla con il bonus a 2 punti.', plancia: 'Cambi la carta nella sede, i segnalini non si muovono.' },
  imitazione: { v: 'problema', dati: 'Non fa nulla il 65% delle volte · lift −0,28', why: 'Copia un effetto dagli scarti degli altri: all\'inizio sono vuoti e anche dopo spesso non c\'è nulla di copiabile. Quasi sempre è una carta sprecata.', fix: 'Permettere di copiare anche gli scarti propri, oppure «l\'ultimo effetto giocato da chiunque».', plancia: 'Dipende dall\'effetto copiato.' }
};
const CARV = (k, v) => (v === 1 ? { v: 'ok', t: 'Carta di riempimento: poco valore, ma serve per l\'identità e per non scoprirsi.' } : v === 5 ? { v: 'ok', t: 'La più forte del fuego (lift +0,30).' } : { v: 'ok', t: '' });
const CARISMA_NOTE = {
  r: 'Valori 1–5 regolari: le carte alte si associano a punti migliori (+0,2/+0,36), la 1 è quasi un riempitivo. Nessun problema.',
  g: 'Come il rosso. Il verde fa più punti a molti giocatori perché la sua figura dominante vale 3 e i suoi effetti restano utili in coda.',
  b: 'Come il rosso. Il nome della carisma 3 («Un libro aperto sulle ginocchia») è ancora da decidere.',
  n: 'Come gli altri. Il nero è l\'identità più rischiosa (−1/−2 sulla sua figura): le sue carisma sono soprattutto una copertura.'
};
const FIGNOTE = 'Le 12 figure funzionano e hanno ritratti riconoscibili. Dentro lo stesso colore sono identiche per le regole: il nome e il volto non cambiano nulla (punto aperto già annotato nel regolamento). Le figure nere restano senza offerte più del 40% delle volte, ed è voluto: sono la trappola del gioco.';

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('errore pagina:', e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.goto('file://' + path.join(ROOT, 'fuego.html'));
  await page.waitForFunction(() => typeof cardHTML === 'function' && typeof EFFL === 'object');
  await page.evaluate(({ EFFV, CARISMA_NOTE, FIGNOTE }) => {
    const css = `
      @page{size:A4;margin:0}
      html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{padding:0!important}#app{display:none}
      .pg{position:relative;width:210mm;height:297mm;overflow:hidden;page-break-after:always;break-after:page;background:#fff;padding:8mm 12mm 7mm;box-sizing:border-box;font:400 8.5pt/1.3 system-ui,sans-serif;color:#1d2230;display:flex;flex-direction:column;gap:2.4mm}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .hd{display:flex;align-items:center;gap:4mm;border-bottom:.6mm solid var(--c);padding-bottom:2.2mm}
      .hd svg{width:10mm;height:10mm;fill:var(--c);--face:#fff}
      .hd h1{margin:0;font:800 21pt/1 var(--disp);color:var(--c);letter-spacing:.02em}
      .hd p{margin:0 0 0 auto;font-size:8.6pt;color:#5a6275;max-width:92mm;text-align:right}
      h2{margin:0;font:700 10.5pt var(--disp)}
      .car{display:grid;grid-template-columns:repeat(5,1fr);gap:2.5mm}
      .car .it{display:flex;flex-direction:column;align-items:center;gap:.8mm;text-align:center;font-size:7.4pt}
      .car .card{--cw:16mm;box-shadow:none;border:.2mm solid #999}
      .car b{font-weight:700}.car span{color:#5a6275}
      .note{font-size:8.6pt;color:#3b4254;margin:0}
      .row{display:grid;grid-template-columns:24mm 1fr;gap:3.5mm;align-items:start;border-top:.25mm solid #dde0e7;padding-top:2mm}
      .row .card{--cw:24mm;box-shadow:none;border:.2mm solid #999}
      .row h3{margin:0;font:800 11pt/1.15 var(--disp);color:var(--c);display:inline}
      .tt{display:flex;align-items:center;gap:2.5mm;margin-bottom:.6mm}
      .badge{font:800 7.6pt/1 system-ui;letter-spacing:.06em;text-transform:uppercase;border-radius:3mm;padding:1.1mm 2.4mm;color:#fff;white-space:nowrap}
      .b-ok{background:#1f8a4c}.b-rivedi{background:#d98a00}.b-problema{background:#c1301f}
      .row p{margin:0 0 .6mm}
      .row .ef{color:#1d2230}
      .row .dt{color:#5a6275;font-size:7.9pt}
      .row .fx{font-weight:600}
      .row .pln{font-size:7.9pt;color:#5a6275}
      .cap{position:absolute;left:0;right:0;bottom:4mm;text-align:center;font:500 7.6pt system-ui;color:#888}
      .sum{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin:1mm 0}
      .sum div{border-radius:2mm;padding:3mm;color:#fff;text-align:center}
      .sum b{display:block;font:800 22pt/1.1 var(--disp)}
      ul.pr{margin:0;padding-left:5mm}ul.pr li{margin:0 0 1.6mm}
      .figs{display:grid;grid-template-columns:repeat(6,1fr);gap:3mm}
      .figs .it{display:flex;flex-direction:column;align-items:center;gap:1mm;font-size:8pt;text-align:center}
      .figs .fig .card.fgc{--cw:27mm;box-shadow:none;border:.2mm solid #999}.figs .fig{display:block}
    `;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const hires = h => h.replace(/src="img\/([^"\/]+)\.jpg"/g, 'src="img/hires/$1.jpg"');
    const COL = { r: '#c1301f', g: '#12864a', b: '#2562d4', n: '#1d1f29' };
    const BL = { ok: 'OK', rivedi: 'Da rivedere', problema: 'Problema' };
    const badge = v => `<span class="badge b-${v}">${BL[v]}</span>`;
    const fl = k => `<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#fl-${k}"/></svg>`;
    let cnt = { ok: 0, rivedi: 0, problema: 0 };
    ORDER.forEach(k => EFFKEYS[k].forEach(e => { cnt[EFFV[eff(k + e)].v]++; }));
    const total = ORDER.length + 2; let n = 1;
    const sum = `<section class="pg" style="--c:#1d2230"><div class="hd"><h1>Valutazione delle carte</h1><p>48 carte: 20 carisma, 16 effetti, 12 figure. Giudizio carta per carta.</p></div>
      <p class="note">Il giudizio nasce da tre cose: come funziona la carta, la simulazione del 5/12 (4 giocatori, regole v0.5 prima del bonus colore, bot «normale») e l'effetto sulla nuova plancia. Il «lift» sono i punti per round che una carta si associa a chi la ha in mano, a parità di identità. Un effetto parte svantaggiato rispetto a un carisma alto, quindi conta il confronto tra gli effetti, non il segno. I bot non leggono le informazioni, quindi alcuni dati vanno confermati con persone vere.</p>
      <div class="sum"><div style="background:#1f8a4c"><b>${20 + 12 + cnt.ok}</b>OK</div><div style="background:#d98a00"><b>${cnt.rivedi}</b>Da rivedere</div><div style="background:#c1301f"><b>${cnt.problema}</b>Problema</div></div>
      <h2>Cosa farei per prima</h2>
      <ul class="pr">
        <li><b>Sta sera calcetto e Battuta riciclata.</b> Sono le due carte che spesso non fanno nulla (37% e 65%). Vanno corrette prima di tutto.</li>
        <li><b>Testi stampati diversi dal regolamento.</b> Ritorno di fiamma (ha il testo di Metterci una pezza), Strada spianata («in questo turno» invece di «a fine round») e Sgambetto («altrui» o «anche tuo»).</li>
        <li><b>Un gruppo di effetti deboli.</b> Prepotente, Al centro dell'attenzione, Re della serata, Flirt spinto e Premuroso hanno il lift più basso. Per ognuno trovi una proposta da provare.</li>
        <li><b>Carte che pesano sulla nuova plancia.</b> Rubare la scena (4 segnalini), Sta sera calcetto (fino a 3) e Re della serata (un passo per ogni tuo segnalino): conviene semplificarle.</li>
        <li><b>Da non toccare.</b> Prendimi due birre, Sgambetto e Strada spianata funzionano. Leggi la stanza va giudicata dal vivo.</li>
      </ul>
      <h2>Quanto sono sicuro</h2>
      <p class="note">I giudizi sui carisma e sulle figure sono solidi: dipendono da regole che non cambiano. Quelli sugli effetti sono indicativi: sono basati su una simulazione con i bot e su regole precedenti. Se vuoi, rifaccio la simulazione sulle regole attuali, solo a 4 giocatori, in circa 3 minuti.</p>
      <div class="cap">Fuego · valutazione delle carte 1/${total}</div></section>`;
    const pages = ORDER.map(k => {
      const car = [1, 2, 3, 4, 5].map(v => k + v).map(c => {
        const v = val(c);
        const t = v === 1 ? 'Riempimento' : v === 5 ? 'La più forte' : 'Nella norma';
        const nm = c === 'b3' ? ' · nome da decidere' : '';
        return `<div class="it">${cardHTML(c, { full: true })}<b>${esc(cardName(c))}</b><span>Carisma ${v} · ${t}${nm}</span>${badge('ok')}</div>`;
      }).join('');
      const effs = EFFKEYS[k].map(e => k + e).map(c => {
        const d = EFFV[eff(c)];
        return `<div class="row">${cardHTML(c, { full: true })}<div>
          <div class="tt"><h3>${esc(cardName(c))}</h3>${badge(d.v)}</div>
          <p class="ef">${esc(EFFL[eff(c)] || '')}</p>
          <p>${esc(d.why)}</p>
          ${d.fix ? `<p class="fx">Proposta: ${esc(d.fix)}</p>` : ''}
          <p class="dt">${esc(d.dati)} · Sulla plancia: ${esc(d.plancia)}</p></div></div>`;
      }).join('');
      return `<section class="pg" style="--c:${COL[k]}"><div class="hd">${fl(k)}<h1>${FU[k].name}</h1><p>${CARISMA_NOTE[k]}</p></div>
        <h2>Carisma</h2><div class="car">${car}</div><h2>Effetti</h2>${effs}
        <div class="cap">Fuego · valutazione delle carte ${++n}/${total}</div></section>`;
    });
    const figs = FIGS.map(f => { const k = figCol(f); return `<div class="it f-${k}"><div class="fig f-${k}">${figCardHTML(f, 0)}</div><span>${FIGART[f] ? esc(FIGART[f]) + ' · ' : ''}${FU[k].name}</span>${badge('ok')}</div>`; }).join('');
    pages.push(`<section class="pg" style="--c:#1d2230"><div class="hd"><h1>Figure</h1><p>12 carte, 3 per fuego.</p></div>
      <div class="figs">${figs}</div>
      <p class="note">${FIGNOTE}</p>
      <h2>Formato quadrato</h2>
      <p class="note">Se passi alle figure quadrate (circa 38 mm) per la plancia, queste 12 illustrazioni vanno ridisegnate a mezzo busto. I ritagli di prova funzionano, ma non hanno ancora cornice e bordo pensati per il quadrato.</p>
      <div class="cap">Fuego · valutazione delle carte ${++n}/${total}</div></section>`);
    const wrap = document.createElement('div'); wrap.id = 'print'; wrap.innerHTML = hires([sum, ...pages].join(''));
    document.body.append(wrap);
  }, { EFFV, CARISMA_NOTE, FIGNOTE });
  await page.emulateMedia({ media: 'print' });
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
  const over = await page.evaluate(() => [...document.querySelectorAll('.pg')].map((p, i) => { const r = p.getBoundingClientRect(); let w = 0; p.querySelectorAll(':scope > *:not(.cap)').forEach(e => { w = Math.max(w, e.getBoundingClientRect().bottom - (r.bottom - 9 * 96 / 25.4)); }); return w > 0 ? `pagina ${i + 1}: eccede di ${(w / (96 / 25.4)).toFixed(1)} mm` : null; }).filter(Boolean));
  if (over.length) console.warn('ATTENZIONE:', over.join('; '));
  await page.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  await browser.close();
  console.log('PDF scritto in', OUT);
})().catch(e => { console.error(e); process.exit(1); });
