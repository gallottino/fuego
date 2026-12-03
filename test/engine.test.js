// Gioca migliaia di partite casuali (2-6 giocatori) con il motore contenuto in fuego.html
// e controlla che finiscano sempre, con le mani vuote e il numero giusto di round.
'use strict';
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'fuego.html'), 'utf8');
const m = html.match(/\/\*ENGINE-START\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
if (!m) { console.error('Motore non trovato in fuego.html'); process.exit(1); }
const E = new Function(m[1] + '; return {newState,apply,actor,packIdx,num,isCar};')();
const { newState, apply, actor, packIdx, num, isCar } = E;
const rnd = n => Math.floor(Math.random() * n);

function bot(s) {
  const p = s.pending, pi = p ? p.pi : actor(s), hand = s.hands[pi], bids = [], opts = [];
  s.offers.forEach((o, fi) => o.forEach(b => bids.push({ c: b.c, fi, o: b.o })));
  if (!p || p.type === 'e10b') hand.forEach(c => { if (isCar(c)) for (let fi = 0; fi < s.N; fi++) opts.push({ k: 'play', pi, c, fi }); else opts.push({ k: 'play', pi, c }); });
  else if (p.type === 'e6' || p.type === 'e8') bids.forEach(b => opts.push({ k: 't', pi, c: b.c }));
  else if (p.type === 'e7') bids.forEach(b => { for (let fi = 0; fi < s.N; fi++) if (fi !== b.fi) opts.push({ k: 't', pi, c: b.c, fi }); });
  else if (p.type === 'e10a') bids.filter(b => b.o === pi).forEach(b => opts.push({ k: 't', pi, c: b.c }));
  else if (p.type === 'e9') s.area[pi].forEach(c => { if (num(c) === 9) return; if (isCar(c)) for (let fi = 0; fi < s.N; fi++) opts.push({ k: 't', pi, c, fi }); else opts.push({ k: 't', pi, c }); });
  return opts[rnd(opts.length)];
}

let bad = 0;
const GAMES = +process.env.GAMES || 2000;
for (let g = 0; g < GAMES; g++) {
  const N = 2 + rnd(5), order = Array.from({ length: N }, (_, i) => 'u' + i);
  const s = newState({ order, seed: 'seed' + g });
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 20000) {
    if (s.phase === 'draft') for (let pi = 0; pi < N; pi++) { const pk = s.packs[packIdx(s, pi)]; apply(s, { k: 'pick', pi, c: pk[rnd(pk.length)] }); }
    else if (s.phase === 'play') { const a = bot(s); if (!a) { bad++; console.log('nessuna mossa', N, JSON.stringify(s.pending)); break; } apply(s, a); }
    else if (s.phase === 'summary') apply(s, { k: 'next' });
  }
  if (s.phase !== 'end' || s.hands.some(h => h.length) || s.history.length !== s.R) { bad++; console.log('partita anomala', g, N, s.phase); }
}
console.log(bad ? `FALLITO: ${bad} problemi` : `OK: ${GAMES} partite complete`);
process.exit(bad ? 1 : 0);
