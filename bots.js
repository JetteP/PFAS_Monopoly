'use strict';
/* ---------- Computer players ----------
   Simple rules of thumb, so a single player can play against 1 to 3 bots. */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const BOT = () => Object.assign({ modes: null }, window.__BOT || {});   // tests can force 'std', 'alt' or 'mix' per seat

/* how much a bot likes a law (0 to 1) */
function botLike(p, id) {
  const s = stdCount(p), a = altCount(p);
  let v = 0.5;
  if (['G1', 'G3', 'G4', 'E1'].includes(id)) v = 0.55 + 0.07 * (a - s);
  if (id === 'G5') v = s > a ? 0.65 : 0.15;
  if (id === 'G2') v = countOwn(p.i) > 3 ? 0.25 : 0.65;
  if (id === 'G6') v = 0.5;
  if (id === 'L1') v = s > a ? 0.7 : 0.3;                       // production tax: cheaper for those who already have PFAS in the river
  if (id === 'L2') v = countOwn(p.i) > 2 ? 0.7 : 0.4;           // long-chain ban: halves the fine
  if (id === 'L3') v = clamp(0.45 + 0.08 * (a - s), 0.15, 0.8);
  if (id === 'L4') v = 0.45;
  if (id === 'L5') v = 0.55;
  if (id === 'L6') v = clamp(0.35 + 0.1 * a - 0.04 * s, 0.15, 0.85);
  const wtOwn = G.own[WT_IDX] && G.own[WT_IDX].p === p.i;
  if (id === 'N1') v = 0.7;
  if (['N2', 'N3', 'N4', 'N16', 'N17', 'N18'].includes(id)) v = 0.6;
  if (id === 'N5') v = wtOwn ? 0.9 : 0.5;
  if (id === 'N6') v = s > a ? 0.35 : 0.65;
  if (id === 'N7') v = s > a ? 0.75 : 0.4;
  if (id === 'N8') v = 0.5;
  if (id === 'N9') v = 0.65;
  if (id === 'N10') v = 0.6;
  if (id === 'N11') v = countOwn(p.i) > 2 ? 0.7 : 0.55;
  if (id === 'N12') v = s > 0 ? 0.75 : 0.4;
  if (id === 'N13') v = a > 0 ? 0.75 : 0.5;
  if (id === 'N14') v = p.filters > 0 ? 0.75 : 0.55;
  if (id === 'N15') v = harbourCount(p) > 0 ? 0.8 : 0.45;
  if (id === 'N19') v = countOwn(p.i) === 0 ? 0.8 : 0.4;
  const gs = LAWS[id].grps;
  if (gs && gs.some(g => STREET[g].some(i => G.own[i] && G.own[i].p === p.i && G.own[i].b.length))) v -= 0.3;
  return clamp(v, 0.1, 0.9);
}
function botVote(p, id, repeal) {
  const wants = Math.random() < botLike(p, id);
  return repeal ? !wants : wants;
}
/* a bot with plenty of cash repeals a law it dislikes (no vote at the Hearing) */
function botRepealPick(p) {
  if (p.money < hearingFee() + 350) return null;
  let worst = null, wv = 0.3;
  G.laws.active.forEach(id => { const v = botLike(p, id); if (v < wv) { wv = v; worst = id; } });
  return worst;
}
function botLawPick(p, draw) {
  let best = null, bv = 0.45;
  draw.forEach(id => { const v = botLike(p, id) + Math.random() * 0.15; if (v > bv) { bv = v; best = id; } });
  return best;
}

/* buying */
const botWantsBuy = (p, i) => p.money - priceOf(i) >= (window.__BOT && window.__BOT.keep != null ? window.__BOT.keep : 60);

/* building */
function botMode(p) {
  const pol = BOT().modes && BOT().modes[p.i];
  if (pol === 'std' || pol === 'alt') return pol;
  const fr = riverCount() / G.LIMIT;
  const avg = alive().reduce((s, q) => s + countOwn(q.i), 0) / alive().length;
  const p1 = clamp(TUNE.botAlt + 0.9 * fr + (countOwn(p.i) > avg + 2 ? 0.2 : 0), 0, 0.95);
  return Math.random() < p1 ? 'alt' : 'std';
}
/* a bot mortgages properties that are not part of a whole street, to pay for a building */
function botRaiseFor(p, need) {
  const keep = new Set(fullStreets(p).flatMap(gi => STREET[gi]));
  const opts = myProps(p).filter(i => !keep.has(i) && mortgageCheck(p, i).ok).sort((a, c) => priceOf(a) - priceOf(c));
  if (p.money + opts.reduce((s, i) => s + mortValue(i), 0) < need) return false;
  for (const i of opts) { if (p.money >= need) break; doMortgage(p, i); }
  return p.money >= need;
}
function botBuildAll(p) {
  let built = 0; G.botBuildPfas = 0;
  for (let k = 0; k < 20; k++) {
    const reserve = 60 + countOwn(p.i) * TUNE.fine;
    const opts = [], broke = [];
    fullStreets(p).forEach(gi => STREET[gi].forEach(i => {
      const m = botMode(p), alt = m === 'alt' ? 'std' : 'alt';
      [m, alt].forEach((mode, ord) => {
        const c = buildCheck(p, i, mode);
        if (c.ok && p.money - c.price >= reserve) opts.push({ i, mode, price: c.price, gi, ord });
        else if (c.why === 'Not enough money.' || (c.ok && p.money - c.price < reserve)) broke.push({ i, mode, price: c.price, gi, ord });
      });
    }));
    if (!opts.length && broke.length) {
      broke.sort((a, c) => (a.ord - c.ord) || (a.price - c.price));
      const o = broke[0];
      if (botRaiseFor(p, o.price + reserve) && buildCheck(p, o.i, o.mode).ok) opts.push(o);
    }
    if (!opts.length) break;
    // prefer the preferred mode, then the dearest street
    opts.sort((a, b) => (a.ord - b.ord) || (GROUPS[b.gi].hc - GROUPS[a.gi].hc));
    const o = opts[0];
    if (!doBuild(p, o.i, o.mode)) break;
    built++; G.botBuildPfas += G.lastBuildPfas || 0;
  }
  return built;
}

/* trading */
/* How much is this offer worth to bot q? q gives qGives, q gets qGets, and receives cashToQ. >= 0 means acceptable. */
function botEvalTrade(q, qGives, qGets, cashToQ, other) {
  const base = i => (G.own[i] && G.own[i].mort ? mortValue(i) : priceOf(i));
  const completes = (pl, add, remove) => i0 => {
    const g = SP[i0].g; return SP[i0].t === 'store' && STREET[g].every(j => (G.own[j] && G.own[j].p === pl.i && !remove.includes(j)) || add.includes(j));
  };
  let get = cashToQ, lose = 0;
  qGets.forEach(i => { get += base(i); if (completes(q, qGets, qGives)(i)) get += Math.max(120, priceOf(i) * 0.5); });
  qGives.forEach(i => {
    lose += base(i) * 1.15;
    if (SP[i].t === 'store' && STREET[SP[i].g].every(j => G.own[j] && G.own[j].p === q.i)) lose += Math.max(120, priceOf(i) * 0.5);   // breaks up a set of its own
    if (completes(other, qGives, qGets)(i)) lose += priceOf(i) * (q.money < 250 ? 0.05 : 0.35);                                        // helps the other complete a set
  });
  return get - lose;
}
/* a bot answers an offer made to it (o.b is the bot). Returns {act:'accept'|'decline'|'counter', offer} */
function botRespondTrade(o, late) {
  const q = G.P[o.b], A = G.P[o.a];
  const score = botEvalTrade(q, o.gb, o.ga, o.cash, A);   // q gives o.gb, gets o.ga, receives o.cash
  if (score >= 0) return { act: 'accept' };
  const extra = Math.ceil(-score / 10) * 10, worth = [...o.ga, ...o.gb].reduce((s, i) => s + priceOf(i), 0);
  const newCash = o.cash + extra;                          // a pays b
  const ok = !late && extra <= Math.max(60, worth * 0.5) && (newCash <= 0 ? q.money >= -newCash : A.money - newCash >= 0);
  if (!ok) return { act: 'decline' };
  return { act: 'counter', offer: { a: o.b, b: o.a, ga: o.gb, gb: o.ga, cash: -newCash } };
}
async function botTradeStep(p) {
  if (p.tradeCd > 0) { p.tradeCd--; return; }
  for (let gi = 0; gi < GROUPS.length; gi++) {
    const st = STREET[gi], mine = st.filter(i => G.own[i] && G.own[i].p === p.i);
    if (mine.length !== st.length - 1) continue;
    const i = st.find(j => !(G.own[j] && G.own[j].p === p.i));
    const o = G.own[i]; if (!o || G.P[o.p].out || streetBuilt(i)) continue;
    const q = G.P[o.p], offer = Math.round(priceOf(i) * 1.6 / 10) * 10;
    if (p.money - offer < 40) continue;
    await say(`${p.name} offers ${q.name} ${eur(offer)} for ${SP[i].name}.`, 1600);
    const done = await negotiate({ a: p.i, b: q.i, ga: [], gb: [i], cash: offer });
    if (!done) p.tradeCd = 3;
    return;
  }
}

/* a bot with cash retrofits its dearest standard building (Green Transition Grant) */
function botRetrofit(p) {
  if (!has('N12') || G.retro[p.i]) return false;
  let best = null;
  myStores(p).forEach(i => { const c = retroCheck(p, i); if (c.ok && p.money - c.price >= 250 && (!best || c.price > best.price)) best = { i, price: c.price }; });
  return best ? doRetrofit(p, best.i) : false;
}

/* a bot lifts mortgages when it has plenty of cash */
function botMortStep(p) {
  let n = 0;
  myProps(p).filter(i => G.own[i].mort).sort((a, c) => priceOf(c) - priceOf(a)).forEach(i => { if (p.money - unmortCost(i) >= 120 && doUnmortgage(p, i)) n++; });
  return n;
}

/* filter cards and the Lab */
function botFilterStep(p) { return p.filters > 0 && countOwn(p.i) >= 3; }
const botBuysFilter = p => p.money - TUNE.filter >= 350 && countOwn(p.i) >= 2;
