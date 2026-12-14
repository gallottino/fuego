// Gioca migliaia di partite casuali (2-6 giocatori) con il motore contenuto in fuego.html
// e controlla che finiscano sempre, con le mani vuote, 5 turni a testa e il numero giusto di round.
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = process.env.FUEGO_FILE || 'fuego.html'; // FUEGO_FILE=fuego-v2.html npm test: prova la versione 2
const html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const m = html.match(/\/\*ENGINE-START\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
if (!m) { console.error('Motore non trovato in ' + FILE); process.exit(1); }
const E = new Function(m[1] + '; return {newState,apply,actor,packIdx,isCar,eff,DECK,EFFKEYS,EFF,CAR,findBid,canAdd,copiable,earlyTurn,newBid,finalize,SCORE,RULES,legalMoves,botChoose,botPick,mulberry32,hashStr};')();
const { newState, apply, actor, packIdx, isCar, eff, DECK, EFFKEYS, EFF, CAR, findBid, canAdd, copiable, earlyTurn, newBid, finalize, SCORE, RULES, legalMoves, botChoose, botPick, mulberry32, hashStr } = E;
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
  const bids = []; s.offers.forEach((o, fi) => o.forEach(b => { bids.push({ c: b.c, fi, o: b.o, b }); }));
  const t = x => opts.push({ k: 't', pi, ...x });
  if (!p || p.type === 'pezza2') {
    hand.forEach(c => { if (isCar(c)) { for (let fi = 0; fi < s.N; fi++) if (canAdd(s, pi, fi)) opts.push({ k: 'play', pi, c, fi }); } else if (!(eff(c) === 'lontano' && earlyTurn(s))) opts.push({ k: 'play', pi, c }); });
    return opts[rnd(opts.length)];
  }
  switch (p.type) {
    case 'move':
      bids.filter(x => !x.b.prot && (p.own ? x.o === pi : x.o !== pi)).forEach(x => { for (let fi = 0; fi < s.N; fi++) if (fi !== x.fi) t({ c: x.c, fi }); });
      break;
    case 'brace': bids.filter(x => x.b.m === 1).forEach(x => t({ c: x.c })); break;
    case 'brucia':
      if (!p.pick) bids.filter(x => x.o === pi && !x.b.prot).forEach(x => t({ c: x.c }));
      else bids.filter(x => x.o !== pi && !x.b.prot && !p.opp.includes(x.c)).forEach(x => t({ c: x.c }));
      break;
    case 'rubare':
      if (!p.pick) bids.filter(x => x.o === pi && !x.b.prot).forEach(x => t({ c: x.c }));
      else bids.filter(x => x.o !== pi && !x.b.prot).forEach(x => t({ c: x.c }));
      break;
    case 'ritorno':
      s.area[pi].filter(c => eff(c) !== 'ritorno').forEach(c => { if (isCar(c)) { for (let fi = 0; fi < s.N; fi++) if (canAdd(s, pi, fi)) t({ c, fi }); } else t({ c }); });
      break;
    case 'pezza1': case 'centro': bids.filter(x => x.o === pi && !x.b.prot).forEach(x => t({ c: x.c })); break;
    case 'leggi': for (let o = 0; o < s.N; o++) if (o !== pi) t({ pl: o }); break;
    case 'leggi2': if (!p.pick) hand.forEach(c => t({ c })); else s.hands[p.o].forEach(c => t({ c })); break;
    case 'lontano': if (Object.keys(s.lock).length < s.N - 1) for (let fi = 0; fi < s.N; fi++) if (!s.lock[fi]) t({ fi }); break;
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
{ // Lontano da tutti: gli altri non aggiungono carisma sulla figura bloccata (dal secondo turno)
  const s = mk(3, [['r1', 'blontano'], ['g1', 'g2'], ['b1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 2 }); apply(s, { k: 'play', pi: 2, c: 'b1', fi: 2 });
  apply(s, { k: 'play', pi: 0, c: 'blontano' }); apply(s, { k: 't', pi: 0, fi: 1 });
  apply(s, { k: 'play', pi: 1, c: 'g2', fi: 1 });
  expect('lontano: rifiutato su figura bloccata', !findBid(s, 'g2') && s.t === 4);
  apply(s, { k: 'play', pi: 1, c: 'g2', fi: 0 });
  expect('lontano: ammesso su altra figura', !!findBid(s, 'g2'));
}
{ // Prepotente: gli altri carisma sulla figura valgono 1 (segnalino e bonus compresi), i propri no
  const s = mk(2, [['nprepotente', 'r1', 'r2', 'r3', 'r4'], ['g5', 'g4', 'g3', 'g2', 'g1']]);
  s.figs = ['Fn1', 'Fb1'];
  apply(s, { k: 'play', pi: 0, c: 'nprepotente' });
  expect('prepotente: attende la figura', s.pending && s.pending.type === 'prepotente');
  apply(s, { k: 't', pi: 0, fi: 0 });
  expect('prepotente: figura segnata', !s.pending && s.prep[0] && s.prep[0].by === 0);
  const order = [[1, 'g5', 0], [0, 'r1', 0], [1, 'g4', 0], [0, 'r2', 0], [1, 'g3', 0], [0, 'r3', 0], [1, 'g2', 0], [0, 'r4', 0], [1, 'g1', 1]];
  for (const [pi, c, fi] of order) apply(s, { k: 'play', pi, c, fi });
  const r = s.result;
  expect('prepotente: 4 carisma altrui valgono 1 ciascuno, i miei restano 10', r && r.res[0].tot[0] === 10 && r.res[0].tot[1] === 4 && r.res[0].winner === 0 && r.res[0].prep === 0);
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
{ // Al centro dell'attenzione: protegge e, con 2 figure vinte, +1 punto; il bonus c'e' anche senza carisma da proteggere
  const s = mk(2, [['gcentro'], ['g1']]);
  s.figs = ['Fn1', 'Fb1'];
  apply(s, { k: 'play', pi: 0, c: 'gcentro' });
  expect('centro: bonus attivo anche senza carisma', !s.pending && s.cbonus[0] === true && s.t === 1);
  const s2 = mk(2, [['gcentro', 'r1'], ['g1']]);
  apply(s2, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s2, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s2, { k: 'play', pi: 0, c: 'gcentro' });
  expect('centro: protegge ancora un carisma', s2.pending && s2.pending.type === 'centro');
  apply(s2, { k: 't', pi: 0, c: 'r1' });
  expect('centro: carisma protetto e bonus attivo', findBid(s2, 'r1').b.prot === true && s2.cbonus[0] === true);
  // fine round con due figure vinte, poi con una
  const f = mk(2, [[], []]); f.figs = ['Fn1', 'Fb1']; f.cbonus = [true, true];
  f.offers = [[newBid('r4', 0)], [newBid('r3', 0)]];
  finalize(f);
  expect('centro: due figure vinte, +1 punto bonus', f.result.cb[0] === true && f.result.gain[0] === SCORE.x.n + SCORE.x.b + 1 && f.result.cb[1] === false);
  const g = mk(2, [[], []]); g.figs = ['Fn1', 'Fb1']; g.cbonus = [true, true];
  g.offers = [[newBid('r4', 0)], [newBid('g3', 1)]];
  finalize(g);
  expect('centro: una sola figura vinta, nessun bonus', g.result.cb[0] === false && g.result.cb[1] === false);
}
{ // Bonus colore di fine partita: 2 figure dello stesso colore +1, 3 o piu' +3, un solo bonus per colore
  const last = (figs, wins, cols) => {
    const f = mk(3, [[], [], []]); f.figs = figs; f.r = f.R - 1; if (cols) f.cols[0] = { ...f.cols[0], ...cols };
    f.offers = figs.map((_, fi) => wins[fi] === null ? [] : [newBid('r4', wins[fi])]);
    finalize(f); return f;
  };
  const sx = SCORE.x;
  const a = last(['Fr1', 'Fr2', 'Fb1'], [0, 0, 0]);
  expect('set: due dello stesso colore +1', a.result.sb.tot[0] === 1 && a.scores[0] === 2 * sx.r + sx.b + 1);
  const b = last(['Fr1', 'Fr2', 'Fr3'], [0, 0, 0]);
  expect('set: tre dello stesso colore +3', b.result.sb.tot[0] === 3 && b.scores[0] === 3 * sx.r + 3);
  const c = last(['Fr1', 'Fb1', 'Fg1'], [0, 0, 0], { r: 3, n: 0 });
  expect('set: quattro dello stesso colore = un solo bonus da 3', c.result.sb.pts[0][0] === 3 && c.result.sb.tot[0] === 3);
  const d = last(['Fr1', 'Fr2', 'Fb1'], [0, 1, null], { b: 1 });
  expect('set: figure vinte da altri non contano', d.result.sb.tot[0] === 0 && d.result.sb.tot[1] === 0);
  const e = last(['Fr1', 'Fr2', 'Fb1'], [0, 0, 0], { r: 0, b: 1 });
  expect('set: due colori diversi sommano i bonus', e.result.sb.tot[0] === 1 + 1 && e.result.sb.pts[0][2] === 1);
  const g = mk(3, [[], [], []]); g.figs = ['Fr1', 'Fr2', 'Fr3']; g.offers = g.figs.map(() => [newBid('r4', 0)]);
  finalize(g);
  expect('set: nessun bonus prima dell\'ultimo round', !g.result.sb && g.scores[0] === 3 * sx.r && g.cols[0].r === 3);
}
{ // Leggi la stanza: guardi e scambi una carta
  const s = mk(2, [['bleggi', 'r1'], ['g1', 'g2']]);
  apply(s, { k: 'play', pi: 0, c: 'bleggi' }); apply(s, { k: 't', pi: 0, pl: 1 });
  expect('leggi: dopo la scelta del giocatore attende lo scambio', s.pending && s.pending.type === 'leggi2' && s.pending.o === 1);
  apply(s, { k: 't', pi: 0, c: 'g1' }); // non e' una carta tua
  expect('leggi: carta non tua rifiutata', s.pending && !s.pending.pick);
  apply(s, { k: 't', pi: 0, c: 'r1' }); apply(s, { k: 't', pi: 0, c: 'g2' });
  expect('leggi: scambio fatto', !s.pending && s.hands[0].join() === 'g2' && s.hands[1].includes('r1') && s.hands[1].includes('g1') && s.hands[1].length === 2);
  expect('leggi: turno contato una volta', s.t === 1);
  const s2 = mk(2, [['bleggi'], ['g1']]);
  apply(s2, { k: 'play', pi: 0, c: 'bleggi' }); apply(s2, { k: 't', pi: 0, pl: 1 });
  expect('leggi: senza carte in mano guardi e basta', !s2.pending && s2.t === 1);
}
{ // Lontano da tutti: non si gioca al primo turno; poi blocca solo le aggiunte da fuori, non gli spostamenti
  const s = mk(2, [['blontano', 'r1', 'r2'], ['g1', 'g2', 'nsgambetto', 'gpremuroso']]);
  apply(s, { k: 'play', pi: 0, c: 'blontano' });
  expect('lontano: rifiutato al primo turno', s.t === 0 && s.hands[0].includes('blontano'));
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'blontano' }); apply(s, { k: 't', pi: 0, fi: 0 });
  expect('lontano: ammesso dal secondo turno', s.lock[0] && s.lock[0].by === 0 && s.t === 3);
  apply(s, { k: 'play', pi: 1, c: 'g2', fi: 0 });
  expect('lontano: carisma altrui sulla figura bloccata rifiutato', s.t === 3 && s.hands[1].includes('g2'));
  const adds = legalMoves(s).filter(m => m.k === 'play' && m.c === 'g2').map(m => m.fi);
  expect('lontano: tra le mosse legali non c\'e\' la figura bloccata', adds.length === 1 && adds[0] === 1);
  apply(s, { k: 'play', pi: 1, c: 'nsgambetto' });
  const mv = legalMoves(s).map(m => m.c);
  expect('lontano: gli effetti sui carisma bloccati restano possibili', s.pending && s.pending.type === 'sgambetto' && mv.includes('r1'));
  apply(s, { k: 't', pi: 1, c: 'r1' });
  expect('lontano: Sgambetto su figura bloccata funziona', !findBid(s, 'r1') && !s.pending);
}
{ // Lontano da tutti: gli spostamenti verso la figura bloccata sono ammessi
  const s = mk(2, [['r1', 'blontano', 'r2'], ['g1', 'gpremuroso', 'g2']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'blontano' }); apply(s, { k: 't', pi: 0, fi: 0 });
  apply(s, { k: 'play', pi: 1, c: 'gpremuroso' }); apply(s, { k: 't', pi: 1, c: 'g1', fi: 0 });
  const b = findBid(s, 'g1');
  expect('lontano: spostamento sulla figura bloccata ammesso', b && b.fi === 0 && b.b.bon === 2 && !s.pending);
}
{ // Flirt spinto: x3
  const s = mk(2, [['r5', 'rbrace'], ['g1', 'g2']]);
  apply(s, { k: 'play', pi: 0, c: 'r5', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'rbrace' }); apply(s, { k: 't', pi: 0, c: 'r5' });
  expect('flirt: triplica il carisma', findBid(s, 'r5').b.m === 3 && !s.pending);
}
{ // Confondi le acque: +1 a chi vince la nuova figura
  const s = mk(2, [['nconfondi', 'r1'], ['g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 });
  apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'nconfondi' }); apply(s, { k: 't', pi: 0, fi: 0 });
  expect('confondi: segna la nuova figura', s.conf[0] && s.conf[0].by === 0);
  const t = structuredClone(s); t.conf = { 0: { by: 0 } };
  const base = structuredClone(s); base.conf = {};
  t.t = base.t = 5 * t.N - 1; t.pending = base.pending = null;
  finalize(t); finalize(base);
  expect('confondi: +1 se vinci la nuova figura', t.result.gain[0] === base.result.gain[0] + 1 && t.result.cf[0] === 1 && base.result.gain[0] > 0);
}
{ // Premuroso: sposta un tuo carisma e gli da' +2
  const s = mk(2, [['r1', 'gpremuroso'], ['g5', 'g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g5', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'gpremuroso' }); apply(s, { k: 't', pi: 0, c: 'r1', fi: 1 });
  const b = findBid(s, 'r1');
  expect('premuroso: sposta e da +2', !s.pending && b.fi === 1 && b.b.bon === 2 && s.t === 3);
}
{ // Lontano da tutti: il blocco dura fino a fine round
  const s = mk(3, [['blontano', 'r1', 'r2'], ['g1', 'g2'], ['b1', 'b2']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g1', fi: 1 }); apply(s, { k: 'play', pi: 2, c: 'b1', fi: 2 });
  apply(s, { k: 'play', pi: 0, c: 'blontano' }); apply(s, { k: 't', pi: 0, fi: 0 });
  expect('lontano: attivo durante i turni altrui', s.lock[0] && s.lock[0].by === 0 && s.t === 4);
  apply(s, { k: 'play', pi: 1, c: 'g2', fi: 1 });
  expect('lontano: ancora attivo al turno del terzo', !!s.lock[0] && s.t === 5);
  apply(s, { k: 'play', pi: 2, c: 'b2', fi: 2 });
  expect('lontano: dura fino a fine round, anche al turno di chi l\'ha giocato', !!s.lock[0] && s.t === 6);
  apply(s, { k: 'play', pi: 0, c: 'r2', fi: 0 });
  expect('lontano: chi l\'ha giocato puo\' ancora aggiungere', findBid(s, 'r2') && s.t === 7);
}
{ // Rubare la scena: scambia un tuo carisma con uno altrui su qualsiasi figura (cambia proprietario)
  const s = mk(2, [['r1', 'brubare'], ['g5', 'g1']]);
  apply(s, { k: 'play', pi: 0, c: 'r1', fi: 0 }); apply(s, { k: 'play', pi: 1, c: 'g5', fi: 1 });
  apply(s, { k: 'play', pi: 0, c: 'brubare' });
  expect('rubare: attende il tuo carisma', s.pending && s.pending.type === 'rubare' && !s.pending.pick);
  apply(s, { k: 't', pi: 0, c: 'g5' }); // non e' tuo
  expect('rubare: carisma altrui rifiutato come primo', s.pending && !s.pending.pick);
  apply(s, { k: 't', pi: 0, c: 'r1' });
  apply(s, { k: 't', pi: 0, c: 'r1' }); // non puoi scegliere un tuo carisma come secondo
  expect('rubare: il secondo deve essere altrui', s.pending && s.pending.pick === 'r1');
  apply(s, { k: 't', pi: 0, c: 'g5' });
  const a = findBid(s, 'r1'), b = findBid(s, 'g5');
  expect('rubare: scambio di proprietari su figure diverse', !s.pending && a.fi === 0 && b.fi === 1 && a.b.o === 1 && b.b.o === 0 && s.t === 3);
  const s2 = mk(2, [['brubare', 'r1'], ['g1']]);
  apply(s2, { k: 'play', pi: 0, c: 'brubare' });
  expect('rubare: senza carisma proprio non fa nulla', !s2.pending && s2.t === 1);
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
      if (s.phase === 'play' && s.pending && (s.pending.type === 'leggi' || s.pending.type === 'leggi2')) return;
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
const expected = ['car', 'move', 'brace', 'brucia', 'rubare', 'rcar', 'reff', 'pezza', 'centro', 'leggi', 'lontano', 'sgambetto', 'confondi', 'copia', 're', 'strada', 'prepotente', 'centrob', 'scambio'];
const missing = expected.filter(e => !seen.has(e));
if (missing.length) console.log('Eventi mai visti (copertura):', missing.join(', '));
console.log(bad ? `FALLITO: ${bad} problemi` : `OK: ${GAMES} partite complete`);
process.exit(bad ? 1 : 0);
