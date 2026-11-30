'use strict';
/* ---------- Auction: a property nobody owns can be bought at the list price or auctioned ----------
   Everybody who is still in the game can bid, including the player who landed. Cash only.
   The highest bid when the timer ends wins. A bid in the last seconds restarts the clock at that many seconds.
   Nobody bids: the property stays for sale. */
const AUC = { time: 12000, snipe: 5000, quick: 1300, step: 10 };
const aucScale = () => window.__FASTAUC ? 0.04 : 1;
const roundDown = (v, k) => Math.floor(v / k) * k;

/* what a bot thinks a property is worth: the list price, more if it helps its own street or blocks another player's street */
function botValue(p, i) {
  const s = SP[i]; let f = 1;
  if (s.t === 'store') {
    const mine = STREET[s.g].filter(j => G.own[j] && G.own[j].p === p.i).length;
    const theirs = STREET[s.g].filter(j => G.own[j] && G.own[j].p !== p.i);
    f = 0.75 + 0.3 * mine;
    if (mine === STREET[s.g].length - 1) f += 0.35;                                  // completes the street
    if (theirs.length === STREET[s.g].length - 1) f += 0.25;                         // stops another player completing it
    else if (theirs.length && !mine) f -= 0.15;
  } else if (s.t === 'harbour') f = 0.9 + 0.15 * harbourCount(p);
  else f = 0.9 + 0.2 * utilCount(p);
  return priceOf(i) * f * (0.9 + Math.random() * 0.25);
}
const botMaxBid = (p, i) => Math.max(0, roundDown(Math.min(botValue(p, i), p.money - 40), AUC.step));

async function finishAuction(i, winner, bid) {
  const s = SP[i];
  if (!winner) { await say(`Nobody bids on ${s.name}. It stays for sale.`, 1900); return; }
  G.own[i] = { p: winner.i, b: [] }; addMoney(winner, -bid, `Won the auction for ${s.name}`);
  renderTiles(); renderPlayers();
  await say(`${winner.name} wins the auction for ${s.name} with a bid of ${eur(bid)} (list price ${eur(priceOf(i))}).`, 2600);
}

async function runAuction(starter, i) {
  const s = SP[i], price = priceOf(i), parts = alive();
  await tip('auction');
  /* only bots left in the game: settle at once. The best bot wins and pays a little more than the second best would. */
  if (!humansLeft()) {
    const mx = parts.map(q => ({ q, m: botMaxBid(q, i) })).sort((a, b) => b.m - a.m);
    if (!mx.length || mx[0].m < AUC.step) return finishAuction(i, null, 0);
    const bid = Math.min(mx[0].m, Math.max(AUC.step, (mx[1] ? mx[1].m : 0) + AUC.step));
    return finishAuction(i, mx[0].q, bid);
  }
  const st = { bid: 0, leader: null, end: 0, log: [], out: new Set(), done: false, timers: [] };
  const sc = aucScale(), maxes = new Map(parts.filter(q => q.bot).map(q => [q.i, botMaxBid(q, i)]));
  const canRaise = q => q.money >= st.bid + AUC.step && st.leader !== q.i;
  const humanActive = () => parts.some(q => !q.bot && !st.out.has(q.i) && q.money >= st.bid + AUC.step);
  const quick = () => !humanActive();
  const now = () => Date.now();

  await modal({
    kicker: `AUCTION · ${starter.name} lands on this`, title: s.name, tone: 'money', wide: true,
    body: `<div class="auc">
      <div class="aucL">${propInfo(i)}</div>
      <div class="aucR">
        <div class="aucNow"><small>LIST PRICE ${eur(price)}</small><div class="aucBid" id="aBid">€0</div><div class="aucLead" id="aLead">No bids yet</div></div>
        <div class="aucTimer"><div class="aucBar" id="aBar"></div><span id="aSec"></span></div>
        <div id="aRows" class="aucRows"></div>
        <ul id="aLog" class="auclog"></ul>
        <p class="note">Everyone can bid, including ${esc(starter.name)}. Cash only: you cannot bid more than you have. The highest bid when the timer ends wins. A bid in the last ${AUC.snipe / 1000} seconds restarts the clock at ${AUC.snipe / 1000} seconds.</p>
      </div></div>`,
    buttons: [],
    setup: (card, close) => {
      const el$ = id => card.querySelector('#' + id);
      const rows = el$('aRows');
      rows.innerHTML = parts.map(q => `<div class="arow" data-p="${q.i}" style="--pc:${COL[q.i].c}">
        <div class="pav">${q.icon}</div><div class="ainfo"><b>${q.bot ? '🤖 ' : ''}${esc(q.name)}</b><span class="amoney"></span></div>
        <div class="abtns">${q.bot ? '<span class="abot"></span>' : `<button type="button" class="btn small green" data-inc="10"></button><button type="button" class="btn small green" data-inc="50"></button><button type="button" class="btn small green" data-inc="100"></button><button type="button" class="btn small ghost" data-out="1">I’m out</button>`}</div></div>`).join('');
      const draw = () => {
        el$('aBid').textContent = eur(st.bid);
        el$('aLead').textContent = st.leader === null ? 'No bids yet' : `Highest bidder: ${G.P[st.leader].icon} ${G.P[st.leader].name}`;
        parts.forEach(q => {
          const r = rows.querySelector(`[data-p="${q.i}"]`); if (!r) return;
          r.classList.toggle('lead', st.leader === q.i); r.classList.toggle('outp', st.out.has(q.i));
          r.querySelector('.amoney').textContent = eur(q.money);
          if (q.bot) r.querySelector('.abot').textContent = st.leader === q.i ? 'highest bid' : '';
          else {
            r.querySelectorAll('[data-inc]').forEach(b => {
              const amt = st.bid + (+b.dataset.inc);
              b.textContent = `+${eur(+b.dataset.inc)}  → ${eur(amt)}`; b.disabled = st.out.has(q.i) || st.leader === q.i || amt > q.money;
            });
            const o = r.querySelector('[data-out]'); o.disabled = st.out.has(q.i); o.textContent = st.out.has(q.i) ? 'Out' : 'I’m out';
          }
        });
        el$('aLog').innerHTML = st.log.slice(-4).reverse().map(l => `<li>${esc(l)}</li>`).join('');
      };
      const place = (q, amt) => {
        if (st.done || st.out.has(q.i) || amt <= st.bid || amt > q.money || amt < AUC.step) return;
        st.bid = amt; st.leader = q.i; st.log.push(`${q.name} bids ${eur(amt)}`);
        st.end = quick() ? now() + AUC.quick * sc : Math.max(st.end, now() + AUC.snipe * sc);
        draw();
      };
      rows.querySelectorAll('.arow').forEach(r => {
        const q = G.P[+r.dataset.p]; if (q.bot) return;
        r.querySelectorAll('[data-inc]').forEach(b => { b.onclick = () => place(q, st.bid + (+b.dataset.inc)); });
        r.querySelector('[data-out]').onclick = () => { st.out.add(q.i); st.log.push(`${q.name} is out`); if (quick()) st.end = Math.min(st.end, now() + AUC.quick * sc); draw(); };
      });
      /* bots bid from time to time, up to what they think the property is worth */
      parts.filter(q => q.bot).forEach(q => {
        const tick = () => {
          if (st.done) return;
          const q2 = G.P[q.i], mx = maxes.get(q.i) || 0;
          if (st.leader !== q2.i && st.bid + AUC.step <= mx && canRaise(q2)) {
            const inc = Math.max(AUC.step, roundDown((mx - st.bid) * (0.1 + Math.random() * 0.3), AUC.step));   // bigger jumps while far from its limit
            place(q2, Math.min(mx, st.bid + inc));
          }
          st.timers.push(setTimeout(tick, (500 + Math.random() * 1100) * (quick() ? 0.25 : 1) * sc));
        };
        st.timers.push(setTimeout(tick, (700 + Math.random() * 1500) * sc));
      });
      st.end = now() + AUC.time * sc;
      const total = AUC.time * sc;
      st.timers.push(setInterval(() => {
        if (st.done) return;
        if (quick() && st.end - now() > AUC.quick * sc) st.end = now() + AUC.quick * sc;
        const left = Math.max(0, st.end - now());
        el$('aSec').textContent = (left / sc / 1000).toFixed(1) + ' s';
        el$('aBar').style.width = Math.min(100, left / Math.max(total, 1) * 100) + '%';
        el$('aBar').classList.toggle('low', left < 3000 * sc);
        if (left <= 0) { st.done = true; st.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); close('end'); }
      }, 100));
      draw();
    }
  });
  st.done = true; st.timers.forEach(t => { clearTimeout(t); clearInterval(t); });
  const winner = st.leader === null ? null : G.P[st.leader];
  await finishAuction(i, winner, st.bid);
}
