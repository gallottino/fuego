// Gioca migliaia di partite casuali (2-6 giocatori) con il motore contenuto in fuego.html
// e controlla che finiscano sempre, con le mani vuote, 5 turni a testa e il numero giusto di round.
'use strict';
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'fuego.html'), 'utf8');
const m = html.match(/\/\*ENGINE-START\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
if (!m) { console.error('Motore non trovato in fuego.html'); process.exit(1); }
const E = new Function(m[1] + '; return {newState,apply,actor,packIdx,isCar,eff,DECK,EFFKEYS,EFF,CAR,findBid,canAdd,hasOpp,copiable,legalMoves,botChoose,botPick,mulberry32,hashStr};')();
const { newState, apply, actor, packIdx, isCar, eff, DECK, EFFKEYS, EFF, CAR, findBid, canAdd, hasOpp, copiable, legalMoves, botChoose, botPick, mulberry32, hashStr } = E;
const rnd = n => Math.floor(Math.random() * n);

/* --- il mazzo: 36 carte, 9 per fuego, 5 carisma e 4 effetti diversi per fuego --- */
function checkDeck() {
  let bad = 0;
  if (DECK.length !== 36 || new Set(DECK).size !== 36) { bad++; console.log('mazzo errato', DECK.length); }
  for (const c of ['r', 'g', 'b', 'n']) {
    const mine = DECK.filter(x => x[0] === c);
    if (mine.length !== 9 || mine.filter(isCar).length !== 5 || mine.filter(x => !isCar(x)).length !== 4) { bad++; console.log('fuego errato', c); }
    if (CAR[c].length !== 5) { bad++; console.log('nomi carisma', c); }
    EFFKEYS[c].forEach(k => { if (!EFF[k]) { bad++; console.log('effetto senza dati', k); } });
  }
  const all = Object.values(EFFKEYS).flat();
  if (new Set(all).size !== 16) { bad++; console.log('gli effetti non sono 16 diversi'); }
  return bad;
}

function bot(s) {
  const p = s.pending, pi = p ? p.pi : actor(s), hand = s.hands[pi], opts = [];
  const bids = []; s.offers.forEach((o, fi) => o.forEach(b => bids.push({ c: b.c, fi, o: b.o, b })));
  const t = x => opts.push({ k: 't', pi, ...x });
  if (!p || p.type === 'pezza2') {
    hand.forEach(c => { if (isCar(c)) { for (let fi = 0; fi < s.N; fi++) if (canAdd(s, pi, fi)) opts.push({ k: 'play', pi, c, fi }); } else opts.push({ k: 'play', pi, c }); });
    return opts[rnd(opts.length)];
  }
  switch (p.type) {
    case 'move':
      bids.filter(x => !x.b.prot && (p.own ? x.o === pi : x.o !== pi)).forEach(x => { for (let fi = 0; fi < s.N; fi++) if (fi !== x.fi && canAdd(s, pi, fi)) t({ c: x.c, fi }); });
      break;
    case 'brace': bids.filter(x => x.b.m === 1).forEach(x => t({ c: x.c })); break;
    case 'brucia':
      if (!p.pick) bids.filter(x => x.o === pi && !x.b.prot).forEach(x => t({ c: x.c }));
      else bids.filter(x => x.o !== pi && !x.b.prot && !p.opp.includes(x.c)).forEach(x => t({ c: x.c }));
      break;
    case 'rubare':
      if (!p.pick) bids.filter(x => x.o === pi && !x.b.prot && hasOpp(s, pi, x.fi)).forEach(x => t({ c: x.c }));
      else bids.filter(x => x.fi === p.fi && x.o !== pi && !x.b.prot).forEach(x => t({ c: x.c }));
      break;
    case 'ritorno':
      s.area[pi].filter(c => eff(c) !== 'ritorno').forEach(c => { if (isCar(c)) { for (let fi = 0; fi < s.N; fi++) if (canAdd(s, pi, fi)) t({ c, fi }); } else t({ c }); });
      break;
    case 'pezza1': case 'centro': bids.filter(x => x.o === pi && !x.b.prot).forEach(x => t({ c: x.c })); break;
    case 'leggi': for (let o = 0; o < s.N; o++) if (o !== pi) t({ pl: o }); break;
    case 'lontano': for (let fi = 0; fi < s.N; fi++) if (!s.lock[fi]) t({ fi }); break;
    case 'sgambetto': bids.filter(x => !x.b.prot).forEach(x => t({ c: x.c })); break;
    case 'confondi': for (let fi = 0; fi < s.N; fi++) t({ fi }); break;
    case 'imit': s.area.forEach((ar, o) => { if (o !== pi) ar.filter(copiable).forEach(c => t({ c })); }); break;
    case 'prepotente': for (let fi = 0; fi < s.N; fi++) if (!s.prep[fi]) t({ fi }); break;
  }
  return opts[rnd(opts.length)];
}

let bad = checkDeck();
/* --- scenari mirati sulle regole nuove --- */
function mk(N, hands) {
  const s = newState({ order: Array.from({ length: N }, (_, i) => 'u' + i), seed: 'scenario' });
  s.phase = 'play'; s.t = 0; s.first = 0; s.ident = Array(N).fill('x'); s.pending = null;
  s.hands = hands.map(h => h.slice()); s.packs = s.packs.map(() => []);
  return s;
}
function expect(name, cond) { if (!cond) { bad++; console.log('SCENARIO FALLITO:', name); } }
{ // Re della serata: +1 ai propri carisma giocati
  const s = mk(3, [['r1', 'gre'], ['g1'], ['b1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 }); apply(s, { k: 'play', pi: 2, c: 'b1', fi: 2 });
  apply(s, { k: 'play', pi: 0, c: 'gre' });
  expect('re: +1 al carisma proprio', findBid(s, 'r1').b.bon === 1 && findBid(s, 'g1').b.bon === 0);
}
{ // Al centro dell'attenzione protegge da Sgambetto
  const s = mk(2, [['gcentro', 'r2'], ['nsgambetto', 'b1']]);
  apply(s, { k: 'play', pi: 0, c: 'r2', fi: 0 });
  apply(s, { k: 'play', pi: 1, c: 'b1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'gcentro' }); apply(s, { k: 't', pi: 0, c: 'r2' });
  expect('centro: carisma protetto', findBid(s, 'r2').b.prot === true);
  apply(s, { k: 'play', pi: 1, c: 'nsgambetto' }); // nessun carisma non protetto di altri? b1 e' suo: lo puo' scartare, r2 no
  apply(s, { k: 't', pi: 1, c: 'r2' });
  expect('sgambetto non scarta il protetto', !!findBid(s, 'r2'));
}
{ // Lontano da tutti: gli altri non aggiungono carisma sulla figura bloccata
  const s = mk(3, [['blontano', 'r1'], ['g1'], ['b1']]);
  apply(s, { k: 'play', pi: 0, c: 'blontano' }); apply(s, { k: 't', pi: 0, fi: 1 });
  apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  expect('lontano: rifiutato su figura bloccata', !findBid(s, 'g1') && s.t === 1);
  apply(s, { k: 'play', pi: 1, c: 'g1', fi: 0 });
  expect('lontano: ammesso su altra figura', !!findBid(s, 'g1'));
}
{ // Sta sera calcetto: un tuo carisma + fino a due altrui, anche dello stesso giocatore, su figure diverse
  const s = mk(2, [['r1', 'r2', 'rbrucia'], ['g1', 'g2', 'g3']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 0 });
  apply(s, { k: 'play', pi: 0, c: 'r2', fi: 1 }); apply(s, { k: 'play', pi: 1, c: 'g2', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'rbrucia' });
  apply(s, { k: 't', pi: 0, c: 'r1' });
  expect('brucia: dopo il proprio carisma attende il primo avversario', s.pending && s.pending.type === 'brucia' && s.pending.pick === 'r1');
  apply(s, { k: 't', pi: 0, c: 'g1' });
  expect('brucia: attende il secondo avversario', s.pending && s.pending.opp.length === 1);
  apply(s, { k: 't', pi: 0, c: 'g1' }); // la stessa carta due volte non e' ammessa
  expect('brucia: stessa carta rifiutata', s.pending && s.pending.opp.length === 1);
  apply(s, { k: 't', pi: 0, c: 'g2' });
  expect('brucia: scartati tre carisma, resta solo r2', !s.pending && !findBid(s, 'r1') && !findBid(s, 'g1') && !findBid(s, 'g2') && !!findBid(s, 'r2'));
  expect('brucia: le carte vanno negli scarti dei proprietari', s.area[0].includes('r1') && s.area[1].includes('g1') && s.area[1].includes('g2'));
}
{ // con un solo carisma altrui si gioca lo stesso
  const s = mk(2, [['r1', 'rbrucia'], ['g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'rbrucia' }); apply(s, { k: 't', pi: 0, c: 'r1' });
  expect('brucia: con un solo avversario resta in attesa di quello', s.pending && s.pending.type === 'brucia');
  apply(s, { k: 't', pi: 0, c: 'g1' });
  expect('brucia: scartati due carisma e finito', !s.pending && !findBid(s, 'r1') && !findBid(s, 'g1'));
}
{ // senza carisma altrui scarta solo il proprio; senza carisma proprio non fa nulla
  const s = mk(3, [['r1', 'rbrucia'], ['gre'], ['gpremuroso']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'gre' }); apply(s, { k: 'play', pi: 2, c: 'gpremuroso' });
  apply(s, { k: 'play', pi: 0, c: 'rbrucia' }); apply(s, { k: 't', pi: 0, c: 'r1' });
  expect('brucia: senza avversari scarta solo il proprio', !s.pending && !findBid(s, 'r1') && s.area[0].includes('r1'));
  const s2 = mk(2, [['rbrucia'], ['g1']]);
  apply(s2, { k: 'play', pi: 0, c: 'rbrucia' });
  expect('brucia: senza carisma proprio non fa nulla', !s2.pending && s2.t === 1);
}
{ // Prepotente: gli altri carisma sulla figura valgono 2 (segnalino e bonus compresi), i propri no
  const s = mk(2, [['nprepotente', 'r1', 'r2', 'r3', 'r4'], ['g5', 'g4', 'g3', 'g2', 'g1']]);
  s.figs = ['Fn1', 'Fb1'];
  apply(s, { k: 'play', pi: 0, c: 'nprepotente' });
  expect('prepotente: attende la figura', s.pending && s.pending.type === 'prepotente');
  apply(s, { k: 't', pi: 0, fi: 0 });
  expect('prepotente: figura segnata', !s.pending && s.prep[0] && s.prep[0].by === 0);
  const order = [[1, 'g5', 0], [0, 'r1', 0], [1, 'g4', 0], [0, 'r2', 0], [1, 'g3', 0], [0, 'r3', 0], [1, 'g2', 0], [0, 'r4', 0], [1, 'g1', 1]];
  for (const [pi, c, fi] of order) apply(s, { k: 'play', pi, c, fi });
  const r = s.result;
  expect('prepotente: 4 carisma altrui valgono 2 ciascuno, i miei restano 10', r && r.res[0].tot[0] === 10 && r.res[0].tot[1] === 8 && r.res[0].winner === 0 && r.res[0].prep === 0);
  expect('prepotente: l\'altra figura non e\' toccata', r && r.res[1].tot[1] === 1);
}
{ // Prepotente: una figura puo' averne uno solo
  const s = mk(2, [['nprepotente', 'r1'], ['g1']]);
  apply(s, { k: 'play', pi: 0, c: 'nprepotente' }); apply(s, { k: 't', pi: 0, fi: 0 });
  s.pending = { type: 'prepotente', pi: 1, own: false, pick: null, fi: -1, opp: [] };
  apply(s, { k: 't', pi: 1, fi: 0 });
  expect('prepotente: stessa figura rifiutata', s.pending && s.pending.type === 'prepotente' && s.prep[0].by === 0);
}
{ // Battuta riciclata: copia un effetto dagli scarti altrui e lo risolve subito, in un solo turno
  const s = mk(2, [['r1', 'nimitazione'], ['gre', 'g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'gre' });
  apply(s, { k: 'play', pi: 0, c: 'nimitazione' });
  expect('battuta: attende un effetto da copiare', s.pending && s.pending.type === 'imit');
  apply(s, { k: 't', pi: 0, c: 'nimitazione' }); // non e' negli scarti altrui
  expect('battuta: carta non valida rifiutata', s.pending && s.pending.type === 'imit');
  apply(s, { k: 't', pi: 0, c: 'gre' });
  expect('battuta: effetto copiato e risolto', !s.pending && findBid(s, 'r1').b.bon === 1);
  expect('battuta: la carta copiata resta a chi l\'ha giocata', s.area[1].includes('gre') && s.t === 3);
}
{ // Battuta riciclata non copia Ritorno di fiamma e senza effetti non fa nulla
  const s = mk(2, [['r1', 'nimitazione'], ['rritorno', 'g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'rritorno' });
  apply(s, { k: 'play', pi: 0, c: 'nimitazione' });
  expect('battuta: Ritorno non copiabile, nessun bersaglio', !s.pending && s.t === 3);
}
{ // Strada spianata a fine round
  const s = mk(2, [['gre', 'r1', 'r2', 'r3', 'r4'], ['bstrada', 'g1', 'g2', 'g3', 'g4']]);
  s.figs = ['Fn1', 'Fb1'];
  const order = [[0, 'gre'], [1, 'bstrada'], [0, 'r1', 0], [1, 'g1', 1], [0, 'r2', 0], [1, 'g2', 1], [0, 'r3', 0], [1, 'g3', 1], [0, 'r4', 0], [1, 'g4', 1]];
  for (const [pi, c, fi] of order) apply(s, fi === undefined ? { k: 'play', pi, c } : { k: 'play', pi, c, fi });
  const r = s.result;
  expect('re: giocato prima dei carisma non da bonus', r && r.res[0].tot[0] === 10);
  expect('strada: non scatta se hai preso figure', r && r.strada[1] === false);
}
{ // Strada spianata scatta se non prendi figure
  const s = mk(2, [['bstrada', 'r1', 'r2', 'r3', 'r4'], ['g1', 'g2', 'g3', 'g4', 'g5']]);
  s.figs = ['Fn1', 'Fb1'];
  const order = [[0, 'bstrada'], [1, 'g1', 0], [0, 'r1', 0], [1, 'g2', 0], [0, 'r2', 0], [1, 'g3', 0], [0, 'r3', 0], [1, 'g4', 0], [0, 'r4', 0], [1, 'g5', 0]];
  for (const [pi, c, fi] of order) apply(s, fi === undefined ? { k: 'play', pi, c } : { k: 'play', pi, c, fi });
  const r = s.result;
  expect('strada: 1 punto se non hai preso figure', r && r.strada[0] === true && r.gain[0] >= 1);
}
const GAMES = +process.env.GAMES || 2000;
const seen = new Set();
for (let g = 0; g < GAMES; g++) {
  const N = 2 + rnd(5), order = Array.from({ length: N }, (_, i) => 'u' + i);
  const s = newState({ order, seed: 'seed' + g });
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 20000) {
    if (s.phase === 'draft') for (let pi = 0; pi < N; pi++) { const pk = s.packs[packIdx(s, pi)]; apply(s, { k: 'pick', pi, c: pk[rnd(pk.length)] }); }
    else if (s.phase === 'play') {
      const a = bot(s); if (!a) { bad++; console.log('nessuna mossa', N, JSON.stringify(s.pending)); break; }
      const before = s.events.length, t0 = s.t, pend = s.pending && s.pending.type, ph = s.phase;
      apply(s, a);
      if (s.phase === ph && s.t === t0 && (s.pending && s.pending.type) === pend && s.events.length === before && !(s.pending && s.pending.pick)) { bad++; console.log('mossa rifiutata', JSON.stringify(a), pend); break; }
      s.events.forEach(e => seen.add(e.e));
    } else if (s.phase === 'summary') apply(s, { k: 'next' });
  }
  if (s.phase !== 'end' || s.hands.some(h => h.length) || s.history.length !== s.R) { bad++; console.log('partita anomala', g, N, s.phase); }
}

/* --- bot: finiscono le partite, non guardano le mani degli altri, giocano meglio del caso --- */
const brng = (s, pi) => mulberry32(hashStr(s.seed + ':b:' + s.r + ':' + s.step + ':' + s.t + ':' + pi + ':' + (s.pending ? s.pending.type + (s.pending.pick || '') : '')));
function botStep(s, kinds) { // kinds[pi] = 'bot' | 'rnd'
  if (s.phase === 'draft') {
    for (let pi = 0; pi < s.N; pi++) {
      if (s.picks[pi] !== undefined) continue;
      const pk = s.packs[packIdx(s, pi)];
      apply(s, { k: 'pick', pi, c: kinds[pi] === 'bot' ? botPick(s, pi, brng(s, pi)) : pk[rnd(pk.length)] });
    }
  } else if (s.phase === 'play') {
    const pi = s.pending ? s.pending.pi : actor(s);
    const mv = legalMoves(s);
    const a = kinds[pi] === 'bot' ? botChoose(s, pi, brng(s, pi)) : mv[rnd(mv.length)];
    if (!a) return false;
    apply(s, a);
  } else if (s.phase === 'summary') apply(s, { k: 'next' });
  return true;
}
function playOut(N, kinds, seed, onState) {
  const s = newState({ order: Array.from({ length: N }, (_, i) => 'u' + i), seed });
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 20000) { if (onState) onState(s); if (!botStep(s, kinds)) return { s, stuck: true }; }
  return { s, stuck: s.phase !== 'end' };
}
{
  const BG = +process.env.BOTGAMES || 300;
  for (let g = 0; g < BG; g++) {
    const N = 2 + rnd(5), { s, stuck } = playOut(N, Array(N).fill('bot'), 'bot' + g);
    if (stuck || s.hands.some(h => h.length) || s.history.length !== s.R) { bad++; console.log('partita di soli bot anomala', g, N, s.phase); }
  }
  // i bot non devono dipendere da informazioni nascoste (mani e identita' degli altri, mazzetti altrui)
  let diff = 0, checked = 0;
  for (let g = 0; g < 60; g++) {
    const N = 3 + rnd(4);
    playOut(N, Array(N).fill('bot'), 'honest' + g, s => {
      if ((s.phase !== 'play' && s.phase !== 'draft') || rnd(6)) return;
      const pi = s.phase === 'play' ? (s.pending ? s.pending.pi : actor(s)) : rnd(N);
      const t = structuredClone(s), others = [...Array(N).keys()].filter(i => i !== pi);
      const hs = others.map(i => t.hands[i]); hs.push(hs.shift()); others.forEach((i, k) => { t.hands[i] = hs[k]; });
      if (t.ident) others.forEach(i => { t.ident[i] = ['r', 'g', 'b', 'n', 'x'][rnd(5)]; });
      const ps = others.map(i => t.packs[packIdx(t, i)]); ps.push(ps.shift()); others.forEach((i, k) => { t.packs[packIdx(t, i)] = ps[k]; });
      const f = s.phase === 'play' ? botChoose : botPick;
      if (s.phase === 'play' && s.pending && s.pending.type === 'leggi') return;
      const a = f(s, pi, brng(s, pi)), b = f(t, pi, brng(t, pi));
      checked++; if (JSON.stringify(a) !== JSON.stringify(b)) diff++;
    });
  }
  expect('i bot non guardano le informazioni nascoste (' + checked + ' decisioni controllate, ' + diff + ' diverse)', diff === 0);
  // un bot contro due giocatori a caso deve fare in media piu punti
  let sb = 0, sr = 0, wins = 0, G3 = 250;
  for (let g = 0; g < G3; g++) {
    const { s } = playOut(3, ['bot', 'rnd', 'rnd'], 'skill' + g);
    sb += s.scores[0]; sr += (s.scores[1] + s.scores[2]) / 2;
    if (s.scores[0] >= Math.max(s.scores[1], s.scores[2])) wins++;
  }
  console.log(`Bot contro 2 giocatori a caso (${G3} partite): bot ${(sb / G3).toFixed(1)} pt in media, caso ${(sr / G3).toFixed(1)}; il bot e' primo o pari in ${Math.round(100 * wins / G3)}% delle partite`);
  expect('il bot gioca meglio del caso', sb > sr + G3 * 0.5);
}
const expected = ['car', 'move', 'brace', 'brucia', 'rubare', 'rcar', 'reff', 'pezza', 'centro', 'leggi', 'lontano', 'sgambetto', 'confondi', 'copia', 're', 'strada', 'prepotente'];
const missing = expected.filter(e => !seen.has(e));
if (missing.length) console.log('Eventi mai visti (copertura):', missing.join(', '));
console.log(bad ? `FALLITO: ${bad} problemi` : `OK: ${GAMES} partite complete`);
process.exit(bad ? 1 : 0);
