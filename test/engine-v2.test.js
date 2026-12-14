// Test del motore della v2 (fuego-v2.html): influenza su tracciati 0-15, carte sempre davanti al giocatore.
// Scenari mirati sulle regole nuove, poi migliaia di partite casuali e di soli bot (2-6 giocatori).
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = process.env.FUEGO_FILE || 'fuego-v2.html';
const html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const m = html.match(/\/\*ENGINE-START\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
if (!m) { console.error('Motore non trovato in ' + FILE); process.exit(1); }
const E = new Function(m[1] + '; return {newState,apply,actor,packIdx,isCar,eff,DECK,EFFKEYS,EFF,CAR,canAdd,copiable,earlyTurn,finalize,SCORE,RULES,legalMoves,botChoose,botPick,mulberry32,hashStr,rubareOpts};')();
const { newState, apply, actor, packIdx, isCar, eff, DECK, EFFKEYS, EFF, CAR, canAdd, copiable, earlyTurn, finalize, SCORE, RULES, legalMoves, botChoose, botPick, mulberry32, hashStr, rubareOpts } = E;
const rnd = n => Math.floor(Math.random() * n);

function checkDeck() {
  let bad = 0;
  if (DECK.length !== 36 || new Set(DECK).size !== 36) { bad++; console.log('mazzo errato', DECK.length); }
  for (const c of ['r', 'g', 'b', 'n']) {
    const mine = DECK.filter(x => x[0] === c);
    if (mine.length !== 9 || mine.filter(isCar).length !== 5 || mine.filter(x => !isCar(x)).length !== 4) { bad++; console.log('fuego errato', c); }
    EFFKEYS[c].forEach(k => { if (!EFF[k]) { bad++; console.log('effetto senza dati', k); } });
  }
  return bad;
}
let bad = checkDeck();
function mk(N, hands) {
  const s = newState({ order: Array.from({ length: N }, (_, i) => 'u' + i), seed: 'scenario' });
  s.phase = 'play'; s.t = 0; s.first = 0; s.ident = Array(N).fill('x'); s.pending = null;
  s.hands = hands.map(h => h.slice()); s.packs = s.packs.map(() => []);
  return s;
}
function expect(name, cond) { if (!cond) { bad++; console.log('SCENARIO FALLITO:', name); } }
const P = (s, pi, c, fi) => apply(s, fi === undefined ? { k: 'play', pi, c } : { k: 'play', pi, c, fi });
const T = (s, pi, x) => apply(s, { k: 't', pi, ...x });

{ // carisma: il segnalino avanza e la carta resta davanti al giocatore; tetto a 15
  const s = mk(2, [['r5', 'r2'], ['g1', 'g2']]);
  P(s, 0, 'r5', 0); expect('carisma: segnalino avanza', s.inf[0][0] === 5 && s.area[0].includes('r5') && !s.hands[0].includes('r5'));
  P(s, 1, 'g1', 1); s.inf[0][0] = 14; P(s, 0, 'r2', 0);
  expect('carisma: tetto a ' + RULES.cap, s.inf[0][0] === RULES.cap);
}
{ // Prendimi due birre: sposta punti altrui, il segnalino resta del proprietario; non tocca i protetti
  const s = mk(2, [['rspinta', 'r1'], ['g5', 'gcentro']]);
  P(s, 0, 'r1', 0); P(s, 1, 'g5', 0); P(s, 0, 'rspinta');
  expect('spinta: ha un bersaglio', s.pending && s.pending.type === 'move');
  T(s, 0, { pl: 1, fi: 0, to: 1 });
  expect('spinta: sposta 3 punti, proprietario invariato', s.inf[1][0] === 2 && s.inf[1][1] === 3 && !s.pending);
}
{ // Al centro dell'attenzione protegge da spinta e sgambetto, anche dal proprietario
  const s = mk(2, [['r2', 'nsgambetto'], ['gcentro', 'r1']]);
  P(s, 0, 'r2', 0); P(s, 1, 'gcentro'); // senza segnalini propri non c'e' nulla da proteggere, ma il bonus resta
  expect('centro: senza segnalini niente bersaglio, bonus attivo', !s.pending && s.cbonus[1] === true && s.prot[1] === -1);
  const s2 = mk(2, [['r2', 'nsgambetto', 'r3', 'r4', 'r5'], ['r1', 'gcentro', 'g1', 'g2', 'g3']]);
  P(s2, 0, 'r2', 0); P(s2, 1, 'r1', 0); P(s2, 0, 'r3', 0); P(s2, 1, 'gcentro'); T(s2, 1, { fi: 0 });
  expect('centro: segnalino protetto e bonus attivo', s2.prot[1] === 0 && s2.cbonus[1] === true);
  P(s2, 0, 'nsgambetto'); T(s2, 0, { pl: 1, fi: 0 });
  expect('sgambetto non tocca il protetto', s2.inf[1][0] === 1 && s2.pending && s2.pending.type === 'sgambetto');
  T(s2, 0, { pl: 0, fi: 0 });
  expect('sgambetto: toglie fino a 3 anche a se stessi', s2.inf[0][0] === 2 && !s2.pending);
}
{ // Sta sera calcetto: -2 a fino a 3 segnalini diversi, nessun costo
  const s = mk(3, [['brucia'.replace(/^/, 'r'), 'r1'], ['g3'], ['b4']]);
  P(s, 0, 'r1', 0); P(s, 1, 'g3', 0); P(s, 2, 'b4', 1); P(s, 0, 'rbrucia');
  T(s, 0, { pl: 1, fi: 0 });
  expect('calcetto: dopo il primo bersaglio chiede il secondo', s.pending && s.pending.opp.length === 1);
  T(s, 0, { pl: 1, fi: 0 }); expect('calcetto: lo stesso segnalino non si ripete', s.pending && s.pending.opp.length === 1);
  T(s, 0, { pl: 2, fi: 1 });
  expect('calcetto: -2 a ciascuno, io invariato', s.inf[1][0] === 1 && s.inf[2][1] === 2 && s.inf[0][0] === 1 && !s.pending);
}
{ // Premuroso: sposta fino a 4 punti del proprio segnalino e aggiunge 2
  const s = mk(2, [['gpremuroso', 'r5'], ['g1']]);
  P(s, 0, 'r5', 0); P(s, 1, 'g1', 0); P(s, 0, 'gpremuroso'); T(s, 0, { pl: 0, fi: 0, to: 1 });
  expect('premuroso: 4 spostati +2', s.inf[0][0] === 1 && s.inf[0][1] === 6);
}
{ // Flirt spinto raddoppia; Re della serata +1 a chi ha gia' punti
  const s = mk(2, [['rbrace', 'r3', 'gre'], ['g1', 'g2']]);
  P(s, 0, 'r3', 0); P(s, 1, 'g1', 0); P(s, 0, 'rbrace'); T(s, 0, { fi: 0 });
  expect('flirt: raddoppia', s.inf[0][0] === 6);
  P(s, 1, 'g2', 1); P(s, 0, 'gre'); expect('re: +1 solo dove ho gia punti', s.inf[0][0] === 7 && s.inf[0][1] === 0);
}
{ // Rubare la scena: scambio dei valori su una figura, solo se diversi e non protetti
  const s = mk(2, [['brubare', 'r2'], ['g5']]);
  P(s, 0, 'r2', 0); P(s, 1, 'g5', 0); P(s, 0, 'brubare');
  expect('rubare: opzioni', rubareOpts(s, 0).length === 1);
  T(s, 0, { pl: 1, fi: 0 });
  expect('rubare: valori scambiati', s.inf[0][0] === 5 && s.inf[1][0] === 2);
}
{ // Metterci una pezza: il carisma torna in mano, il suo valore si toglie da un segnalino a scelta, poi si gioca ancora
  const s = mk(2, [['gpezza', 'r4', 'r1'], ['g1']]);
  P(s, 0, 'r4', 0); P(s, 1, 'g1', 0); P(s, 0, 'gpezza');
  expect('pezza: serve un carisma davanti', s.pending && s.pending.type === 'pezza1');
  T(s, 0, { c: 'r4', fi: 0 });
  expect('pezza: carisma in mano, segnalino a 0, poi si gioca', s.hands[0].includes('r4') && s.inf[0][0] === 0 && s.pending && s.pending.type === 'pezza2');
  P(s, 0, 'r1', 1); expect('pezza: la carta giocata dopo conta', s.inf[0][1] === 1 && !s.pending);
}
{ // Ritorno di fiamma rigioca anche un carisma, che resta davanti
  const s = mk(2, [['rritorno', 'r3'], ['g1']]);
  P(s, 0, 'r3', 0); P(s, 1, 'g1', 1); P(s, 0, 'rritorno'); T(s, 0, { c: 'r3', fi: 0 });
  expect('ritorno: carisma rigiocato', s.inf[0][0] === 6 && s.area[0].filter(c => c === 'r3').length === 1);
}
{ // Prepotente: gli altri guadagnano solo +1 su quella figura
  const s = mk(2, [['nprepotente', 'r1'], ['g5', 'g4']]);
  P(s, 0, 'nprepotente'); T(s, 0, { fi: 0 }); P(s, 1, 'g5', 0);
  expect('prepotente: +1 invece di 5', s.inf[1][0] === 1);
}
{ // Lontano da tutti blocca chi viene da fuori, non gli spostamenti
  const s = mk(3, [['r1', 'blontano'], ['g1', 'g2'], ['b1']]);
  P(s, 0, 'r1', 0); P(s, 1, 'g1', 2); P(s, 2, 'b1', 2); P(s, 0, 'blontano'); T(s, 0, { fi: 1 });
  P(s, 1, 'g2', 1); expect('lontano: carisma rifiutato', s.inf[1][1] === 0 && s.t === 4);
}
{ // pareggio: nessuno prende la figura
  const s = mk(2, [['r2', 'r1', 'r1', 'r1', 'r1'], ['g2', 'g1', 'g1', 'g1', 'g1']]);
  s.figs = ['Fr1', 'Fb1'];
  const order = [[0, 'r2', 0], [1, 'g2', 0], [0, 'r1', 1], [1, 'g1', 1], [0, 'r1', 1], [1, 'g1', 1], [0, 'r1', 1], [1, 'g1', 1], [0, 'r1', 1], [1, 'g1', 1]];
  for (const [pi, c, fi] of order) P(s, pi, c, fi);
  expect('pareggio: nessun vincitore', s.result && s.result.res[0].winner === -1 && s.result.res[0].tie === true);
}
{ // Strada spianata scatta se non prendi figure
  const s = mk(2, [['bstrada', 'r1', 'r2', 'r3', 'r4'], ['g1', 'g2', 'g3', 'g4', 'g5']]);
  s.figs = ['Fn1', 'Fb1'];
  const order = [[0, 'bstrada'], [1, 'g1', 0], [0, 'r1', 0], [1, 'g2', 0], [0, 'r2', 0], [1, 'g3', 0], [0, 'r3', 0], [1, 'g4', 0], [0, 'r4', 0], [1, 'g5', 0]];
  for (const [pi, c, fi] of order) P(s, pi, c, fi);
  expect('strada: 1 punto se non hai preso figure', s.result && s.result.strada[0] === true && s.result.gain[0] >= 1);
}

/* --- partite casuali: finiscono sempre, ogni mossa legale viene accettata, i segnalini restano in 0..cap --- */
const GAMES = +process.env.GAMES || 2000;
const seen = new Set();
for (let g = 0; g < GAMES; g++) {
  const N = 2 + rnd(5), order = Array.from({ length: N }, (_, i) => 'u' + i);
  const s = newState({ order, seed: 'seed' + g });
  let guard = 0;
  while (s.phase !== 'end' && guard++ < 20000) {
    if (s.phase === 'draft') for (let pi = 0; pi < N; pi++) { const pk = s.packs[packIdx(s, pi)]; apply(s, { k: 'pick', pi, c: pk[rnd(pk.length)] }); }
    else if (s.phase === 'play') {
      const mv = legalMoves(s); if (!mv.length) { bad++; console.log('nessuna mossa', N, JSON.stringify(s.pending)); break; }
      const a = mv[rnd(mv.length)];
      const before = JSON.stringify([s.t, s.pending, s.inf, s.hands, s.area]);
      apply(s, a);
      if (JSON.stringify([s.t, s.pending, s.inf, s.hands, s.area]) === before) { bad++; console.log('mossa legale rifiutata', JSON.stringify(a)); break; }
      if (s.inf.some(r => r.some(v => !(v >= 0 && v <= RULES.cap)))) { bad++; console.log('segnalino fuori dal tracciato'); break; }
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
