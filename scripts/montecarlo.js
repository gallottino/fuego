#!/usr/bin/env node
// Simulazione Monte Carlo del bilanciamento di Fuego.
// Fa giocare migliaia di partite complete con il motore di fuego.html e i bot, raccoglie statistiche
// e scrive un report in Markdown. Esempi:
//   node scripts/montecarlo.js --games 4000 --players 2,3,4,5,6
//   node scripts/montecarlo.js --games 1500 --players 4,6 --policy mix --label robustezza
//   node scripts/montecarlo.js --games 3000 --players 4 --rules strada=2 --label strada2
//   node scripts/montecarlo.js --games 3000 --players 4 --score r.g=3,n.n=-2 --label varianti
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ROOT = path.join(__dirname, '..');
function loadEngine() {
  const html = fs.readFileSync(path.join(ROOT, 'fuego.html'), 'utf8');
  const m = html.match(/\/\*ENGINE-START\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
  return new Function(m[1] + '; return {newState,apply,actor,packIdx,botChoose,botPick,legalMoves,mulberry32,hashStr,RULES,BOT,SCORE,DECK,EFF,EFFKEYS,CAR,col,isCar,eff,val,figCol,ORDER,FU};')();
}

/* ------------------------------ stili di gioco ------------------------------ */
const POLICIES = (E) => ({
  normale: E.BOT,
  aggressivo: { ...E.BOT, opp: 1.0, reveal: 0.05 },
  prudente: { ...E.BOT, opp: 0.2, reveal: 0.25 },
  caso: null
});

/* ------------------------------ aggregazione ------------------------------ */
const acc = (o, k) => (o[k] ??= { n: 0, sum: 0, sq: 0 });
function add(a, x) { a.n++; a.sum += x; a.sq += x * x; }
function merge(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (typeof v === 'number') dst[k] = (dst[k] || 0) + v;
    else if (Array.isArray(v)) { dst[k] ??= v.map(() => 0); v.forEach((x, i) => { dst[k][i] += x; }); }
    else if (v && typeof v === 'object') { dst[k] ??= {}; merge(dst[k], v); }
  }
  return dst;
}

/* ------------------------------ una partita ------------------------------ */
function runGame(E, cfg, N, idx, agg) {
  const seed = `${cfg.label}:${N}:${idx}`;
  const rng = E.mulberry32(E.hashStr(seed + ':sim'));
  const pols = POLICIES(E);
  const kinds = Array.from({ length: N }, () => cfg.policy === 'mix' ? ['normale', 'aggressivo', 'prudente'][Math.floor(rng() * 3)] : cfg.policy);
  const s = E.newState({ order: Array.from({ length: N }, (_, i) => 'u' + i), seed });
  const A = (agg[N] ??= {});
  A.games = (A.games || 0) + 1;
  let lastEv = null, hand0 = null, guard = 0, done = 0;
  const idRounds = [];
  const botRng = (pi) => E.mulberry32(E.hashStr(seed + ':b:' + s.r + ':' + s.step + ':' + s.t + ':' + pi + ':' + (s.pending ? s.pending.type + (s.pending.pick || '') : '')));
  const cards = (A.cards ??= {});
  const drain = () => {
    const ev = s.events; let i = ev.length - 1; const fresh = [];
    while (i >= 0 && ev[i] !== lastEv) { fresh.push(ev[i]); i--; }
    if (ev.length) lastEv = ev[ev.length - 1];
    fresh.reverse().forEach(e => {
      if (e.e === 'eff') (cards[e.c] ??= {}).played = ((cards[e.c] || {}).played || 0) + 1;
      else if (e.e === 'reff') (cards[e.c] ??= {}).replayed = ((cards[e.c] || {}).replayed || 0) + 1;
      else if (e.e === 'noeff') (cards[e.c] ??= {}).noeff = ((cards[e.c] || {}).noeff || 0) + 1;
    });
  };
  while (s.phase !== 'end' && guard++ < 30000) {
    if (s.phase === 'draft') {
      for (let pi = 0; pi < N; pi++) {
        if (s.picks[pi] !== undefined) continue;
        const pk = s.packs[E.packIdx(s, pi)];
        const c = pols[kinds[pi]] ? E.botPick(s, pi, botRng(pi)) : pk[Math.floor(rng() * pk.length)];
        E.apply(s, { k: 'pick', pi, c });
      }
      if (s.phase === 'play' && s.t === 0) hand0 = s.hands.map(h => h.slice());
    } else if (s.phase === 'play') {
      const pi = s.pending ? s.pending.pi : E.actor(s);
      let a;
      if (pols[kinds[pi]]) a = E.botChoose(s, pi, botRng(pi), pols[kinds[pi]]);
      else { const mv = E.legalMoves(s); a = mv[Math.floor(rng() * mv.length)]; }
      if (!a) { A.stuck = (A.stuck || 0) + 1; return; }
      E.apply(s, a); drain();
      if (s.phase !== 'play') { collectRound(E, s, N, A, hand0); if (s.result) idRounds.push(s.result.ident.slice()); }
    } else if (s.phase === 'summary') { E.apply(s, { k: 'next' }); lastEv = null; }
  }
  if (s.phase !== 'end') { A.stuck = (A.stuck || 0) + 1; return; }
  // classifica finale: vittoria condivisa in caso di parita' (punti, poi figure prese)
  const best = s.order.map((_, i) => i).filter(i => s.scores[i] === Math.max(...s.scores));
  const top = best.filter(i => s.won[i] === Math.max(...best.map(j => s.won[j])));
  const seat = (A.seat ??= {});
  for (let i = 0; i < N; i++) {
    add(acc(seat, 's' + i), s.scores[i]);
    seat['w' + i] = (seat['w' + i] || 0) + (top.includes(i) ? 1 / top.length : 0);
  }
  // vittoria di partita per identita' ricevuta in un round (credito condiviso in caso di pareggio)
  const gw = (A.gw ??= {});
  for (const ids of idRounds) ids.forEach((k, i) => { const g = (gw[k] ??= { n: 0, w: 0 }); g.n++; g.w += top.includes(i) ? 1 / top.length : 0; });
  A.fullTies = (A.fullTies || 0) + (top.length > 1 ? 1 : 0);
  add(acc(A, 'margin'), Math.max(...s.scores) - [...s.scores].sort((a, b) => b - a)[1]);
  add(acc(A, 'total'), s.scores.reduce((a, b) => a + b, 0));
}
function collectRound(E, s, N, A, hand0) {
  const r = s.result; if (!r) return;
  const ident = (A.ident ??= {}), identTot = (A.identTot ??= {}), cardsI = (A.cardIdent ??= {}), cards = (A.cards ??= {}), figs = (A.figs ??= {});
  A.rounds = (A.rounds || 0) + 1;
  for (let i = 0; i < N; i++) {
    const k = r.ident[i], g = r.gain[i];
    add(acc(ident, k), g); add(acc(identTot, k), g);
    ident[k].zero = (ident[k].zero || 0) + (r.res.some(x => x.winner === i) ? 0 : 1);
    // vittoria del round: il punteggio piu' alto del round, condivisa in caso di pareggio
    const bestG = Math.max(...r.gain), nb = r.gain.filter(x => x === bestG).length;
    ident[k].rw = (ident[k].rw || 0) + (g === bestG ? 1 / nb : 0);
    (hand0 ? hand0[i] : []).forEach(c => {
      add(acc(cardsI, c + '|' + k), g);
      const cc = (cards[c] ??= {}); cc.held = (cc.held || 0) + 1;
      add(acc(cards, c + '#g'), g);
    });
  }
  r.res.forEach(x => {
    const fc = E.figCol(x.f), F = (figs[fc] ??= {});
    F.n = (F.n || 0) + 1;
    if (x.winner >= 0) { F.won = (F.won || 0) + 1; F.pts = (F.pts || 0) + x.pts; }
    else if (x.tie) F.tie = (F.tie || 0) + 1; else F.none = (F.none || 0) + 1;
  });
}

/* ------------------------------ principale / worker ------------------------------ */
function parseArgs(argv) {
  const o = { games: 2000, players: [2, 3, 4, 5, 6], policy: 'normale', label: 'base', rules: {}, score: {}, workers: Math.max(1, os.cpus().length), out: path.join(ROOT, 'sim') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = argv[i + 1];
    if (a === '--games') { o.games = +v; i++; }
    else if (a === '--players') { o.players = v.split(',').map(Number); i++; }
    else if (a === '--policy') { o.policy = v; i++; }
    else if (a === '--label') { o.label = v; i++; }
    else if (a === '--workers') { o.workers = +v; i++; }
    else if (a === '--out') { o.out = v; i++; }
    else if (a === '--rules') { v.split(',').forEach(p => { const [k, x] = p.split('='); o.rules[k] = +x; }); i++; }
    else if (a === '--score') { v.split(',').forEach(p => { const [k, x] = p.split('='); o.score[k] = +x; }); i++; }
  }
  return o;
}
function setup(E, cfg) {
  Object.assign(E.RULES, cfg.rules);
  for (const [k, x] of Object.entries(cfg.score)) { const [a, b] = k.split('.'); E.SCORE[a][b] = x; }
}

if (!isMainThread) {
  const E = loadEngine(); setup(E, workerData.cfg);
  parentPort.on('message', t => {
    if (t === 'stop') process.exit(0);
    const agg = {};
    for (let i = t.from; i < t.to; i++) runGame(E, workerData.cfg, t.N, i, agg);
    parentPort.postMessage({ agg, n: t.to - t.from, N: t.N });
  });
} else {
  main();
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  const E = loadEngine(); setup(E, cfg);
  const CH = 100, tasks = [];
  for (const N of cfg.players) for (let f = 0; f < cfg.games; f += CH) tasks.push({ N, from: f, to: Math.min(cfg.games, f + CH) });
  const agg = {}; let doneGames = 0; const total = cfg.players.length * cfg.games; const t0 = Date.now();
  await new Promise(resolve => {
    let active = 0;
    const workers = [];
    const next = w => { const t = tasks.shift(); if (!t) { w.postMessage('stop'); return; } w.postMessage(t); };
    for (let i = 0; i < cfg.workers; i++) {
      const w = new Worker(__filename, { workerData: { cfg } }); workers.push(w); active++;
      w.on('message', m => {
        merge(agg, m.agg); doneGames += m.n;
        process.stderr.write(`\r${doneGames}/${total} partite · ${((Date.now() - t0) / 1000).toFixed(0)} s   `);
        next(w);
      });
      w.on('exit', () => { if (--active === 0) resolve(); });
      next(w);
    }
  });
  process.stderr.write('\n');
  fs.mkdirSync(cfg.out, { recursive: true });
  const stem = path.join(cfg.out, `montecarlo-${cfg.label}`);
  fs.writeFileSync(stem + '.json', JSON.stringify({ cfg, agg }, null, 1));
  const md = report(E, cfg, agg, (Date.now() - t0) / 1000);
  fs.writeFileSync(stem + '.md', md);
  console.log(md);
  console.log(`\nDati: ${stem}.json\nReport: ${stem}.md`);
}

/* ------------------------------ report ------------------------------ */
const mean = a => a.n ? a.sum / a.n : 0;
const varOf = a => a.n > 1 ? Math.max(0, (a.sq - a.sum * a.sum / a.n) / (a.n - 1)) : 0;
const se = a => a.n ? Math.sqrt(varOf(a) / a.n) : 0;
const pct = x => (100 * x).toFixed(1) + '%';
const f1 = x => (x >= 0 ? '+' : '') + x.toFixed(2);
function sub(t, w) { return { n: t.n - w.n, sum: t.sum - w.sum, sq: t.sq - w.sq }; }

function report(E, cfg, agg, secs) {
  const L = [];
  const NAMES = { r: 'Rosso', g: 'Verde', b: 'Blu', n: 'Nero', x: 'Senza fuego' };
  const out = s => L.push(s);
  out(`# Bilanciamento di Fuego — simulazione Monte Carlo (${cfg.label})`);
  out('');
  const games = Object.values(agg).reduce((a, x) => a + (x.games || 0), 0);
  out(`- Partite simulate: **${games}** (${cfg.games} per ogni numero di giocatori: ${cfg.players.join(', ')}), stile dei bot: **${cfg.policy}**, tempo ${secs.toFixed(0)} s.`);
  if (Object.keys(cfg.rules).length) out(`- Regole modificate: ${JSON.stringify(cfg.rules)}`);
  if (Object.keys(cfg.score).length) out(`- Tabella punteggio modificata: ${JSON.stringify(cfg.score)}`);
  const stuck = Object.values(agg).reduce((a, x) => a + (x.stuck || 0), 0);
  out(`- Partite bloccate o anomale: **${stuck}**`);
  out('');
  const flags = [];

  out('## 1. Posizione al tavolo');
  out('');
  out('Quota di vittoria per posizione (la prima posizione inizia il primo round). Con parità i giocatori condividono la vittoria. Atteso: 1/N.');
  out('');
  for (const N of cfg.players) {
    const A = agg[N]; if (!A) continue;
    const g = A.games, exp = 1 / N, seatRow = [], scoreRow = [];
    for (let i = 0; i < N; i++) {
      const p = (A.seat['w' + i] || 0) / g, s = Math.sqrt(p * (1 - p) / g);
      seatRow.push(`${pct(p)} ±${(100 * 1.96 * s).toFixed(1)}`); scoreRow.push(mean(A.seat['s' + i]).toFixed(1));
      if (Math.abs(p - exp) > 3 * s && Math.abs(p - exp) > 0.015) flags.push(`${N} giocatori: la posizione ${i + 1} vince il ${pct(p)} (atteso ${pct(exp)})`);
    }
    out(`**${N} giocatori** (${g} partite): vittorie ${seatRow.join(' · ')}`);
    out(`punti medi per posizione: ${scoreRow.join(' · ')} · pareggi totali ${pct((A.fullTies || 0) / g)} · scarto medio tra primo e secondo ${mean(A.margin).toFixed(1)} pt · punti totali a partita ${mean(A.total).toFixed(1)}`);
    out('');
  }

  out('## 2. Identità segreta');
  out('');
  out('Punti medi guadagnati per round da chi ha quell\'identità, quanto spesso capita e quanto spesso chi la ha chiude il round senza figure.');
  out('');
  for (const N of cfg.players) {
    const A = agg[N]; if (!A || !A.ident) continue;
    const tot = ['r', 'g', 'b', 'n', 'x'].reduce((a, k) => a + ((A.ident[k] || { n: 0 }).n), 0);
    const all = { n: 0, sum: 0, sq: 0 }; ['r', 'g', 'b', 'n', 'x'].forEach(k => { const a = A.ident[k]; if (a) { all.n += a.n; all.sum += a.sum; all.sq += a.sq; } });
    out(`**${N} giocatori**`);
    out('');
    out('| Identità | Frequenza | Punti/round | ± (95%) | Senza figure |');
    out('|---|---|---|---|---|');
    for (const k of ['r', 'g', 'b', 'n', 'x']) {
      const a = A.ident[k]; if (!a) continue;
      const z = (mean(a) - mean(all)) / Math.sqrt(se(a) ** 2 + 1e-9);
      out(`| ${NAMES[k]} | ${pct(a.n / tot)} | ${mean(a).toFixed(2)} | ${(1.96 * se(a)).toFixed(2)} | ${pct((a.zero || 0) / a.n)} |`);
      if (Math.abs(z) > 3 && Math.abs(mean(a) - mean(all)) > 0.15) flags.push(`${N} giocatori: l'identità ${NAMES[k]} fa ${mean(a).toFixed(2)} pt/round contro una media di ${mean(all).toFixed(2)}`);
    }
    out('');
  }

  out('## 3. Figure');
  out('');
  out('| Giocatori | Figura | Prese da qualcuno | Pareggio | Nessuna offerta | Punti medi quando presa |');
  out('|---|---|---|---|---|---|');
  for (const N of cfg.players) {
    const F = (agg[N] || {}).figs || {};
    for (const k of ['r', 'g', 'b', 'n']) {
      const f = F[k]; if (!f) continue;
      out(`| ${N} | ${NAMES[k]} | ${pct((f.won || 0) / f.n)} | ${pct((f.tie || 0) / f.n)} | ${pct((f.none || 0) / f.n)} | ${f.won ? (f.pts / f.won).toFixed(2) : '-'} |`);
    }
  }
  out('');

  out('## 4. Carte');
  out('');
  out('Per ogni carta: quanto spesso ci si ritrova in mano a inizio round (ogni carta in mano viene poi giocata), quante volte un effetto giocato non ha bersagli, e di quanto cambiano i punti del round per chi la ha in mano ("lift", a parità di identità, ±95%). Un lift positivo indica una carta che si associa a risultati migliori; non è una prova di causa, perché il bot può usarla bene o male.');
  out('');
  for (const N of cfg.players) {
    const A = agg[N]; if (!A || !A.cards) continue;
    const rounds = A.rounds * N;
    out(`**${N} giocatori**`);
    out('');
    out('| Carta | Fuego | In mano | Senza bersaglio | Lift (pt/round) |');
    out('|---|---|---|---|---|');
    const rows = [];
    for (const c of E.DECK) {
      const cc = A.cards[c] || {}, g = A.cards[c + '#g'] || { n: 0, sum: 0, sq: 0 };
      let num = 0, den = 0, varNum = 0;
      for (const k of ['r', 'g', 'b', 'n', 'x']) {
        const w = (A.cardIdent || {})[c + '|' + k], t = (A.identTot || {})[k]; if (!w || !t || w.n < 30) continue;
        const wo = sub(t, w); if (wo.n < 30) continue;
        const d = mean(w) - mean(wo), v = varOf(w) / w.n + varOf(wo) / wo.n;
        num += w.n * d; den += w.n; varNum += w.n * w.n * v;
      }
      const lift = den ? num / den : 0, lse = den ? Math.sqrt(varNum) / den : 0;
      const isE = !E.isCar(c);
      rows.push({ c, lift, lse, held: (cc.held || 0) / rounds, played: cc.played, replayed: cc.replayed, noeff: cc.noeff, isE });
    }
    for (const r of rows) {
      const name = r.isE ? E.EFF[E.eff(r.c)].n : `${E.CAR[E.col(r.c)][E.val(r.c) - 1]} (${E.val(r.c)})`;
            const noRate = r.isE && r.played ? (r.noeff || 0) / (r.played + (r.replayed || 0)) : null;
      out(`| ${name} | ${NAMES[r.c[0]]} | ${pct(r.held)} | ${r.isE ? pct(noRate || 0) : '-'} | ${f1(r.lift)} ±${(1.96 * r.lse).toFixed(2)} |`);
      if (Math.abs(r.lift) > 3 * r.lse && Math.abs(r.lift) > 0.2) flags.push(`${N} giocatori: «${name}» ha lift ${f1(r.lift)} pt/round`);
      if (r.isE && noRate !== null && noRate > 0.3) flags.push(`${N} giocatori: «${name}» non ha bersagli nel ${pct(noRate)} dei casi`);
    }
    out('');
  }

  out('## 5. Segnalazioni');
  out('');
  if (!flags.length) out('Nessuna anomalia oltre le soglie (differenza significativa a 3 errori standard e almeno 1,5 punti percentuali o 0,15-0,2 pt/round).');
  else flags.forEach(f => out('- ' + f));
  out('');
  return L.join('\n');
}
