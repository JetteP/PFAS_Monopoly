'use strict';
/* ---------- Game state and rules ---------- */
let G = null;
let SPEED = 1;
const sleep = ms => new Promise(r => setTimeout(r, ms * SPEED));
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const eur = n => (n < 0 ? '−' : '') + '€' + Math.abs(Math.round(n)).toLocaleString('en-GB');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cur = () => G.P[G.turn];
const alive = () => G.P.filter(p => !p.out);
const has = id => G.laws.active.includes(id);
const log = msg => { G.log.push({ r: G.laps + 1, msg }); };
const names = arr => arr.map(p => p.name).join(' and ');
const humansLeft = () => alive().some(p => !p.bot);

function newGame(cfg) {
  const n = cfg.length;
  G = {
    n, LIMIT: Math.round({ 2: 40, 3: 45, 4: 60 }[n] * TUNE.limScale),
    P: cfg.map((c, i) => ({
      i, name: c.name, icon: c.icon, bot: !!c.bot, money: TUNE.start, pos: 0, out: false, creditor: null, tradeCd: 0,
      jail: false, jailTries: 0, filters: 0, filterWeak: false, cleanLeft: 0, cleanCards: 0, breakthrough: 0, subsidy: 0, research: 0, homeFilter: 0, noBuildRound: 0, acc: 0,
      st: { fines: 0, bill: 0, produced: 0, rentIn: 0, rentOut: 0 }
    })),
    own: {}, pieces: [], nextId: 1,
    laws: { active: [], deck: [], disc: [] }, expo: { deck: [], disc: [] }, sup: { deck: [], disc: [] },
    round: 1, laps: 0, lapPassed: {}, turn: 0, fund: 0, extra: 0, noVote: false, mustLaw: false, boycott: null,
    halfRound: {}, g1Left: 0, retro: {}, zoneSeen: [false, false, false], emergency: false, destroyed: 0, over: null, log: [], lastSum: 7, tipsSeen: {}, tipQueue: []
  };
  const isNew = id => /^N\d/.test(id);
  if (TUNE.deckMix) {
    /* the 13 regulation laws and the 19 newer laws alternate in the deck, so a protective law arrives at a steady pace */
    const core = shuffle(Object.keys(LAWS).filter(id => !isNew(id) && id !== 'G5')), more = shuffle(Object.keys(LAWS).filter(isNew));
    core.splice(Math.floor(core.length / 2) + rnd(Math.max(1, Math.floor(core.length / 4))), 0, 'G5');   // wild card in the second half
    const deck = [];
    const r = Math.max(1, Math.round(TUNE.deckMix));                      // r regulation laws, then 1 newer law
    for (let k = 0, a = 0, b = 0; a < core.length || b < more.length; k++) { for (let j = 0; j < r && a < core.length; j++) deck.push(core[a++]); if (b < more.length) deck.push(more[b++]); }
    G.laws.deck = deck;
  } else {
    const ids = Object.keys(LAWS).filter(id => id !== 'G5'); shuffle(ids);
    ids.splice(Math.floor(ids.length / 2) + rnd(Math.max(1, Math.floor(ids.length / 4))), 0, 'G5');   // wild card in the second half of the deck
    G.laws.deck = ids;
  }
  G.expo.deck = shuffle(EXPO.map(c => c.id));
  G.sup.deck = shuffle(SUPPORT.map(c => c.id));
}

/* ---------- ownership helpers ---------- */
const priceOf = i => SP[i].price;
const countOwn = pi => G.pieces.filter(x => x.o === pi && x.loc >= 1).length;
const riverCount = () => G.pieces.filter(x => x.loc >= 1).length;
const myProps = p => Object.keys(G.own).map(Number).filter(i => G.own[i].p === p.i).sort((a, b) => a - b);
const myStores = p => myProps(p).filter(i => SP[i].t === 'store');
const bldgs = p => myStores(p).flatMap(i => G.own[i].b);
const stdCount = p => bldgs(p).filter(b => b.m === 'std').length;
const altCount = p => bldgs(p).filter(b => b.m === 'alt').length;
const streetOwner = gi => { const o = G.own[STREET[gi][0]]; return o && STREET[gi].every(i => G.own[i] && G.own[i].p === o.p) ? o.p : -1; };
const hasSet = (p, gi) => streetOwner(gi) === p.i;
const fullStreets = p => GROUPS.map((g, gi) => gi).filter(gi => hasSet(p, gi));
const harbourCount = p => myProps(p).filter(i => SP[i].t === 'harbour').length;
const utilCount = p => myProps(p).filter(i => SP[i].t === 'util').length;
function wwOwner() { const o = G.own[WW_IDX]; return o && !G.P[o.p].out ? G.P[o.p] : null; }

/* ---------- prices and effects of laws ---------- */
const importLawCount = () => IMPORT_LAWS.filter(has).length;
const viewerP = () => { const c = G && G.P[G.turn]; return c && !c.bot && !c.out ? c : (G ? G.P.find(p => !p.bot && !p.out) || null : null); };
/* cost of one building on a street with house cost hc (Monopoly: it differs per street). p is optional (the breakthrough and subsidy cards make PFAS-free cheaper). */
function buildCost(hc, mode, p) {
  let v;
  if (mode === 'std') {
    let m = 1;
    if (has('G1')) m *= 1.1;
    if (has('G5')) m *= 0.7;
    if (has('G3')) m *= 1.25;
    v = hc * m;
  } else {
    let m = 1;
    if (has('G4')) m *= 0.8;
    if (has('G3')) m *= 0.95;
    if (p && p.breakthrough > 0) m *= 0.9;
    if (p && p.subsidy > 0) m *= 0.5;                   // green subsidy card: 50% of this street's own price
    if (p && p.research > 0) m *= p.research;           // Research Race: 20% or 50% off
    v = hc * TUNE.alt * Math.max(m, TUNE.altFloor);     // discounts together never go below the floor (40% of the price)
  }
  return Math.max(5, Math.round(v / 5) * 5);
}
function emitMult(p) {
  let m = 1;
  if (has('G3')) m *= 0.7;
  if (has('G5')) m *= 1.5;
  if (p.cleanLeft > 0) m *= 0.5;
  if (has('N6') && G.emergency) m *= 0.5;
  return m;
}
/* "Standard buildings: €50 → €55, ..." lines for a law card, worked out with the laws that are in force right now */
function lawPriceLines(id) {
  if (!G) return [];
  const saved = G.laws.active, base = saved.filter(x => x !== id), tiers = [50, 100, 150, 200], lines = [];
  const calc = list => { G.laws.active = list; try { return { s: tiers.map(h => buildCost(h, 'std', null)), a: tiers.map(h => buildCost(h, 'alt', null)) }; } finally { G.laws.active = saved; } };
  const b = calc(base), a = calc([...base, id]);
  const fmt = (x, y) => tiers.map((t, k) => `${eur(x[k])} → ${eur(y[k])}`).join(', ');
  if (b.s.some((v, k) => v !== a.s[k])) lines.push(`Standard building (streets of €50 / €100 / €150 / €200 per building): ${fmt(b.s, a.s)}`);
  if (b.a.some((v, k) => v !== a.a[k])) lines.push(`PFAS-free building (same streets): ${fmt(b.a, a.a)}`);
  return lines;
}

/* ---------- rent ---------- */
function storeRentBase(i) {
  const o = G.own[i], s = SP[i], n = o.b.length;
  let a = Math.round(s.rents[n] * TUNE.rent);
  if (n === 0 && streetOwner(s.g) === o.p) a *= 2;       // every store of the colour: double rent
  return a;
}
function rentOf(i) {                                      // what a visitor pays now
  const s = SP[i], o = G.own[i]; if (!o || o.mort) return 0;       // a mortgaged property earns nothing
  if (s.t === 'store') {
    if (G.boycott === s.g) return 0;
    let a = storeRentBase(i);
    if (G.halfRound[s.g] === G.round) a = Math.round(a / 2);
    return a;
  }
  const owner = G.P[o.p];
  if (s.t === 'harbour') return HARBOUR_RENT[harbourCount(owner)];
  return (utilCount(owner) >= 2 ? 10 : 4) * G.lastSum;
}

/* ---------- building ---------- */
function buildCheck(p, i, mode) {
  const o = G.own[i], s = SP[i];
  if (!o || o.p !== p.i || s.t !== 'store') return { ok: false, why: 'This is not your store.' };
  const n = o.b.length, price = buildCost(GROUPS[s.g].hc, mode, p);
  if (n >= 5) return { ok: false, why: 'Fully built.', price };
  if (p.noBuildRound === G.round) return { ok: false, why: 'Building stop: new soil limits mean you cannot build this round.', price };
  if (streetOwner(s.g) !== p.i) return { ok: false, why: `You need every ${GROUPS[s.g].n} store first.`, price };
  if (STREET[s.g].some(j => G.own[j].mort)) return { ok: false, why: 'Lift the mortgage on every store of this street first.', price };
  const min = Math.min(...STREET[s.g].map(j => G.own[j].b.length));
  if (n > min) return { ok: false, why: 'Build evenly: the other stores on this street come first.', price };
  if (mode === 'std' && has('L3') && n >= 2) return { ok: false, why: 'Phase-out law: standard buildings only up to step 2. From step 3 a building must be PFAS-free.', price };
  if (p.money < price) return { ok: false, why: 'Not enough money.', price };
  return { ok: true, price };
}
function doBuild(p, i, mode) {
  const c = buildCheck(p, i, mode); if (!c.ok) return false;
  const o = G.own[i];
  addMoney(p, -c.price, `Built ${STAGES[o.b.length]} at ${SP[i].name} (${mode === 'std' ? 'standard' : 'PFAS-free'})`);
  if (mode === 'alt' && p.breakthrough > 0) p.breakthrough--;
  if (mode === 'alt' && p.subsidy > 0) p.subsidy--;
  if (mode === 'alt' && p.research > 0) p.research = 0;
  if (mode === 'alt' && has('N13')) addMoney(p, TUNE.patent, 'Innovation patent');
  o.b.push({ m: mode, c: c.price, h: GROUPS[SP[i].g].hc });
  G.lastBuildPfas = mode === 'std' ? emitPfas(p, TUNE.emitBuild, i) : 0;
  return true;
}
function sellCheck(p, i) {
  const o = G.own[i]; if (!o || o.p !== p.i || SP[i].t !== 'store' || !o.b.length) return false;
  return o.b.length === Math.max(...STREET[SP[i].g].map(j => G.own[j] ? G.own[j].b.length : 0));
}
function doSell(p, i) {
  if (!sellCheck(p, i)) return 0;
  const b = G.own[i].b.pop(), back = Math.floor(b.c / 2);
  addMoney(p, back, `Sold a building at ${SP[i].name}`);
  return back;
}

/* ---------- mortgages (as in Monopoly: half the price back; lifting it costs that plus 10%) ---------- */
const mortValue = i => Math.floor(priceOf(i) * MORT_RATE);
const unmortCost = i => Math.round(mortValue(i) * (1 + UNMORT_FEE));
function mortgageCheck(p, i) {
  const o = G.own[i]; if (!o || o.p !== p.i) return { ok: false, why: 'Not yours.' };
  if (o.mort) return { ok: false, why: 'Already mortgaged.' };
  if (SP[i].t === 'store' && STREET[SP[i].g].some(j => G.own[j] && G.own[j].b.length)) return { ok: false, why: 'Sell every building on this street first.' };
  return { ok: true, value: mortValue(i) };
}
function doMortgage(p, i) { if (!mortgageCheck(p, i).ok) return false; G.own[i].mort = true; addMoney(p, mortValue(i), `Mortgaged ${SP[i].name}`); return true; }
function unmortgageCheck(p, i) {
  const o = G.own[i]; if (!o || o.p !== p.i || !o.mort) return { ok: false, why: 'Not mortgaged.' };
  if (p.money < unmortCost(i)) return { ok: false, why: 'Not enough money.', cost: unmortCost(i) };
  return { ok: true, cost: unmortCost(i) };
}
function doUnmortgage(p, i) { if (!unmortgageCheck(p, i).ok) return false; addMoney(p, -unmortCost(i), `Lifted the mortgage on ${SP[i].name}`); G.own[i].mort = false; return true; }
const saleValue = p => myStores(p).reduce((s, i) => s + G.own[i].b.reduce((t, b) => t + Math.floor(b.c / 2), 0), 0);
const mortPotential = p => myProps(p).filter(i => !G.own[i].mort).reduce((s, i) => s + mortValue(i), 0);
/* sells buildings (dearest first), then mortgages properties (dearest first), until the money is not below zero */
function autoRaise(p) {
  let sold = 0, mort = 0;
  /* take the smallest option that covers the debt; if none does, the biggest one */
  const pick = (opts, val) => { const need = -p.money, ok = opts.filter(i => val(i) >= need).sort((a, b) => val(a) - val(b)); return ok.length ? ok[0] : opts.sort((a, b) => val(b) - val(a))[0]; };
  while (p.money < 0) {
    const opts = myStores(p).filter(i => sellCheck(p, i));
    if (!opts.length) break; doSell(p, pick(opts, i => Math.floor(G.own[i].b[G.own[i].b.length - 1].c / 2))); sold++;
  }
  while (p.money < 0) {
    const opts = myProps(p).filter(i => mortgageCheck(p, i).ok);
    if (!opts.length) break; doMortgage(p, pick(opts, mortValue)); mort++;
  }
  return { sold, mort };
}

/* ---------- money ---------- */
function addMoney(p, amt, why, to) {
  if (!amt) return;
  p.money += amt;
  if (amt < 0) p.creditor = (to === undefined || to === null) ? null : to;
  if (why) log(`${p.name}: ${why} (${amt > 0 ? '+' : ''}${eur(amt)})`);
  if (window.floatMoney) floatMoney(p, amt);
  if (window.renderPlayers) renderPlayers();
}
function transfer(from, to, amt, why) { addMoney(from, -amt, why, to.i); addMoney(to, amt, why); }
/* Every player pays. By default the Water Works owner collects. opt.to: 'ww' | 'wt' | 'bank'. A kept Home tap filter skips one such payment. */
function everyonePays(amtOf, label, opt) {
  const to = (opt && opt.to) || 'ww';
  const ww = to === 'ww' ? wwOwner() : to === 'wt' ? (G.own[WT_IDX] && !G.P[G.own[WT_IDX].p].out ? G.P[G.own[WT_IDX].p] : null) : null;
  let collected = 0; const shielded = [];
  for (const q of alive()) {
    if (ww && q.i === ww.i) continue;
    const a = amtOf(q); if (a <= 0) continue;
    if (q.homeFilter > 0) { q.homeFilter--; shielded.push(q); continue; }
    addMoney(q, -a, label); collected += a;
  }
  if (ww && collected) addMoney(ww, collected, to === 'wt' ? 'Waste Treatment income' : 'Water Works income');
  return { collected, ww, shielded };
}
const shieldNote = r => r.shielded && r.shielded.length ? ` ${names(r.shielded)} skip${r.shielded.length > 1 ? '' : 's'} paying thanks to the Home tap filter card.` : '';
function checkRiver() {
  layoutPieces();
  if (G.pieces.some(x => x.loc >= 1) && window.queueTip) queueTip('pfas');
  if (!G.over && riverCount() >= G.LIMIT) G.over = { type: 'river' };
  return !!G.over;
}

/* ---------- PFAS from sales ---------- */
/* A visitor paid at one of the owner's stores. If it has a standard building, that sale makes PFAS. Building a standard building makes PFAS too. */
function emitPfas(owner, amount, i) {
  let m = emitMult(owner);
  if (i !== undefined && has('E1') && SP[i].t === 'store' && NONESS.includes(SP[i].g)) m *= 0.5;   // essential-use test: non-essential streets
  owner.acc += amount * m;
  const k = Math.floor(owner.acc + 1e-9); owner.acc -= k;
  const gate = has('L4');
  for (let n = 0; n < k; n++) addPiece(owner.i, gate ? 0 : 1);       // gate filters: straight into Filter waste
  owner.st.produced += k;
  if (k && has('L1')) { addMoney(owner, -TUNE.prodTax * k, 'Production tax'); G.fund += TUNE.prodTax * k; owner.st.fines += TUNE.prodTax * k; }
  if (k && gate) {
    const fee = TUNE.gateFee * k, wt = G.own[WT_IDX];
    if (wt && wt.p !== owner.i && !G.P[wt.p].out) transfer(owner, G.P[wt.p], fee, 'Storage fee'); else { addMoney(owner, -fee, 'Storage fee'); G.fund += fee; }
    owner.st.fines += fee;
  }
  return k;
}
/* where new PFAS goes, for messages */
const pfasDest = () => has('L4') ? 'go straight into Filter waste, for a storage fee' : 'enter the river';
function emitFromSale(owner, i) {
  if (!G.own[i].b.some(x => x.m === 'std')) return 0;
  return emitPfas(owner, TUNE.emit, i);
}

/* ---------- laws ---------- */
function enactLaw(id) {
  G.laws.active.push(id);
  if (id === 'G1') G.g1Left = 0;
  if (id === 'G4') alive().forEach(p => addMoney(p, -TUNE.g4, 'Support for alternatives (one-off)'));
  if (id === 'N12') G.retro = {};
  if (id === 'N16') {                                  // legacy pollution: grey PFAS first, then the ones in farms and town
    const pcs = G.pieces.filter(x => x.loc >= 1 && x.loc < 20).sort((a, b) => ((a.o < 0 ? 0 : 1) - (b.o < 0 ? 0 : 1)) || (isBillZone(b.loc) - isBillZone(a.loc)) || (b.loc - a.loc));
    pcs.slice(0, TUNE.legacyN).forEach(x => { x.loc = 0; });
    log(`Legacy Pollution Act: ${Math.min(TUNE.legacyN, pcs.length)} PFAS moved to Filter waste`);
    if (typeof layoutPieces === 'function') layoutPieces();
  }
  (LAWS[id].grps || []).forEach(g => { G.halfRound[g] = G.round + 1; });
  log(`Law in force: ${LAWS[id].t}`);
}
async function voteModal(id, mode) {
  const L = LAWS[id], players = alive(), votes = {};
  const rep = mode === 'repeal';
  const humans = players.filter(p => !p.bot), allBots = !humans.length;
  /* bots decide only after the people have read the law and voted */
  if (allBots) players.forEach(p => { votes[p.i] = botVote(p, id, rep) ? 'yes' : 'no'; });
  const body = `<p class="note">Everyone reads both sides, then votes. A majority YES ${rep ? 'repeals the law' : 'puts the law in force'}. A tie ${rep ? 'keeps it' : 'fails'}.${players.some(p => p.bot) ? ' The bots decide after you have voted.' : ''}</p>`
    + lawCardHTML(id, { rep }) + (has('N18') ? impactHTML(id, rep) : '')
    + players.map(p => `<div class="vrow"><div class="pav" style="--pc:${COL[p.i].c}">${p.icon}</div><div class="nm">${esc(p.name)}${p.bot ? ' <small class="botlbl">BOT</small>' : ''}</div>
        ${p.bot ? '<span class="note botwait">decides after you</span>' : ''}<button class="vbtn yes${votes[p.i] === 'yes' ? ' on' : ''}" data-p="${p.i}" data-v="yes" ${p.bot ? 'disabled hidden' : ''}>YES</button><button class="vbtn no${votes[p.i] === 'no' ? ' on' : ''}" data-p="${p.i}" data-v="no" ${p.bot ? 'disabled hidden' : ''}>NO</button></div>`).join('');
  await modal({
    kicker: rep ? 'HEARING · REPEAL VOTE' : 'LAW VOTE', title: rep ? `Repeal: ${L.t}?` : L.t, tone: 'law', wide: true, body,
    buttons: [{ id: 'count', label: 'Count the votes', cls: 'green', disabled: !allBots && humans.some(h => !votes[h.i]) }],
    auto: allBots ? { ms: 900, id: 'count' } : null,
    setup(card) {
      const go = card.querySelector('.mfoot .btn');
      card.querySelectorAll('.vbtn:not([disabled])').forEach(b => b.addEventListener('click', () => {
        const pi = b.dataset.p; votes[pi] = b.dataset.v;
        card.querySelectorAll(`.vbtn[data-p="${pi}"]`).forEach(x => x.classList.toggle('on', x === b));
        go.disabled = humans.some(h => !votes[h.i]);
      }));
    }
  });
  players.filter(p => p.bot).forEach(p => { if (!votes[p.i]) votes[p.i] = botVote(p, id, rep) ? 'yes' : 'no'; });
  const yes = Object.values(votes).filter(v => v === 'yes').length, no = players.length - yes;
  const passed = yes > no;
  const fx = [...LAWS[id].fx, ...lawPriceLines(id)];
  const outcome = rep ? (passed ? 'The law is repealed.' : 'The law stays.') : (passed ? 'It is now in force.' : 'It fails.' + (id === 'G1' ? ' ' + L.fail : ''));
  await modal({
    kicker: 'RESULT', title: passed ? (rep ? 'Repealed' : 'In force') : (rep ? 'Law stays' : 'Failed'), tone: passed ? 'money' : 'bad',
    body: `<div class="tally"><div class="y">${yes}<small>YES</small></div><div class="n">${no}<small>NO</small></div></div>
      <div class="vlist">${players.map(p => `<span class="vchip ${votes[p.i]}">${p.icon} ${esc(p.name)}: ${votes[p.i] === 'yes' ? 'YES' : 'NO'}</span>`).join('')}</div><p class="bigtext">${esc(L.t)}</p><p>${esc(outcome)}</p>${passed && !rep && fx.length ? `<div class="effect"><b>What changes:</b><ul>${fx.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${!passed && !rep ? '<p class="note">A tie also fails.</p>' : ''}`,
    buttons: [{ id: 'ok', label: 'Continue', cls: 'green' }],
    auto: allBots ? { ms: 1200, id: 'ok' } : null
  });
  return { yes, no, passed };
}
/* A law vote happens each time the last player has passed Pay day. A law space lets one player put a law in force alone. */
const lapComplete = () => alive().length > 0 && alive().every(p => G.lapPassed[p.i]);
async function runLawVote(id) {
  const res = await voteModal(id, 'pass');
  if (res.passed) enactLaw(id);
  else if (id === 'G1') { G.g1Left = 3; G.laws.deck.push('G1'); log('Foam ban failed: transition starts'); }
  else G.laws.disc.push(id);
  renderLaws(); renderPlayers(); renderTiles(); layoutPieces();
}
async function doVote() {                       // the Pay day vote
  G.laps++; G.lapPassed = {}; renderPlayers();
  if (G.noVote) { G.noVote = false; await say('The industry-funded study cancels this law vote.', 2200); return; }
  const [next] = takeLaws(1);
  if (!next) { await say('No laws are left to vote on.'); return; }
  await runLawVote(next);
}

/* ---------- round end ---------- */
async function doTransition() {
  if (G.g1Left > 0) { addPiece(-1, 1); G.g1Left--; layoutPieces(); await say('The foam transition adds 1 grey PFAS to the river (nobody’s colour).', 2200); }
  renderPlayers(); renderLaws();
}
async function doFlow() {
  if (!G.pieces.some(p => p.loc >= 1 && p.loc < 20)) return;          // nothing can flow: no pop-up at all
  await tip('flow');
  const faces = [2, 3, 3, 4, 4, 5], die = faces[rnd(6)], extra = G.extra + (has('L2') ? 1 : 0), mv = die + extra;
  await rollAnim('The Flow die', [{ faces, cls: 'flow' }], [die], extra ? `${die} + ${extra} extra = ${mv} spaces` : `${mv} space${mv > 1 ? 's' : ''}`);
  for (let s = 0; s < mv; s++) {
    let moved = false;
    G.pieces.forEach(pc => { if (pc.loc >= 1 && pc.loc < 20) { pc.loc++; moved = true; } });
    if (!moved) break;
    layoutPieces(); await sleep(330);
  }
  G.extra = 0;
}
async function doWaterWorks() {
  const town = shuffle(G.pieces.filter(p => p.loc >= 14 && p.loc <= 19));
  if (!town.length) return;
  const k = Math.min(2, town.length);
  town.slice(0, k).forEach(p => { p.loc = 0; });
  layoutPieces();
  await say(`The water works filters ${k} PFAS out of the town into Filter waste.`);
}
/* One lap statement: the fine (for your own PFAS) and the community bill (for PFAS on farms and in the town) in one pop-up. */
function calcBills() {
  const finePer = has('L1') ? 0 : (has('G2') ? TUNE.fineG2 : TUNE.fine) * (has('L2') ? 0.5 : 1);
  const rows = {}; alive().forEach(p => { rows[p.i] = { own: countOwn(p.i), fine: 0, bill: 0 }; });
  let fineTotal = 0, billTotal = 0, greyShare = 0;
  if (finePer) alive().forEach(p => { const r = rows[p.i]; r.fine = Math.round(r.own * finePer); fineTotal += r.fine; });
  const zone = G.pieces.filter(p => isBillZone(p.loc));
  const zm = n => (n >= 14 && n <= 19 && has('G6')) ? 1.75 : 1;
  let billNote = '';
  if (zone.length) {
    if (has('G2')) {
      const per = TUNE.billG2 * G.n / 4, owed = {}; let grey = 0;
      zone.forEach(pc => { const a = per * zm(pc.loc); if (pc.o >= 0 && !G.P[pc.o].out) owed[pc.o] = (owed[pc.o] || 0) + a; else grey += a; });
      for (const k in owed) rows[k].bill = Math.round(owed[k]);
      if (grey) { greyShare = Math.round(grey / alive().length); alive().forEach(p => { rows[p.i].bill += greyShare; }); }
      billNote = `Polluter pays: each PFAS on a farm or in the town is billed to its owner (${eur(TUNE.billG2 * G.n / 4)}).${greyShare ? ' Grey PFAS are split equally.' : ''}`;
    } else {
      const w = zone.reduce((s, pc) => s + zm(pc.loc), 0), share = Math.round(TUNE.bill * w);
      alive().forEach(p => { rows[p.i].bill = share; });
      billNote = `${zone.length} PFAS on farms or in the town. Every player pays the same ${eur(TUNE.bill)} per PFAS, whoever caused it.`;
    }
  }
  alive().forEach(p => { billTotal += rows[p.i].bill; });
  return { finePer, rows, fineTotal, billTotal, greyShare, billNote };
}
async function doBills() {
  const { finePer, rows, fineTotal, billTotal, billNote } = calcBills();
  if (!fineTotal && !billTotal) return;
  for (const p of alive()) {
    const r = rows[p.i];
    if (r.fine) { addMoney(p, -r.fine, 'Fine'); p.st.fines += r.fine; }
    if (r.bill) { addMoney(p, -r.bill, 'Community bill'); p.st.bill += r.bill; }
  }
  G.fund += fineTotal; if (has('L5')) G.fund += billTotal;
  layoutPieces();
  if (fineTotal) await tip('fine');
  if (billTotal) { await tip('bill'); flashZones(); }
  const table = `<table class="tbl"><tr><th>PLAYER</th><th>OWN PFAS IN THE RIVER</th><th>FINE</th><th>COMMUNITY BILL</th><th>TOTAL</th></tr>`
    + alive().map(p => { const r = rows[p.i], t = r.fine + r.bill; return `<tr><td>${p.icon} ${esc(p.name)}</td><td>${r.own}</td><td>${r.fine ? eur(r.fine) : '–'}</td><td>${r.bill ? eur(r.bill) : '–'}</td><td><b>${t ? eur(t) : '–'}</b></td></tr>`; }).join('') + '</table>';
  const fineNote = has('L1') ? 'No yearly fine: the production tax law is in force.' : `Fine: ${eur(finePer)} for each PFAS of your colour in the river${has('L2') ? ' (halved by the long-chain ban)' : ''}. Fines go into the Fund.`;
  await modal({
    kicker: 'END OF LAP · BILLS', title: 'Lap statement', tone: 'bad', wide: true,
    body: `${table}<p class="note" style="margin-top:10px">${esc(fineNote)}${billNote ? ' ' + esc(billNote) : ' No PFAS is on a farm or in the town, so there is no community bill.'}${has('L5') && billTotal ? ' The community bill goes into the Fund (compensation fund).' : ''}</p>`,
    buttons: [{ id: 'ok', label: 'Continue', cls: 'green' }], auto: humansLeft() ? null : { ms: 500, id: 'ok' }
  });
}
async function doHarbours() {
  if (has('G3') || !importLawCount()) return;
  const lines = [];
  alive().forEach(p => { const h = harbourCount(p); if (h) { const a = TUNE.imports * importLawCount() * h; addMoney(p, a, 'Harbour imports'); lines.push(`${p.name} ${eur(a)}`); } });
  if (lines.length) await say(`Imports avoid the national product bans. Harbour income: ${lines.join(', ')}.`, 2400);
}

/* law "Green public procurement": each PFAS-free building earns its owner a share of its street's building price */
const procureAmt = hc => Math.round(hc * TUNE.procure / 5) * 5;
async function doProcurement() {
  if (!has('L6')) return;
  const lines = [];
  alive().forEach(p => { const a = myStores(p).reduce((s, i) => s + G.own[i].b.filter(b => b.m === 'alt').reduce((t, b) => t + procureAmt(b.h), 0), 0); if (a) { addMoney(p, a, 'Green public procurement'); lines.push(`${p.name} ${eur(a)}`); } });
  if (lines.length) await say(`Governments buy PFAS-free products. Income for PFAS-free buildings: ${lines.join(', ')}.`, 2400);
}

/* ---------- jail (the Hearing corner) ---------- */
function goJailNow(p, reason) { p.jail = true; p.jailTries = 0; p.pos = 10; p.jailReason = reason; }
const JAIL_REASON_DOUBLES = 'Three doubles in a row: so many quick production runs look like secret dumping, and the inspectors arrest you.';

/* ---------- end of a lap: everyone has passed Pay day ---------- */
async function lapEnd(last) {
  await tip('lap');
  await say(`${last.name} is the last to pass Pay day. The river moves on, then everyone votes on a law.`, 2200);
  await doHarbours(); await doProcurement(); await doProtection(); await doGreenTrade();
  await doTransition(); if (checkRiver()) return;
  await doFlow(); if (checkRiver()) return;
  markZones();
  if (has('G6')) await doWaterWorks();
  markZones();
  await doDestroy(); await doZoneBonus(); await doRegister();
  await doBills(); await checkBankrupt(); if (G.over) return;
  await doResearch();
  await doVote();
  await updateEmergency(); await peekNow();
}

/* ---------- v8 laws ---------- */
const hearingFee = () => has('N8') ? TUNE.repealFee : TUNE.hearing;
/* a law whose "req" is not in force yet stays in the deck */
const lawOk = id => !LAWS[id].req || has(LAWS[id].req);
function takeLaws(n) {
  const out = [];
  let i = 0;
  while (out.length < n && i < G.laws.deck.length) { if (lawOk(G.laws.deck[i])) out.push(G.laws.deck.splice(i, 1)[0]); else i++; }
  return out;
}
const ZONES = [['Orchard farm', 5, 7], ['Farm', 10, 13], ['Town', 14, 19]];
const zoneCount = z => G.pieces.filter(x => x.loc >= z[1] && x.loc <= z[2]).length;
function markZones() { ZONES.forEach((z, k) => { if (zoneCount(z) > 0) G.zoneSeen[k] = true; }); }
async function doProtection() {                                   // N7 Industrial Protection Act
  if (!has('N7')) return;
  const lines = [];
  alive().forEach(p => { const a = myStores(p).reduce((s, i) => s + G.own[i].b.filter(b => b.m === 'std').reduce((t, b) => t + procureAmt(b.h), 0), 0); if (a) { addMoney(p, a, 'Industrial protection'); lines.push(`${p.name} ${eur(a)}`); } });
  if (lines.length) await say(`Industrial Protection Act: standard buildings earn money. ${lines.join(', ')}.`, 2400);
}
async function doGreenTrade() {                                   // N15 Green Trade Agreement
  if (!has('N15')) return;
  const lines = [];
  alive().forEach(p => { const h = harbourCount(p); if (h) { const a = TUNE.harbourBonus * h; addMoney(p, a, 'Green trade agreement'); lines.push(`${p.name} ${eur(a)}`); } });
  if (lines.length) await say(`Green Trade Agreement: harbour owners earn money. ${lines.join(', ')}.`, 2400);
}
async function doDestroy() {                                      // N1 Break the Forever Bond (and N5 Circular Economy Act)
  if (!has('N1')) return;
  const w = G.pieces.filter(x => x.loc === 0), k = Math.min(TUNE.destroyN, w.length);
  if (!k) return;
  shuffle(w).slice(0, k).forEach(x => { G.pieces.splice(G.pieces.indexOf(x), 1); });
  G.destroyed += k; layoutPieces();
  let msg = `${k} PFAS in Filter waste ${k === 1 ? 'is' : 'are'} destroyed for good.`;
  const wt = G.own[WT_IDX];
  if (has('N5') && wt && !G.P[wt.p].out) { const a = TUNE.circ * k; addMoney(G.P[wt.p], a, 'Circular economy'); msg += ` ${G.P[wt.p].name} owns Waste Treatment and receives ${eur(a)}.`; }
  await say(msg, 2400);
}
async function doZoneBonus() {                                    // N9 Clean Zone Bonus
  if (!has('N9')) return;
  const clean = ZONES.filter((z, k) => G.zoneSeen[k] && zoneCount(z) === 0);
  if (!clean.length) return;
  const a = TUNE.zoneBonus * clean.length;
  alive().forEach(p => addMoney(p, a, 'Clean zone bonus'));
  await say(`Clean Zone Bonus: ${clean.map(z => z[0]).join(', ')} ${clean.length === 1 ? 'is' : 'are'} clean again. Every player receives ${eur(a)}.`, 2400);
}
async function doRegister() {                                     // N19 Public PFAS register
  if (!has('N19')) return;
  const w = alive().filter(p => bldgs(p).length > 0 && !G.pieces.some(x => x.o === p.i && x.loc >= 1 && x.loc < 20));
  if (!w.length) return;
  w.forEach(p => addMoney(p, TUNE.registerBonus, 'Public PFAS register'));
  await say(`Public PFAS register: ${names(w)} ha${w.length > 1 ? 've' : 's'} no PFAS in the river, farms or town and receive${w.length > 1 ? '' : 's'} ${eur(TUNE.registerBonus)}.`, 2400);
}
const researchWanted = p => !p.research && p.money >= TUNE.researchFee + 300 && fullStreets(p).length > 0;
async function doResearch() {                                     // N10 Research Race
  if (!has('N10')) return;
  for (const p of alive()) {
    if (p.research || p.money < TUNE.researchFee + 100) continue;
    let yes;
    if (p.bot) yes = researchWanted(p);
    else yes = (await modal({
      kicker: 'RESEARCH RACE', title: `${p.name}: invest in research?`, tone: 'money',
      body: `<p>Pay <b>${eur(TUNE.researchFee)}</b> and roll a die. On <b>1 or 2</b> the research fails. On <b>3 or 4</b> your next PFAS-free building costs <b>20% less</b>. On <b>5 or 6</b> it costs <b>50% less</b>.</p><p class="note">You have ${eur(p.money)}. Discounts together never take a PFAS-free building below ${Math.round(TUNE.altFloor * 100)}% of its price.</p>`,
      buttons: [{ id: 'pay', label: `Pay ${eur(TUNE.researchFee)} and roll`, cls: 'green' }, { id: 'no', label: 'Skip', cls: 'ghost' }]
    })) === 'pay';
    if (!yes) continue;
    addMoney(p, -TUNE.researchFee, 'Research Race');
    const d = rnd(6) + 1; p.research = d <= 2 ? 0 : d <= 4 ? 0.8 : 0.5;
    if (!p.bot || humansLeft()) await say(`${p.name} rolls ${d}. ${p.research ? `The research works: the next PFAS-free building costs ${Math.round((1 - p.research) * 100)}% less.` : 'The research fails.'}`, 2200);
    renderPlayers();
  }
}
/* N12 Green Transition Grant: replace the top standard building of a store with a PFAS-free one for half the PFAS-free price */
function retroIndex(i) { const b = G.own[i].b; for (let k = b.length - 1; k >= 0; k--) if (b[k].m === 'std') return k; return -1; }
function retroCost(i) { return Math.max(5, Math.round(buildCost(GROUPS[SP[i].g].hc, 'alt', null) * 0.5 / 5) * 5); }
function retroCheck(p, i) {
  if (!has('N12')) return { ok: false, why: 'The Green Transition Grant is not in force.' };
  const o = G.own[i];
  if (!o || o.p !== p.i || SP[i].t !== 'store') return { ok: false, why: 'This is not your store.' };
  if (G.retro[p.i]) return { ok: false, why: 'You have used your grant.' };
  if (retroIndex(i) < 0) return { ok: false, why: 'There is no standard building here.' };
  const price = retroCost(i);
  if (p.money < price) return { ok: false, why: 'Not enough money.', price };
  return { ok: true, price };
}
function doRetrofit(p, i) {
  const c = retroCheck(p, i); if (!c.ok) return false;
  const k = retroIndex(i), o = G.own[i];
  addMoney(p, -c.price, `Green transition grant: ${STAGES[k]} at ${SP[i].name} replaced by a PFAS-free building`);
  o.b[k] = { m: 'alt', c: c.price, h: GROUPS[SP[i].g].hc }; G.retro[p.i] = true;
  log(`${p.name} retrofits ${SP[i].name}`);
  return true;
}
async function updateEmergency() {                                // N6 Environmental Emergency
  const was = G.emergency, n = G.pieces.filter(x => x.loc >= 1 && x.loc < 20).length;
  G.emergency = has('N6') && n >= TUNE.emergAt;
  if (G.emergency && !was) await say(`Environmental Emergency: ${n} PFAS in the river, farms and town. Standard buildings make 50% less PFAS this lap.`, 2600);
  renderLaws();
}
const peekExpo = () => { if (!G.expo.deck.length) G.expo.deck = shuffle(G.expo.disc.splice(0)); return EXPO_BY[G.expo.deck[0]]; };
async function peekNow() {                                        // N17 Right to Know
  if (!has('N17')) return;
  const c = peekExpo(); if (!c) return;
  await say(`Right to Know: the next Exposure card is “${c.t}”. ${c.text}`, 3200);
}
/* N18 Impact assessment: what each player pays per lap (fine + community bill) with and without the law */
function impactHTML(id, rep) {
  const saved = G.laws.active; let a, b;
  try {
    G.laws.active = saved; a = calcBills().rows;
    G.laws.active = rep ? saved.filter(x => x !== id) : [...saved, id]; b = calcBills().rows;
  } finally { G.laws.active = saved; }
  const tot = r => r.fine + r.bill, ps = alive();
  const rows = ps.map(p => `<tr><td>${p.icon} ${esc(p.name)}</td><td>${eur(tot(a[p.i]))}</td><td>${eur(tot(b[p.i]))}</td><td>${tot(b[p.i]) === tot(a[p.i]) ? '–' : (tot(b[p.i]) > tot(a[p.i]) ? '+' : '−') + eur(Math.abs(tot(b[p.i]) - tot(a[p.i])))}</td></tr>`).join('');
  const same = ps.every(p => tot(a[p.i]) === tot(b[p.i]));
  return `<div class="effect"><b>IMPACT ASSESSMENT</b><p class="note">Fine and community bill per lap, with the PFAS on the board now.${same ? ' This law does not change them.' : ''}</p>${same ? '' : `<table class="tbl"><tr><th>PLAYER</th><th>NOW</th><th>${rep ? 'IF REPEALED' : 'IF IN FORCE'}</th><th>CHANGE</th></tr>${rows}</table>`}</div>`;
}

/* ---------- bankruptcy ---------- */
/* Below zero: sell buildings (half price) and mortgage properties (half price). A person can do this by hand;
   a bot does it automatically. If even that cannot cover the debt, the player is out. */
async function humanRaise(p) {
  while (p.money < 0) {
    const can = saleValue(p) + mortPotential(p);
    const r = await modal({
      kicker: 'DEBT', title: `${p.name}, you owe ${eur(-p.money)}`, tone: 'bad',
      body: `<p>Your money is below zero. Sell buildings (you get half of what you paid) or mortgage properties (you get half of the price) to get back to €0 or more.</p>
        <p>You could raise up to <b>${eur(can)}</b> this way. If you cannot or will not pay, you go bankrupt and your properties go to the player you owed last (or the bank).</p>`,
      buttons: [{ id: 'manage', label: 'Sell or mortgage myself', cls: 'green' }, { id: 'auto', label: 'Do it for me', cls: 'yellow' }, { id: 'bust', label: 'Declare bankruptcy', cls: 'red' }]
    });
    if (r === 'manage') await openBuild(p, { debt: true });
    else if (r === 'auto') { const x = autoRaise(p); renderTiles(); renderPlayers(); renderFactories(); await say(`${p.name} sold ${x.sold} building${x.sold === 1 ? '' : 's'} and mortgaged ${x.mort} propert${x.mort === 1 ? 'y' : 'ies'}.`, 2200); }
    else break;
  }
}
async function checkBankrupt() {
  for (const p of G.P) {
    if (p.out || p.money >= 0) continue;
    const hopeless = p.money + saleValue(p) + mortPotential(p) < 0;
    if (!hopeless) {
      if (p.bot || !humansLeft()) {
        const x = autoRaise(p); renderTiles(); renderPlayers(); renderFactories();
        await say(`${p.name} was short of money: ${x.sold} building${x.sold === 1 ? '' : 's'} sold and ${x.mort} propert${x.mort === 1 ? 'y' : 'ies'} mortgaged, both at half price.`, 2600);
      } else await humanRaise(p);
    }
    if (p.money >= 0) continue;
    const cr = p.creditor != null && !G.P[p.creditor].out ? G.P[p.creditor] : null;
    p.out = true;
    const lost = myProps(p);
    lost.forEach(i => { const was = G.own[i]; if (cr) G.own[i] = { p: cr.i, b: [], mort: !!was.mort }; else delete G.own[i]; });
    log(`${p.name} is out of the game`);
    renderTiles(); renderPawns(); renderPlayers(); renderFactories();
    await modal({
      kicker: 'BANKRUPT', title: `${p.name} is out`, tone: 'bad',
      body: `<p>${esc(p.name)} cannot pay what is owed, even after selling every building and mortgaging every property.</p><p>${lost.length ? (cr ? `All ${lost.length} of their properties go to <b>${esc(cr.name)}</b>, who they owed last. Their buildings are gone, and properties that were mortgaged stay mortgaged.` : `All ${lost.length} of their properties go back to the bank.`) : 'They owned no properties.'} The PFAS they caused stay in the river.</p>`,
      buttons: [{ id: 'ok', label: 'Continue' }], auto: humansLeft() ? (p.bot ? { ms: 3500, id: 'ok' } : null) : { ms: 500, id: 'ok' }
    });
  }
  if (!G.over && alive().length === 1) G.over = { type: 'last', p: alive()[0] };
}

/* ---------- Exposure cards ---------- */
function drawExpo() {
  if (!G.expo.deck.length) G.expo.deck = shuffle(G.expo.disc.splice(0));
  return G.expo.deck.shift();
}
const EXPO_FX = {
  fish(p) {
    const poll = has('G2');
    const r = everyonePays(q => poll ? 15 * countOwn(q.i) : 50, 'Fish advisory');
    return (poll ? 'Everyone pays €15 per PFAS of their own colour.' : 'Every player pays €50.') + (r.ww && r.collected ? ` ${r.ww.name} owns the Water Works and collects ${eur(r.collected)}.` : '') + shieldNote(r);
  },
  rain() { G.extra++; return 'Heavy rain: at the next Flow die roll, every PFAS moves 1 extra space.'; },
  tap() {
    if (has('G6')) return 'The tighter standard is in force, so nobody pays.';
    const r = everyonePays(() => 60, 'Tap-water test');
    return 'Every player pays €60 towards new filters.' + (r.ww && r.collected ? ` ${r.ww.name} owns the Water Works and collects ${eur(r.collected)}.` : '') + shieldNote(r);
  },
  filterfail(p) { p.filterWeak = true; return `${p.name}'s next Filter card will only remove 1 PFAS.`; },
  leak() {
    if (has('N2')) return 'The Waste Storage Act is in force, so nothing leaks.';
    const w = G.pieces.filter(x => x.loc === 0);
    if (!w.length) return 'There is nothing in Filter waste yet, so nothing leaks.';
    const k = Math.min(has('L4') ? 2 : 1, w.length); shuffle(w).slice(0, k).forEach(x => { x.loc = 1; }); return `${k} PFAS leak${k > 1 ? '' : 's'} back from Filter waste to river space 1.`;
  },
  unknown() { if (has('G3')) return 'The group restriction covers it. Nothing is added.'; addPiece(-1, 1); return '1 grey PFAS enters the river. Nobody owns it, so nobody pays fines for it.'; },
  sue() {
    const c = alive().map(q => ({ q, n: countOwn(q.i) })), max = Math.max(...c.map(x => x.n));
    if (!max) return 'There is no PFAS in the river, so nobody is sued.';
    const losers = c.filter(x => x.n === max).map(x => x.q), amt = has('G2') ? 100 : 50;
    losers.forEach(l => alive().forEach(o => { if (o.i !== l.i) transfer(l, o, amt, 'Class action'); }));
    return `${names(losers)} ${losers.length > 1 ? 'have' : 'has'} the most PFAS and pay${losers.length > 1 ? '' : 's'} ${eur(amt)} to every other player.`;
  },
  leaked() {
    const c = alive().map(q => ({ q, n: stdCount(q) })), max = Math.max(...c.map(x => x.n));
    if (!max) return 'Nobody has a standard building, so nobody pays.';
    const losers = c.filter(x => x.n === max).map(x => x.q), amt = has('G3') ? 75 : 150;
    losers.forEach(l => addMoney(l, -amt, 'Leaked documents'));
    return `${names(losers)} ha${losers.length > 1 ? 've' : 's'} the most standard buildings and pay${losers.length > 1 ? '' : 's'} ${eur(amt)}.`;
  },
  inspect(p) {
    let tot = 0, s = 0, a = 0;
    myStores(p).forEach(i => G.own[i].b.forEach((b, k) => {
      const hotel = k === 4;
      if (b.m === 'std') { tot += hotel ? 90 : 30; s++; } else { tot += hotel ? 22 : 8; a++; }
    }));
    if (!s && !a) return `${p.name} has no buildings, so the inspectors find nothing to charge.`;
    addMoney(p, -tot, 'Health inspection');
    return `${p.name} pays ${eur(tot)}: ${s} standard and ${a} PFAS-free building${s + a > 1 ? 's' : ''}.`;
  },
  cleanup(p) {
    const s = stdCount(p), per = has('G2') ? 68 : 45;
    if (!s) return `${p.name} has no standard buildings, so nothing is owed.`;
    addMoney(p, -s * per, 'Clean-up order');
    return `${p.name} pays ${eur(s * per)}: ${eur(per)} for each of ${s} standard building${s > 1 ? 's' : ''}. PFAS-free buildings pay nothing.`;
  },
  dump(p) { goJailNow(p, 'Illegal dumping: inspectors caught PFAS waste being dumped at your site.'); return `${p.name} is sent to the Hearing (jail) for illegal dumping. No Pay day.`; },
  advance(p) {
    p.pos = 0; addMoney(p, PAYDAY * 2, 'Advance to Pay day'); G.lapPassed[p.i] = true;
    return `${p.name} moves straight to Pay day and collects ${eur(PAYDAY * 2)}.`;
  },
  boycott() {
    const g = rnd(GROUPS.length);
    if (has('E1') && NONESS.includes(g)) return `The roll is ${GROUPS[g].icon} ${GROUPS[g].n}. The essential-use test already restricts it, so nothing happens.`;
    G.boycott = g; return `The roll is ${GROUPS[g].icon} ${GROUPS[g].n}. Those stores earn nothing this round.`;
  },
  products() {
    const c = alive().map(q => ({ q, n: myStores(q).length })), max = Math.max(...c.map(x => x.n));
    if (!max) return 'Nobody owns a store yet, so nothing is added.';
    const w = c.filter(x => x.n === max).map(x => x.q);
    w.forEach(q => addPiece(q.i, 1));
    return `${names(w)} own${w.length > 1 ? '' : 's'} the most stores and add${w.length > 1 ? '' : 's'} 1 PFAS to the river.`;
  },
  precursor() {
    const w = alive().filter(q => G.pieces.some(x => x.o === q.i && x.loc > 5));
    if (!w.length) return 'Nobody has a PFAS past space 5, so nothing is added.';
    w.forEach(q => addPiece(q.i, 5));
    return `${names(w)} add 1 PFAS at space 5.`;
  },
  study() { if (has('N3')) return 'The Independent Science Act is in force, so the study changes nothing.'; G.noVote = true; return 'The next law decision, a vote or a law space, is cancelled.'; },
  wwup() {
    const k = has('G6') ? 2 : 1, town = shuffle(G.pieces.filter(x => x.loc >= 14 && x.loc <= 19)), m = Math.min(k, town.length);
    town.slice(0, m).forEach(x => { x.loc = 0; });
    const r = everyonePays(() => 30, 'Water works upgrade');
    return `${m} PFAS moved to Filter waste. Every player pays €30.` + (r.ww ? ` ${r.ww.name} owns the Water Works and collects ${eur(r.collected)}.` : '') + shieldNote(r);
  },
  short() { if (has('G3')) return 'The group restriction covers it. No extra move.'; G.extra++; return 'Short-chain PFAS move 1 extra space at the next Flow die roll.'; },
  rhine() {
    if (has('N4')) { const d = rnd(6) + 1; if (d > 2) return `The roll is ${d}. The Rhine Treaty works: no PFAS arrives this time.`; addPiece(-1, 1); return `The roll is ${d}. 1 grey PFAS arrives from upstream, even with the treaty.`; }
    addPiece(-1, 1); return '1 grey PFAS arrives from upstream at river space 1. The group restriction does not stop PFAS from abroad.';
  },
  eggs() {
    const poll = has('G2'), farm = G.pieces.filter(x => x.loc >= 10 && x.loc <= 13);
    if (!farm.length) return 'There is no PFAS in the farm zone, so nobody pays.';
    const r = everyonePays(q => 10 * (poll ? farm.filter(x => x.o === q.i).length : farm.length), 'Backyard eggs', { to: 'bank' });
    return (poll ? 'Every player pays €10 for each PFAS of their own colour in the farm zone.' : `Every player pays €10 for each of the ${farm.length} PFAS in the farm zone.`) + shieldNote(r);
  },
  airport() { if (has('G1')) return 'The foam ban is in force, so nothing is added.'; addPiece(-1, 1); return '1 grey PFAS enters the river. Nobody owns it.'; },
  buildstop() {
    const c = alive().map(q => ({ q, n: stdCount(q) })), max = Math.max(...c.map(x => x.n));
    if (!max) return 'Nobody has a standard building, so nobody is stopped.';
    const w = c.filter(x => x.n === max).map(x => x.q); w.forEach(q => { q.noBuildRound = G.round + 1; });
    return `${names(w)} ha${w.length > 1 ? 've' : 's'} the most standard buildings and cannot build next round.`;
  },
  seafoam() {
    const r = everyonePays(() => 20, 'Sea foam clean-up', { to: 'wt' });
    return 'Every player pays €20.' + (!r.ww ? ' Nobody owns Waste Treatment, so the money goes to the bank.' : r.collected ? ` ${r.ww.name} owns Waste Treatment and collects ${eur(r.collected)}.` : ` ${r.ww.name} owns Waste Treatment, but nobody else pays.`) + shieldNote(r);
  },
  wellclosed() {
    const o = wwOwner(), amt = has('G6') ? 150 : 75;
    if (!o) return 'Nobody owns the Water Works, so nobody pays.';
    addMoney(o, -amt, 'Well closed'); G.fund += amt;
    return `${o.name} owns the Water Works and pays ${eur(amt)} into the Fund.`;
  },
  dredging() {
    const who = alive().filter(q => harbourCount(q) > 0);
    if (!who.length) return 'Nobody owns a harbour, so nobody pays.';
    who.forEach(q => addMoney(q, -25 * harbourCount(q), 'Harbour dredging'));
    return who.map(q => `${q.name} pays ${eur(25 * harbourCount(q))}`).join(', ') + '.';
  },
  tvdoc() { G.mustLaw = true; return 'On the next law space, the player who lands there must put one of the two laws in force.'; },
  async lobby() {
    if (!has('G3')) return 'The group restriction is not in force, so the lobbying changes nothing.';
    await say('Industry lobbies Brussels against the group restriction. There is a repeal vote.', 2200);
    const res = await voteModal('G3', 'repeal');
    if (res.passed) { G.laws.active = G.laws.active.filter(x => x !== 'G3'); G.laws.deck.push('G3'); log('Law repealed by lobbying: ' + LAWS.G3.t); renderLaws(); renderPlayers(); renderTiles(); layoutPieces(); return 'The group restriction is repealed. It goes back to the bottom of the deck.'; }
    return 'The group restriction stays in force.';
  },
  birdeggs() { addPiece(-1, 10); return '1 grey PFAS is placed in the farm zone (space 10). Nobody owns it.'; },
  sludge() {
    const t = G.pieces.filter(x => x.loc >= 14 && x.loc <= 19);
    if (!t.length) return 'There is no PFAS in the town zone, so nothing is spread.';
    shuffle(t)[0].loc = 13; return '1 PFAS moves from the town zone back to the farm zone (space 13).';
  },
  homefilter(p) { p.homeFilter++; return `${p.name} keeps the card and skips the next card that makes every player pay.`; },
  breakthrough(p) { p.breakthrough++; return `${p.name} keeps the card. The next PFAS-free building costs 10% less.`; },
  clean(p, choice) {
    if (choice === 'use') { p.cleanLeft = 2; return `${p.name}'s standard buildings add half the PFAS for 2 rounds.`; }
    p.cleanCards++; return `${p.name} keeps the card and can use it on a later turn.`;
  }
};

/* ---------- Support cards ---------- */
function drawSup() {
  if (!G.sup.deck.length) G.sup.deck = shuffle(G.sup.disc.splice(0));
  return G.sup.deck.shift();
}
const SUP_FX = {
  grant(p) { addMoney(p, 100, 'Transition grant'); return `${p.name} collects ${eur(100)}.`; },
  refund(p) { addMoney(p, 60, 'Tax refund'); return `${p.name} collects ${eur(60)}.`; },
  greenbonus(p) {
    let tot = 0, n = 0;
    myStores(p).forEach(i => G.own[i].b.forEach((b, k) => { if (b.m === 'alt') { tot += greenBonusAmt(b.h) * (k === 4 ? 3 : 1); n++; } }));
    if (!n) return `${p.name} has no PFAS-free building, so there is no bonus.`;
    addMoney(p, tot, 'Green bonus'); return `${p.name} collects ${eur(tot)} for ${n} PFAS-free building${n > 1 ? 's' : ''}.`;
  },
  contract(p) { const a = altCount(p) ? 120 : 80; addMoney(p, a, 'Clean-up contract'); return `${p.name} collects ${eur(a)}${altCount(p) ? ' (a PFAS-free building earns the higher fee)' : ''}.`; },
  export(p) {
    const n = Math.min(3, myStores(p).filter(i => G.own[i].b.some(b => b.m === 'alt')).length);
    if (!n) return `${p.name} has no store with a PFAS-free building, so there is no deal.`;
    addMoney(p, 30 * n, 'Export deal'); return `${p.name} collects ${eur(30 * n)} for ${n} store${n > 1 ? 's' : ''}.`;
  },
  prize(p) {
    const min = Math.min(...alive().map(q => countOwn(q.i))), win = countOwn(p.i) === min, a = win ? 100 : 30;
    addMoney(p, a, 'Research prize'); return win ? `${p.name} has the fewest PFAS in the river and collects ${eur(a)}.` : `${p.name} does not have the fewest PFAS, so the prize is only ${eur(a)}.`;
  },
  whistle(p) {
    const c = alive().map(q => ({ q, n: countOwn(q.i) })), max = Math.max(...c.map(x => x.n));
    const payers = c.filter(x => x.n === max && x.q.i !== p.i).map(x => x.q);
    if (!max || countOwn(p.i) === max || !payers.length) { addMoney(p, 20, 'Whistleblower reward'); return `${p.name} collects ${eur(20)} from the bank.`; }
    payers.forEach(q => transfer(q, p, 40, 'Whistleblower reward'));
    return `${names(payers)} ha${payers.length > 1 ? 've' : 's'} the most PFAS and pay${payers.length > 1 ? '' : 's'} ${p.name} ${eur(40)}${payers.length > 1 ? ' each' : ''}.`;
  },
  storage(p) {
    const own = G.pieces.filter(x => x.o === p.i && x.loc >= 1).sort((a, b) => (isBillZone(b.loc) - isBillZone(a.loc)) || (b.loc - a.loc));
    if (!own.length) return `${p.name} has no PFAS in the river, so there is nothing to store.`;
    own.slice(0, 2).forEach(x => { x.loc = 0; });
    return `${Math.min(2, own.length)} of ${p.name}'s PFAS move to Filter waste. They are stored, not destroyed.`;
  },
  filtergift(p) { p.filters++; return `${p.name} takes a Filter card.`; },
  sub1(p) { p.subsidy += 1; return `${p.name} keeps the card. The next PFAS-free building costs 50% less.`; },
  sub2(p) { p.subsidy += 2; return `${p.name} keeps the card. The next 2 PFAS-free buildings cost 50% less each.`; },
  sub3(p) { p.subsidy += 3; return `${p.name} keeps the card. The next 3 PFAS-free buildings cost 50% less each.`; }
};

/* ---------- filter cards ---------- */
async function useFilter(p) {
  const own = G.pieces.filter(x => x.o === p.i && x.loc >= 1)
    .sort((a, b) => (isBillZone(b.loc) - isBillZone(a.loc)) || (b.loc - a.loc));
  if (!own.length) return 'You have no PFAS in the river to filter.';
  const k = p.filterWeak ? 1 : (has('N11') ? TUNE.filterUp : 2); p.filterWeak = false; p.filters--;
  own.slice(0, k).forEach(x => { x.loc = 0; });
  let msg = `${p.name} filters ${Math.min(k, own.length)} PFAS into Filter waste. They are stored, not destroyed.`;
  const wt = G.own[WT_IDX];
  if (wt && wt.p !== p.i && !G.P[wt.p].out) { transfer(p, G.P[wt.p], 75, 'Disposal fee'); msg += ` ${G.P[wt.p].name} owns Waste Treatment and earns a €75 disposal fee.`; }
  if (has('N14')) { addMoney(p, TUNE.cleanReward, 'Clean-up reward'); msg += ` Clean-up reward: ${p.name} receives ${eur(TUNE.cleanReward)}.`; }
  layoutPieces(); renderPlayers();
  return msg;
}
