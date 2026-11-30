'use strict';
/* ---------- Turn flow, landing on spaces, setup, end of game ---------- */

function renderAll() { renderTiles(); renderPlayers(); renderTurn(); renderLaws(); renderFactories(); layoutPieces(); renderPawns(); }

const UNDO_SIG = { undo: true };
const waitRoll = async () => { await new Promise(r => { UI.rollResolve = r; setPhase('pre'); }); if (UI.undoPending) throw UNDO_SIG; };
const waitEnd = async () => { await new Promise(r => { UI.endResolve = r; setPhase('post'); }); if (UI.undoPending) throw UNDO_SIG; };

/* ----- undo: snapshots of the game, kept for the current person's turn only ----- */
const UNDO_STEPS = 3;
const UNDO = { stack: [], rolls: [], replay: [], doubles: 0, budget: UNDO_STEPS, restored: null };
const snapState = () => JSON.stringify(G, (k, v) => (k === 'pawn' || k === 'el') ? undefined : v);
function pushUndo(phase) {
  if (!G || cur().bot) return;
  const s = snapState(), top = UNDO.stack[UNDO.stack.length - 1];
  if (s !== UNDO.restored) UNDO.budget = UNDO_STEPS;                 // something new happened: 3 undos are available again
  if (top && top.s === s && top.phase === phase && top.nr === UNDO.rolls.length) return;
  UNDO.stack.push({ s, phase, doubles: UNDO.doubles, nr: UNDO.rolls.length });
  while (UNDO.stack.length > 12) UNDO.stack.shift();
}
function undoTarget() {                       // the latest snapshot that differs from how things are now
  if (UNDO.budget <= 0) return null;
  if (!G || G.over || cur().bot || !(UI.rollResolve || UI.endResolve) || (UI.phase !== 'pre' && UI.phase !== 'post')) return null;
  const s = snapState();
  for (let k = UNDO.stack.length - 1; k >= 0; k--) {
    const e = UNDO.stack[k];
    if (e.s === s && e.phase === UI.phase && e.nr === UNDO.rolls.length) continue;
    return k;
  }
  return null;
}
function renderUndo() {
  const b = $('#undoBtn'); if (!b) return;
  b.disabled = !(UI.phase === 'pre' || UI.phase === 'post') || undoTarget() === null;
}
function doUndo() {
  const k = undoTarget(); if (k === null) return;
  const t = UNDO.stack[k]; UNDO.stack.length = k + 1;      // the snapshot we return to stays as the new base
  UNDO.budget--; UNDO.restored = t.s;
  const old = G;
  old.pieces.forEach(pc => pc.el && pc.el.remove());
  G = JSON.parse(t.s);
  G.P.forEach((p, i) => { p.pawn = old.P[i].pawn; });
  G.pieces.forEach(pc => { makePieceEl(pc); pc.fresh = true; });
  UNDO.replay = []; UNDO.rolls = UNDO.rolls.slice(0, t.nr);          // the dice are thrown again after an undo
  UNDO.resume = { phase: t.phase, doubles: t.doubles };
  UI.undoPending = true; releaseWaits();
}
const releaseWaits = () => {
  ['rollResolve', 'endResolve'].forEach(k => { if (UI[k]) { const r = UI[k]; UI[k] = null; r(); } });
};
/* a bot's info card closes by itself after a while. When only bots are left it closes quickly. */
const botAuto = (p, ms, id) => humansLeft() ? (p && p.bot ? { ms, id } : null) : { ms: 450, id };
/* law decisions never close by themselves while a person is playing: people need time to read */
const lawAuto = id => humansLeft() ? null : { ms: 450, id };

async function movePawn(p, steps) {
  for (let s = 0; s < steps; s++) {
    p.pos = (p.pos + 1) % SP.length;
    if (p.pos === 0) { addMoney(p, PAYDAY, 'Pay day'); G.lapPassed[p.i] = true; renderPlayers(); }
    renderPawns(); await sleep(200);
  }
  await sleep(300);
}

/* ----- spaces ----- */
async function landProperty(p, s) {
  const i = s.i, o = G.own[i];
  if (s.t === 'harbour') await tip('harbour'); else if (s.t === 'util') await tip('util');
  if (!o) {
    const price = priceOf(i);
    let choice;                                           // 'buy' or 'auction'
    if (p.money < price) {
      choice = 'auction';
      if (p.bot) await say(`${p.name} lands on ${s.name} (${eur(price)}) but cannot afford it. It goes to auction.`, 1800);
      else await modal({
        kicker: `FOR SALE · ${p.name}`, title: s.name, tone: 'money',
        body: propInfo(i) + `<p>It costs <b>${eur(price)}</b> and you have ${eur(p.money)}, so you cannot buy it. It goes to <b>auction</b>. Everyone can bid, including you.</p>`,
        buttons: [{ id: 'ok', label: 'Start the auction', cls: 'yellow' }]
      });
    } else if (p.bot) choice = botWantsBuy(p, i) ? 'buy' : 'auction';
    else {
      const r = await modal({
        kicker: `FOR SALE · ${p.name}`, title: s.name, tone: 'money',
        body: propInfo(i) + `<p>Buy it for <b>${eur(price)}</b>? You have ${eur(p.money)}. Or <b>auction</b> it: everyone can bid, including you, and the highest bid wins.</p>`,
        buttons: [{ id: 'buy', label: `Buy · ${eur(price)}`, cls: 'green' }, { id: 'auction', label: 'Auction it', cls: 'yellow' }]
      });
      choice = r === 'buy' ? 'buy' : 'auction';
    }
    if (choice === 'buy') {
      G.own[i] = { p: p.i, b: [] }; addMoney(p, -price, `Bought ${s.name}`); renderTiles(); renderPlayers();
      if (p.bot) await say(`${p.name} buys ${s.name} for ${eur(price)}.`, 1800);
    } else {
      if (p.bot && p.money >= price) await say(`${p.name} auctions ${s.name}.`, 1300);
      await runAuction(p, i);
    }
    return;
  }
  if (o.p === p.i) { await say(`${p.name} owns ${s.name}, so there is nothing to pay.`, 1600); return; }
  const owner = G.P[o.p], amt = rentOf(i); let txt;
  if (o.mort) { await say(`${s.name} is mortgaged, so ${owner.name} collects no rent.`, 1900); return; }
  if (s.t === 'store') {
    const n = o.b.length, what = n ? `${STAGES[n - 1]} (stage ${n})` : (streetOwner(s.g) === o.p ? 'no buildings, but the owner has the whole street (double rent)' : 'no buildings');
    txt = amt ? `${p.name} buys something at ${s.name} and pays ${owner.name} ${eur(amt)} rent. Buildings there: ${what}.`
      : `${p.name} lands on ${s.name}. The boycott means ${owner.name} earns nothing this round.`;
  } else if (s.t === 'harbour') txt = `${p.name} pays ${owner.name} ${eur(amt)} for using the harbour (${harbourCount(owner)} harbour${harbourCount(owner) > 1 ? 's' : ''} owned).`;
  else txt = `${p.name} pays ${owner.name} ${eur(amt)} at ${s.name}: ${utilCount(owner) >= 2 ? 10 : 4} times the dice roll of ${G.lastSum}.`;
  if (amt) { transfer(p, owner, amt, `Rent at ${s.name}`); p.st.rentOut += amt; owner.st.rentIn += amt; }
  let k = 0;
  if (s.t === 'store' && amt) k = emitFromSale(owner, i);
  if (k) txt += ` A standard building sells the product, and that makes ${k} PFAS. They ${pfasDest()}.`;
  else if (s.t === 'store' && amt && o.b.some(b => b.m === 'std')) txt += ' This store has a standard building, but the laws in force cut its PFAS, so none is added this time.';
  await say(txt, k ? 3000 : 2300);
  if (k) { layoutPieces(); checkRiver(); }
}

async function landExposure(p) {
  await tip('exposure');
  const id = drawExpo(), c = EXPO_BY[id];
  let buttons = [{ id: 'ok', label: 'OK', cls: 'yellow' }];
  if (id === 'clean') buttons = [{ id: 'use', label: 'Use it now', cls: 'green' }, { id: 'keep', label: 'Keep for later', cls: 'yellow' }];
  else if (c.keep) buttons = [{ id: 'keep', label: 'Keep this card', cls: 'green' }];
  const r = await modal({ kicker: `EXPOSURE CARD · ${p.name}`, title: c.t, tone: 'exp', body: expoCardBody(c), buttons, auto: botAuto(p, 4200, id === 'clean' ? 'use' : buttons[0].id) });
  const msg = await EXPO_FX[id](p, r);
  if (!c.keep) G.expo.disc.push(id);
  renderPlayers(); renderTurn(); renderFactories(); renderTiles(); layoutPieces(); renderPawns();
  await say(msg, 2700);
  checkRiver();
}

async function landSupport(p) {
  await tip('support');
  const id = drawSup(), c = SUP_BY[id];
  const buttons = c.keep ? [{ id: 'keep', label: 'Keep this card', cls: 'green' }] : [{ id: 'ok', label: 'Collect', cls: 'green' }];
  await modal({ kicker: `SUPPORT CARD · ${p.name}`, title: c.t, tone: 'money', body: expoCardBody(c), buttons, auto: botAuto(p, 4200, buttons[0].id) });
  const msg = SUP_FX[id](p);
  if (!c.keep) G.sup.disc.push(id);
  renderPlayers(); renderTurn(); renderFactories(); renderTiles(); layoutPieces(); renderPawns();
  await say(msg, 2700);
}

/* Clean-up day: one of your own PFAS goes to Filter waste for free (two if you have no standard building). Stored, not destroyed. */
async function landCleanup(p) {
  await tip('cleanup');
  const own = G.pieces.filter(x => x.o === p.i && x.loc >= 1).sort((a, b) => (isBillZone(b.loc) - isBillZone(a.loc)) || (b.loc - a.loc));
  const k = stdCount(p) === 0 ? 2 : 1;
  let msg;
  if (!own.length) msg = `${p.name} lands on Clean-up day, but has no PFAS in the river to clean up.`;
  else {
    own.slice(0, k).forEach(x => { x.loc = 0; });
    const m = Math.min(k, own.length);
    msg = `Clean-up day: ${m} of ${p.name}'s PFAS ${m === 1 ? 'moves' : 'move'} to Filter waste for free${k === 2 ? ' (no standard buildings, so two)' : ''}. They are stored, not destroyed.`;
  }
  layoutPieces(); renderPlayers();
  await say(msg, 2400);
}

/* Law space: the player picks one of two laws, or none. It is in force straight away. No vote. */
async function landLaw(p) {
  await tip('law');
  if (G.noVote) { G.noVote = false; await say(`${p.name} lands on a law space, but the industry-funded study cancels this law decision.`, 2600); return; }
  const draw = takeLaws(2); let pick;
  if (!draw.length) { await say('No laws are left in the deck.', 1600); return; }
  if (p.bot) {
    /* people read both laws first, and press Continue. Only then does the bot decide. */
    if (humansLeft()) await modal({
      kicker: `LAW SPACE · ${p.name} (bot)`, title: `${p.name} draws 2 laws`, tone: 'law', wide: true,
      buttons: [{ id: 'ok', label: 'Continue: let the bot decide', cls: 'green' }],
      body: `<p class="note">${esc(p.name)} will pick 1 of these laws, or none. Read them first. The bot decides when you press Continue.</p><div class="lawpair">${draw.map(id => `<div class="lawcard">${lawInner(id, { mode: 'pick' })}</div>`).join('')}</div>`
    });
    pick = botLawPick(p, draw) || (G.mustLaw ? draw[rnd(draw.length)] : 'none');
  } else {
    pick = await modal({
      kicker: `LAW SPACE · ${p.name}`, title: 'Pick 1 law to put in force', tone: 'law', wide: true,
      buttons: G.mustLaw ? [] : [{ id: 'none', label: 'Pick no law', cls: 'ghost' }],
      body: `<p class="note">${esc(p.name)} decides alone, with no vote. The law is in force straight away. The other law goes back to the bottom of the deck.${G.mustLaw ? ' <b>The TV investigation forces a choice: you must pick one law.</b>' : ''}</p>
        <div class="lawpair">${draw.map(id => `<div class="lawcard">${lawInner(id, { mode: 'pick' })}<button class="btn" type="button" data-pick="${id}">Put this law in force</button></div>`).join('')}</div>`,
      setup(card, close) { card.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => close(b.dataset.pick); }); }
    });
  }
  G.mustLaw = false;
  draw.filter(id => id !== pick).forEach(id => G.laws.deck.push(id));
  if (pick === 'none') { await say(`${p.name} puts no law in force.`, 2200); return; }
  enactLaw(pick);
  renderLaws(); renderPlayers(); renderTiles(); layoutPieces();
  await modal({
    kicker: `LAW IN FORCE · chosen by ${p.name}`, title: LAWS[pick].t, tone: 'money', wide: false,
    body: lawInner(pick, { mode: 'info', notitle: true }), buttons: [{ id: 'ok', label: 'Continue', cls: 'green' }], auto: lawAuto('ok')
  });
}

/* The Hearing: pay a fee and choose a law in force to repeal. No vote. The law goes back to the bottom of the deck. */
async function hearing(p) {
  await tip('hearing');
  if (!G.laws.active.length) { if (!p.bot) await say(`${p.name} is at the Hearing. There is no law to repeal yet.`, 1900); return; }
  if (p.money < hearingFee()) { if (!p.bot) await say(`${p.name} is at the Hearing but cannot pay the ${eur(hearingFee())} fee.`, 1900); return; }
  let r;
  if (p.bot) r = botRepealPick(p);
  else r = await modal({
    kicker: `HEARING · ${p.name}`, title: 'Repeal a law?', tone: 'law',
    body: `<p>Pay <b>${eur(hearingFee())}</b> and choose one law in force to repeal. There is <b>no vote</b>: you decide alone. The law goes back to the bottom of the deck, so it can come up again later.</p>`,
    buttons: [...G.laws.active.map(id => ({ id, label: LAWS[id].t })), { id: 'no', label: 'No thanks', cls: 'ghost' }]
  });
  if (!r || r === 'no') return;
  addMoney(p, -hearingFee(), 'Hearing fee');
  G.laws.active = G.laws.active.filter(x => x !== r); G.laws.deck.push(r); log(`Law repealed: ${LAWS[r].t}`);
  renderLaws(); renderPlayers(); renderTiles(); layoutPieces();
  await say(`${p.name} pays ${eur(hearingFee())} at the Hearing and repeals “${LAWS[r].t}”. It goes back to the bottom of the deck.`, 3200);
}

async function fundCorner(p) {
  await tip('fund');
  const half = Math.floor(G.fund / 2); G.fund -= half; if (half) addMoney(p, half, 'Fund');
  const own = G.pieces.filter(x => x.o === p.i && x.loc >= 1).sort((a, b) => (isBillZone(b.loc) - isBillZone(a.loc)) || (b.loc - a.loc));
  let msg = half ? `${p.name} takes ${eur(half)} from the Fund.` : `${p.name} lands on the Fund, but it is empty.`;
  if (own.length) { own[0].loc = 0; msg += ' One of their PFAS goes to Filter waste for free.'; }
  layoutPieces();
  await say(msg, 2400);
}

async function labCorner(p) {
  await tip('lab');
  if (p.money < TUNE.filter) { if (!p.bot) await say(`${p.name} is at the Lab but cannot afford a Filter card (${eur(TUNE.filter)}).`, 1900); return; }
  let buy;
  if (p.bot) buy = botBuysFilter(p);
  else {
    const r = await modal({
      kicker: `LAB · ${p.name}`, title: 'Filter card', tone: 'water',
      body: `<p>A Filter card moves up to 2 of your own PFAS from the river to Filter waste. They are stored, <b>not destroyed</b>, and your buildings keep making more.</p><p>Price: <b>${eur(TUNE.filter)}</b>. You have ${eur(p.money)}.</p>`,
      buttons: [{ id: 'buy', label: `Buy for ${eur(TUNE.filter)}`, cls: 'green' }, { id: 'no', label: 'No thanks', cls: 'ghost' }]
    });
    buy = r === 'buy';
  }
  if (buy) { addMoney(p, -TUNE.filter, 'Filter card'); p.filters++; renderTurn(); renderPlayers(); if (p.bot) await say(`${p.name} buys a Filter card.`, 1500); }
}

async function resolveSpace(p) {
  const s = SP[p.pos];
  if (s.t === 'store' || s.t === 'harbour' || s.t === 'util') return landProperty(p, s);
  if (s.t === 'exp') return landExposure(p);
  if (s.t === 'sup') return landSupport(p);
  if (s.t === 'law') return landLaw(p);
  if (s.t === 'clean') return landCleanup(p);
  if (s.k === 'payday') { addMoney(p, PAYDAY, 'Pay day (exact landing)'); return say(`${p.name} lands exactly on Pay day and collects ${eur(PAYDAY * 2)}: ${eur(PAYDAY)} for passing plus ${eur(PAYDAY)} for landing.`, 2400); }
  if (s.k === 'hearing') return hearing(p);
  if (s.k === 'fund') return fundCorner(p);
  if (s.k === 'lab') return labCorner(p);
}

/* ----- bots: what they do before and after rolling ----- */
async function botBuildStep(p) {
  if (botRetrofit(p)) { renderTiles(); renderPlayers(); renderFactories(); await say(`${p.name} uses the Green Transition Grant: a standard building becomes PFAS-free.`, 2000); }
  const n = botBuildAll(p), k = G.botBuildPfas || 0;
  if (n) {
    renderTiles(); renderPlayers(); renderFactories(); layoutPieces();
    await say(`${p.name} builds ${n} building${n > 1 ? 's' : ''}.${k ? ` The standard ones make ${k} PFAS, which ${pfasDest()}.` : ''}`, k ? 2600 : 1900);
    checkRiver();
  }
}
async function botFilterUse(p) {
  if (!botFilterStep(p)) return;
  await say(await useFilter(p), 2200);
}

/* ----- jail: the Hearing corner ----- */
async function goJail(p, reason) {
  goJailNow(p, reason); renderPawns(); renderPlayers();
  await modal({
    kicker: `GO TO JAIL · ${p.name}`, title: 'Held at the Hearing', tone: 'bad',
    body: `<p class="bigtext">${esc(reason)}</p><p>${esc(p.name)} moves to the Hearing corner and does <b>not</b> collect Pay day. Your turn ends.</p>
      <p class="note">Getting out: on your next turns pay ${eur(TUNE.jailFee)} and roll as normal, or roll for a double (a double frees you, and you move that many spaces). After 3 tries without a double you pay ${eur(TUNE.jailFee)} and move. In jail you can still collect rent, build, trade and mortgage.</p>`,
    buttons: [{ id: 'ok', label: 'Continue', cls: 'yellow' }], auto: botAuto(p, 5000, 'ok')
  });
}
async function jailChoice(p) {              // before the roll: pay to get out?
  const fee = TUNE.jailFee, canPay = p.money >= fee; let pay;
  if (p.bot) pay = canPay && p.money >= 400;
  else {
    const r = await modal({
      kicker: `JAIL · ${p.name} · try ${p.jailTries + 1} of 3`, title: 'You are held at the Hearing', tone: 'bad',
      body: `<p>${esc(p.jailReason || '')}</p><p>Pay <b>${eur(fee)}</b> and you roll and move as normal. Or roll for a <b>double</b>: a double frees you and you move that many spaces (no extra roll). After 3 tries without a double you pay ${eur(fee)} and move.</p>`,
      buttons: [{ id: 'pay', label: `Pay ${eur(fee)} and roll`, cls: 'green', disabled: !canPay }, { id: 'roll', label: 'Roll for a double', cls: 'yellow' }]
    });
    pay = r === 'pay';
  }
  if (pay) { addMoney(p, -fee, 'Paid to leave jail'); p.jail = false; p.jailTries = 0; renderPlayers(); await say(`${p.name} pays ${eur(fee)} and is out of jail.`, 1700); }
}

/* ----- tips: a short explanation the first time something new happens ----- */
async function flushTips() { while (G && G.tipQueue.length) await tip(G.tipQueue.shift()); }

/* ----- turns and rounds ----- */
async function playTurn(p, resume) {
  G.turn = p.i;
  if (!resume) { UNDO.stack = []; UNDO.rolls = []; UNDO.replay = []; UNDO.budget = UNDO_STEPS; UNDO.restored = null; }
  renderPlayers(); renderTurn(); renderPawns();
  if (!resume && (G.round > 1 || p.i !== 0)) await say(`${p.name}, it’s your turn`, 800);
  let doubles = resume ? resume.doubles : 0, again = true;
  if (resume && resume.phase === 'post') again = false;
  while (again && !G.over) {
    again = false;
    if (p.bot) {
      setPhase('busy', '');
      await sleep(350);
      await botFilterUse(p); await botTradeStep(p); botMortStep(p); await botBuildStep(p);
    } else { UNDO.doubles = doubles; pushUndo('pre'); await waitRoll(); }
    await flushTips();
    if (G.over) return;
    if (p.jail) await jailChoice(p);
    let [a, b] = [1 + rnd(6), 1 + rnd(6)];          // new dice every time, also after an undo
    if (!p.bot) UNDO.rolls.push([a, b]);
    const f = [1, 2, 3, 4, 5, 6], dbl = a === b;
    G.lastSum = a + b;
    await rollAnim(`${p.name} rolls`, [{ faces: f }, { faces: f }], [a, b], `${a} + ${b} = ${a + b}${dbl ? ' · DOUBLE!' : ''}`);
    showLastRoll(a, b);
    let move = true;
    if (p.jail) {                                   // still in jail: this roll is a try for a double
      if (dbl) { p.jail = false; p.jailTries = 0; renderPlayers(); await say(`${p.name} rolls a double and is free! They move ${a + b}.`, 2000); }
      else {
        p.jailTries++;
        if (p.jailTries >= 3) { addMoney(p, -TUNE.jailFee, 'Paid to leave jail'); p.jail = false; p.jailTries = 0; renderPlayers(); await say(`No double after 3 tries. ${p.name} pays ${eur(TUNE.jailFee)} and moves ${a + b}.`, 2300); }
        else { move = false; await say(`${p.name} rolls no double and stays in jail (try ${p.jailTries} of 3).`, 2100); }
      }
    } else if (dbl) {
      doubles++; await tip('doubles');
      if (doubles >= 3) { move = false; await goJail(p, JAIL_REASON_DOUBLES); }
      else again = true;
    }
    if (move) { await movePawn(p, a + b); await resolveSpace(p); }
    await flushTips();
    await checkBankrupt();
    if (!G.over && lapComplete()) await lapEnd(p);
    if (G.over || p.out) return;
    if (p.jail) again = false;
    if (again) await say(`${p.name} rolled a double and rolls again!`, 1700);
  }
  if (p.bot) { await botBuildStep(p); await botFilterUse(p); await flushTips(); }
  else { UNDO.doubles = doubles; pushUndo('post'); await waitEnd(); }
}
/* a round (everyone has had a turn) now only does quiet bookkeeping. The river, fines and bills wait for the end of the lap. */
function endRound() {
  alive().forEach(p => { if (p.cleanLeft > 0) p.cleanLeft--; });
  renderPlayers(); renderLaws();
}
const netWorth = p => p.money + myProps(p).reduce((s, i) => s + (G.own[i].mort ? mortValue(i) : priceOf(i)) + (SP[i].t === 'store' ? G.own[i].b.reduce((t, b) => t + b.h / 2, 0) : 0), 0);
async function run() {
  await say(`Everyone starts with ${eur(TUNE.start)}. Buy streets, build factories and put the others out of business. But if the river fills, everybody loses.`, 3000);
  let resume = null;
  while (!G.over) {
    try { await playTurn(cur(), resume); resume = null; }
    catch (e) {
      if (e !== UNDO_SIG) throw e;
      resume = UNDO.resume; UI.undoPending = false;
      renderAll();
      const lr = UNDO.rolls[UNDO.rolls.length - 1];
      if (lr) showLastRoll(lr[0], lr[1]); else $('#lastRoll').innerHTML = '';
      continue;
    }
    if (G.over) break;
    let t = G.turn, wrapped = false;
    for (let k = 0; k < G.n; k++) { t++; if (t >= G.n) { t = 0; wrapped = true; } if (!G.P[t].out) break; }
    if (wrapped) {
      setPhase('busy', '');
      endRound();
      G.round++; G.boycott = null;
      if (G.round > TUNE.maxRounds) { const best = alive().sort((x, y) => netWorth(y) - netWorth(x))[0]; G.over = { type: 'time', p: best }; break; }
      renderPlayers(); renderTiles();
    }
    G.turn = t; renderPlayers(); renderTurn(); renderPawns();
  }
  await endGame();
}

async function endGame() {
  setPhase('busy', ''); renderAll();
  const o = G.over; let title, tone, msg;
  if (o.type === 'last') { title = `${o.p.name} wins!`; tone = 'money'; msg = 'Everyone else went bankrupt.'; }
  else if (o.type === 'time') { title = `${o.p.name} wins on points`; tone = 'money'; msg = `Nobody went bankrupt in ${TUNE.maxRounds} rounds, so the player with the most money, properties and buildings wins.`; }
  else { title = 'The river is full'; tone = 'bad'; msg = 'Everybody loses. PFAS never leave the river, so each round’s pollution stayed and added to the last.'; }
  const inW = G.pieces.filter(x => x.loc === 0).length;
  const rows = G.P.map(p => `<tr><td>${p.icon} ${esc(p.name)}${p.out ? ' (out)' : ''}</td><td>${stdCount(p)} / ${altCount(p)}</td><td>${eur(p.money)}</td><td>${eur(p.st.rentIn)}</td><td>${G.pieces.filter(x => x.o === p.i).length}</td><td>${eur(p.st.fines + p.st.bill)}</td></tr>`).join('');
  const grey = G.pieces.filter(x => x.o < 0).length;
  const r = await modal({
    kicker: 'GAME OVER', title, tone, wide: true,
    body: `<p class="bigtext">${esc(msg)}</p>
      <table class="tbl"><tr><th>PLAYER</th><th>STANDARD / PFAS-FREE BUILDINGS</th><th>MONEY</th><th>RENT EARNED</th><th>PFAS IN THEIR COLOUR</th><th>FINES + COMMUNITY BILL</th></tr>${rows}</table>
      <p style="margin-top:12px"><b>${riverCount()}</b> PFAS are in the river (limit ${G.LIMIT}), <b>${inW}</b> in Filter waste${grey ? `, <b>${grey}</b> are grey (nobody owns them)` : ''}. ${G.laws.active.length} law(s) in force.</p>
      <div class="effect"><b>Persistence:</b> nothing left the river, and filtering only moved PFAS into storage.<br>
      <b>Cost gap:</b> ${has('G2') ? 'Polluter pays made owners pay for their own PFAS.' : 'The community bill was split equally, so players paid similar amounts even when some had caused far more PFAS.'}</div>`,
    buttons: [{ id: 'again', label: 'Play again', cls: 'green' }, { id: 'look', label: 'Look at the board', cls: 'ghost' }]
  });
  if (r === 'again') { showSetup(); return; }
  const b = $('#rollBtn'); b.textContent = 'Play again'; b.disabled = false; UI.over = true;
  $('#hint').textContent = 'Game over. Click any player or space for details.';
}

/* ----- buttons ----- */
function wireButtons() {
  $('#rollBtn').onclick = () => {
    if (UI.over) { showSetup(); return; }
    if (UI.rollResolve) { const r = UI.rollResolve; UI.rollResolve = null; setPhase('busy', ''); r(); }
  };
  $('#endBtn').onclick = () => {
    if (UI.endResolve) { const r = UI.endResolve; UI.endResolve = null; setPhase('busy', ''); r(); }
  };
  const guard = async fn => {
    if (UI.phase !== 'pre' && UI.phase !== 'post') return;
    const back = UI.phase;
    pushUndo(back);
    setPhase('busy', '');
    await fn();
    await flushTips();
    if (G.over) { releaseWaits(); return; }
    renderTurn(); setPhase(back);
  };
  $('#buildBtn').onclick = () => guard(async () => { await openBuild(cur()); });
  $('#tradeBtn').onclick = () => guard(async () => { await openTrade(cur()); });
  $('#cardsBtn').onclick = () => guard(async () => {
    const p = cur(), r = await openCards(p);
    if (r === 'filter') await say(await useFilter(p), 2600);
    else if (r === 'clean') { p.cleanCards--; p.cleanLeft = 2; renderPlayers(); await say(`${p.name}'s standard buildings add half the PFAS for 2 rounds.`, 2200); }
  });
  $('#undoBtn').onclick = doUndo;
  $('#quitBtn').onclick = quitGame;
  $('#logBtn').onclick = () => G && openLog();
  $('#rulesBtn').onclick = () => openRules();
  $('#tipsBtn').onclick = () => setTips(!UI.tips);
  $('#speedBtn').onclick = () => { SPEED = SPEED === 1 ? 0.5 : 1; $('#speedBtn').textContent = SPEED === 1 ? '⏩ Faster' : '⏪ Normal'; };
}

/* ----- quit: back to the home screen (the page reloads so that nothing of the old game keeps running) ----- */
async function quitGame() {
  if (!G) return;
  const r = await modal({
    kicker: 'QUIT GAME', title: 'Back to the home screen?', tone: 'bad',
    body: '<p>The game in progress will be lost. Your player names and icons are kept.</p>',
    buttons: [{ id: 'quit', label: 'Quit game', cls: 'red' }, { id: 'stay', label: 'Keep playing', cls: 'green' }]
  });
  if (r !== 'quit') return;
  try { sessionStorage.setItem('pfasSetup', JSON.stringify({ SETUP, speed: SPEED, tips: UI.tips })); } catch (e) { /* ignore */ }
  if (location.search) location.href = location.pathname + location.hash; else location.reload();
}

/* ----- setup screen ----- */
const SETUP = { n: 4, names: COL.map(c => c.name), icons: ICONS.slice(0, 4), bots: [false, false, false, false] };
function setBot(i, on) {
  SETUP.bots[i] = on;
  const botName = 'Bot ' + COL[i].name;
  if (on && SETUP.names[i] === COL[i].name) SETUP.names[i] = botName;
  if (!on && SETUP.names[i] === botName) SETUP.names[i] = COL[i].name;
}
function preset(nb) {            // one human and nb bots
  SETUP.n = nb + 1;
  for (let i = 0; i < 4; i++) setBot(i, i > 0 && i <= nb);
}
function renderSetup() {
  $('#segN').innerHTML = [2, 3, 4].map(n => `<button type="button" data-n="${n}" class="${SETUP.n === n ? 'on' : ''}">${n} players</button>`).join('');
  $('#segN').querySelectorAll('button').forEach(b => { b.onclick = () => { SETUP.n = +b.dataset.n; renderSetup(); }; });
  $('#presets').innerHTML = [1, 2, 3].map(k => `<button type="button" class="chip" data-pre="${k}">🙋 Just me + ${k} bot${k > 1 ? 's' : ''}</button>`).join('')
    + '<button type="button" class="chip" data-pre="0">👥 Everyone is a person</button>';
  $('#presets').querySelectorAll('button').forEach(b => { b.onclick = () => { const k = +b.dataset.pre; if (k === 0) { SETUP.n = Math.max(SETUP.n, 2); for (let i = 0; i < 4; i++) setBot(i, false); } else preset(k); renderSetup(); }; });
  const box = $('#seats'); box.innerHTML = '';
  for (let i = 0; i < SETUP.n; i++) {
    const d = document.createElement('div'); d.className = 'seat';
    d.innerHTML = `<div class="dot" style="background:${COL[i].c}">${SETUP.icons[i]}</div>
      <input type="text" maxlength="14" value="${esc(SETUP.names[i])}" aria-label="Name of player ${i + 1}" placeholder="${COL[i].name}">
      <div class="seg who"><button type="button" data-bot="0" class="${SETUP.bots[i] ? '' : 'on'}">🙋 Person</button><button type="button" data-bot="1" class="${SETUP.bots[i] ? 'on' : ''}">🤖 Bot</button></div>
      <div class="icons">${ICONS.map(ic => `<button type="button" data-ic="${ic}" class="${SETUP.icons[i] === ic ? 'on' : ''}" aria-label="Product icon ${ic}">${ic}</button>`).join('')}</div>`;
    d.querySelector('input').oninput = e => { SETUP.names[i] = e.target.value; };
    d.querySelectorAll('[data-bot]').forEach(b => { b.onclick = () => { setBot(i, b.dataset.bot === '1'); renderSetup(); }; });
    d.querySelectorAll('[data-ic]').forEach(b => {
      b.onclick = () => {
        const ic = b.dataset.ic, other = SETUP.icons.findIndex((x, k) => x === ic && k !== i);
        if (other >= 0) SETUP.icons[other] = SETUP.icons[i];
        SETUP.icons[i] = ic; renderSetup();
      };
    });
    box.appendChild(d);
  }
}
function showSetup() {
  $('#overlay').innerHTML = ''; $('#game').hidden = true; $('#setup').hidden = false; UI.over = false; G = null;
  releaseWaits();
  renderSetup();
}
function startGame() {
  const cfg = []; for (let i = 0; i < SETUP.n; i++) cfg.push({ name: (SETUP.names[i] || '').trim() || COL[i].name, icon: SETUP.icons[i], bot: SETUP.bots[i] });
  newGame(cfg); setTips(UI.tips); UI.over = false; UI.rollResolve = null; UI.endResolve = null;
  $('#setup').hidden = true; $('#game').hidden = false;
  $('#rollBtn').textContent = 'Roll dice'; $('#lastRoll').innerHTML = ''; $('#banner').classList.remove('show'); $('#diceStage').classList.remove('show');
  drawBoard(); G.P.forEach(makePawn); buildPlayers(); renderAll(); setPhase('busy', '');
  run();
}
window.addEventListener('DOMContentLoaded', () => {
  let q = null;
  try { q = new URLSearchParams(location.search); const sp = q.get('speed'); if (sp) SPEED = +sp; } catch (e) { /* ignore */ }
  try {
    const sv = sessionStorage.getItem('pfasSetup');
    if (sv) { sessionStorage.removeItem('pfasSetup'); const o = JSON.parse(sv); Object.assign(SETUP, o.SETUP); if (o.speed) { SPEED = o.speed; $('#speedBtn').textContent = SPEED === 1 ? '⏩ Faster' : '⏪ Normal'; } if (o.tips === false) UI.tips = false; }
  } catch (e) { /* ignore */ }
  wireButtons(); $('#startBtn').onclick = startGame; showSetup();
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && document.activeElement === document.body && !$('#overlay').children.length && !$('#rollBtn').disabled) { e.preventDefault(); $('#rollBtn').click(); }
  });
  /* tests: ?n=4&bots=1111 starts a game at once */
  if (q && q.get('n')) {
    SETUP.n = +q.get('n'); const b = (q.get('bots') || '').split('');
    for (let i = 0; i < 4; i++) setBot(i, b[i] === '1');
    startGame();
  }
});
