'use strict';
/* ---------- UI helpers: modals, dice, banner, panels ---------- */
const UI = { phase: 'idle', rollResolve: null, endResolve: null };
const BANNER_SLOW = 1.35;      // banners stay 35% longer than before

function modal(o) {
  return new Promise(res => {
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    scrim.innerHTML = `<div class="mcard${o.wide ? ' wide' : ''}${o.xwide ? ' xwide' : ''}" role="dialog" aria-modal="true"><div class="mhead ${o.tone || 'neutral'}"><small>${esc(o.kicker || '')}</small><h2>${esc(o.title || '')}</h2></div><div class="mbody">${o.body || ''}</div><div class="mfoot"></div></div>`;
    const card = scrim.firstChild, foot = card.querySelector('.mfoot');
    const close = v => { scrim.remove(); res(v); };
    (o.buttons || [{ id: 'ok', label: 'OK' }]).forEach(b => {
      const x = document.createElement('button'); x.type = 'button';
      x.className = 'btn ' + (b.cls || ''); x.textContent = b.label; x.disabled = !!b.disabled; x.dataset.id = b.id;
      x.onclick = () => close(b.id); foot.appendChild(x);
    });
    $('#overlay').appendChild(scrim);
    if (o.setup) o.setup(card, close);
    const f = foot.querySelector('.btn:not([disabled])'); if (f) f.focus({ preventScroll: true });
    if (o.auto) sleep(o.auto.ms).then(() => { if (scrim.isConnected) close(o.auto.id); });
  });
}
async function say(msg, ms) {
  if (G) log(msg);
  const b = $('#banner'); b.textContent = msg; b.classList.add('show');
  await sleep((ms || 1900) * BANNER_SLOW);
  b.classList.remove('show');
}

/* dice */
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function dieHTML(n, cls) {
  let h = `<div class="die ${cls || ''}">`;
  for (let i = 0; i < 9; i++) h += `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`;
  return h + '</div>';
}
function setPips(e, n) { e.querySelectorAll('i').forEach((x, i) => x.classList.toggle('on', PIPS[n].includes(i))); }
async function rollAnim(title, dice, finals, sumText) {
  const box = $('#diceStage');
  box.innerHTML = `<div class="dtitle">${esc(title)}</div><div class="drow">${dice.map(d => dieHTML(1, d.cls)).join('')}</div><div class="dsum"></div>`;
  box.classList.add('show');
  const els = [...box.querySelectorAll('.die')];
  els.forEach(e => e.classList.add('rolling'));
  for (let i = 0; i < 9; i++) { els.forEach((e, k) => setPips(e, dice[k].faces[rnd(dice[k].faces.length)])); await sleep(95); }
  els.forEach((e, k) => { e.classList.remove('rolling'); setPips(e, finals[k]); });
  box.querySelector('.dsum').textContent = sumText;
  await sleep(1100);
  box.classList.remove('show');
}

/* players */
function buildPlayers() {
  const box = $('#players'); box.innerHTML = '';
  G.P.forEach(p => {
    const d = document.createElement('div');
    d.className = 'pcard'; d.style.setProperty('--pc', COL[p.i].c); d.tabIndex = 0; d.setAttribute('role', 'button');
    d.innerHTML = `<div class="pav">${p.icon}</div><div class="pname"></div><div class="pmoney"></div><div class="pstars"></div><div class="pmini"></div>`;
    d.onclick = () => openProfile(p);
    d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(p); } };
    box.appendChild(d);
  });
}
function renderPlayers() {
  const box = $('#players');
  G.P.forEach(p => {
    const d = box.children[p.i]; if (!d) return;
    d.classList.toggle('active', p.i === G.turn && !G.over); d.classList.toggle('out', p.out);
    const sc = stdCount(p), ac = altCount(p);
    d.setAttribute('aria-label', `${p.name}${p.bot ? ' (bot)' : ''}, ${eur(p.money)}, ${sc} standard and ${ac} PFAS-free buildings. Click for details.`);
    d.querySelector('.pname').textContent = (p.bot ? '🤖 ' : '') + p.name;
    d.querySelector('.pstars').innerHTML = (sc || ac)
      ? `<span class="bs std" title="Standard buildings. They make PFAS when visitors pay.">🏭 ${sc}</span><span class="bs alt" title="PFAS-free buildings. They make no PFAS.">🌱 ${ac}</span>` : '<span class="empty">no buildings</span>';
    const m = d.querySelector('.pmoney'); m.textContent = eur(p.money); m.classList.toggle('neg', p.money < 0);
    d.querySelector('.pmini').innerHTML = `<span title="Stores">🏬 ${myStores(p).length}</span><span title="Your PFAS in the river"><i class="pdot"></i> ${countOwn(p.i)}</span>`
      + (p.jail ? `<span title="${esc(p.jailReason || 'In jail')}" class="jailb">⛓ jail</span>` : '')
      + (p.filters ? `<span title="Filter cards">🧪 ${p.filters}</span>` : '')
      + (p.cleanCards || p.breakthrough || p.subsidy || p.research || p.homeFilter ? `<span title="Kept cards">🃏 ${p.cleanCards + p.breakthrough + p.homeFilter + (p.subsidy ? 1 : 0) + (p.research ? 1 : 0)}</span>` : '');
  });
  $('#roundChip').innerHTML = G.over ? 'Game over' : `<div class="lapt">LAW VOTE WHEN EVERYONE HAS PASSED PAY DAY</div><div class="lapdots">`
    + G.P.filter(p => !p.out).map(p => `<span class="lapdot ${G.lapPassed[p.i] ? 'done' : ''}" style="--pc:${COL[p.i].c}" title="${esc(p.name)}${G.lapPassed[p.i] ? ' has passed Pay day' : ' has not passed Pay day yet'}">${p.icon}<b>✓</b></span>`).join('') + '</div>';
}
function floatMoney(p, amt) {
  const d = $('#players').children[p.i]; if (!d) return;
  const f = document.createElement('span'); f.className = 'float ' + (amt < 0 ? 'n' : 'p');
  f.textContent = (amt < 0 ? '−' : '+') + eur(Math.abs(amt));
  d.appendChild(f); setTimeout(() => f.remove(), 2000);
}

/* turn panel */
function setPhase(ph, hint) {
  UI.phase = ph; const pre = ph === 'pre', post = ph === 'post';
  $('#rollBtn').disabled = !pre; $('#endBtn').disabled = !post;
  ['buildBtn', 'cardsBtn', 'tradeBtn'].forEach(id => { $(`#${id}`).disabled = !(pre || post); });
  if (typeof renderUndo === 'function') renderUndo();
  if (hint !== undefined) $('#hint').textContent = hint;
  else $('#hint').textContent = pre ? 'Build, trade or use a card if you like. Then roll the dice.' : post ? 'Your move is done. You can still build, trade or use a card. Then end your turn.' : '';
}
function renderTurn() {
  const p = cur(); if (!p) return;
  const av = $('#whoAv'); av.textContent = p.icon; av.style.setProperty('--pc', COL[p.i].c);
  $('#whoName').textContent = p.name;
  $('#whoSub').textContent = p.bot ? 'BOT IS PLAYING' : 'NOW PLAYING';
  const n = p.filters + p.cleanCards + p.breakthrough + p.homeFilter + (p.subsidy ? 1 : 0) + (p.research ? 1 : 0);
  $('#cardsBtn').innerHTML = `<b>🃏</b>Cards${n ? ' · ' + n : ''}`;
}
function showLastRoll(a, b) {
  $('#lastRoll').innerHTML = dieHTML(a) + dieHTML(b) + `<span>= ${a + b}</span>`;
}
function renderLaws() {
  const box = $('#lawChips'); box.innerHTML = '';
  G.laws.active.forEach(id => {
    const b = document.createElement('button'); b.className = 'lchip'; b.type = 'button'; b.textContent = LAWS[id].t.replace('Use law: ', '');
    b.onclick = () => modal({ kicker: 'LAW IN FORCE', title: LAWS[id].t, tone: 'law', body: lawInner(id, { notitle: true, mode: 'info' }), buttons: [{ id: 'ok', label: 'Close', cls: 'ghost' }] });
    box.appendChild(b);
  });
  if (G.g1Left > 0) { const b = document.createElement('span'); b.className = 'lchip warn'; b.textContent = `Foam transition: ${G.g1Left} rounds`; box.appendChild(b); }
  if (G.emergency) { const b = document.createElement('span'); b.className = 'lchip warn'; b.textContent = 'Emergency: standard buildings make half the PFAS this lap'; box.appendChild(b); }
  if (has('N17') && G.expo) { const c = peekExpo(); if (c) { const b = document.createElement('span'); b.className = 'lchip warn'; b.title = c.text; b.textContent = `Next Exposure card: ${c.t}`; box.appendChild(b); } }
  if (!box.children.length) box.innerHTML = '<span class="empty">No laws yet. A law comes in force when someone lands on a law space, or by vote when everyone has passed Pay day.</span>';
}

/* card layouts */
const goalChips = g => `<div class="gchips">${[...g].map(k => `<span class="gchip" style="background:${GOALS[k][1]}">${GOALS[k][0]}</span>`).join('')}</div>`;
const tagLine = (tag, src) => `<div class="tagline ${tag === 'S' ? 's' : ''}">${tag === 'S' ? '◌' : '✔'} ${TAGS[tag]}${src ? ` · Source: ${esc(src)}` : ''}</div>`;
function expoCardBody(c) {
  let h = goalChips(c.goals) + `<p class="bigtext">${esc(c.text)}</p>`;
  if (c.small) {
    const on = c.law && has(c.law);
    h += `<div class="small-print ${on ? 'on' : ''}"><b>SMALL PRINT${on ? ' · APPLIES NOW' : ''}</b>${esc(c.small)}</div>`;
  }
  return h + tagLine(c.tag, c.src);
}
/* a small fan of the street's cards (overlapping), shown on laws that are about streets. Under each card: "Owned" if the player looking owns it. */
function streetFan(g) {
  const st = STREET[g], n = st.length, G_ = GROUPS[g], me = typeof viewerP === 'function' ? viewerP() : null;
  const cards = st.map((i, k) => {
    const rot = (k - (n - 1) / 2) * 11, dx = k * 54, owned = !!(me && G && G.own[i] && G.own[i].p === me.i);
    return `<span class="fc" style="left:${dx}px;transform:rotate(${rot}deg);z-index:${k}"><i style="background:${G_.c}"></i><b>${esc(SP[i].l[0])}</b><small>${eur(priceOf(i))}</small></span>`
      + (owned ? `<span class="fo" style="left:${dx}px;z-index:${k + 20}">Owned</span>` : '');
  }).join('');
  return `<div class="fanwrap" title="${esc(G_.n)}"><div class="fan" style="width:${78 + (n - 1) * 54}px">${cards}</div><small>${esc(G_.n)}</small></div>`;
}
const streetFans = list => `<div class="fanrow">${list.map(streetFan).join('')}</div>`;
const reasonsHTML = arr => `<ul class="rs">${arr.map(r => `<li><b>${esc(r[0])}</b> ${esc(r[1])}</li>`).join('')}</ul>`;
/* mode: 'vote' (default), 'repeal', 'pick' (law space: one player decides) or 'info' (a law in force) */
function lawInner(id, o) {
  o = o || {}; const L = LAWS[id], mode = o.rep ? 'repeal' : (o.mode || 'vote');
  const fx = [...L.fx, ...lawPriceLines(id)];
  const heads = {
    vote:   ['VOTE YES BECAUSE', 'VOTE NO BECAUSE'],
    repeal: ['REPEAL IT BECAUSE (vote YES)', 'KEEP IT BECAUSE (vote NO)'],
    pick:   ['REASONS TO PUT IT IN FORCE', 'REASONS TO SKIP IT'],
    info:   ['WHY PEOPLE WANT IT', 'WHY PEOPLE OPPOSE IT']
  }[mode];
  const [a, b] = mode === 'repeal' ? [L.no, L.yes] : [L.yes, L.no];
  return (o.notitle ? '' : `<h3>${esc(L.t)}</h3>`) + goalChips(L.goals)
    + `<div class="what"><b>WHAT THE LAW IS</b>${esc(L.what)}</div>${L.grps ? streetFans(L.grps) : ''}`
    + (fx.length || (L.fail && mode === 'vote') ? `<div class="effect"><b>${mode === 'info' ? 'WHAT CHANGED IN THE GAME' : 'IF IT IS IN FORCE'}</b>${fx.length ? `<ul>${fx.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${L.fail && mode === 'vote' ? `<div class="failnote">${esc(L.fail)}</div>` : ''}</div>` : '')
    + (L.note ? `<p class="note">${esc(L.note)}</p>` : '')
    + `<div class="why yes"><b>${heads[0]}</b>${reasonsHTML(a)}</div><div class="why no"><b>${heads[1]}</b>${reasonsHTML(b)}</div>`
    + tagLine(L.tag, L.src);
}
const lawCardHTML = (id, o) => lawInner(id, Object.assign({ notitle: true }, o));

/* the picture of a street's buildings, as text */
function bldgText(o) {
  if (!o || !o.b.length) return '<span class="empty">no buildings</span>';
  return o.b.map((b, k) => `<span class="bpip ${b.m}${k === 4 ? ' hot' : ''}" title="${esc(STAGES[k])} (${b.m === 'std' ? 'standard' : 'PFAS-free'})">${k === 4 ? '🏭' : '■'}</span>`).join('');
}
/* ---------- title deed cards (like Monopoly) ---------- */
const DEED_STEPS = ['With 1 building', 'With 2 buildings', 'With 3 buildings', 'With 4 buildings', 'With AUTOMATED FACTORY'];
const bandColour = s => s.t === 'store' ? GROUPS[s.g].c : s.t === 'harbour' ? '#2F5E8F' : s.k === 'water' ? '#2B9AC8' : '#6E9A4A';
/* o: { sm: small card, sel: selected, off: greyed out, note: extra line, price: show the price to pay } */
function deedHTML(i, o) {
  o = o || {};
  const s = SP[i], own = G && G.own[i], mort = !!(own && own.mort);
  let rows = '', title = s.name, top = '';
  if (s.t === 'store') {
    const g = GROUPS[s.g], std = G ? buildCost(g.hc, 'std', null) : g.hc, alt = G ? buildCost(g.hc, 'alt', null) : g.hc * TUNE.alt;
    top = g.n.toUpperCase();
    rows = `<div class="dr big"><span>RENT</span><b>${eur(s.rents[0] * TUNE.rent)}</b></div>`
      + DEED_STEPS.map((t, k) => `<div class="dr"><span>${t}</span><b>${eur(s.rents[k + 1] * TUNE.rent)}</b></div>`).join('')
      + `<div class="dn">Owner has the whole street and no buildings: rent is doubled.</div>`
      + `<div class="dr cost"><span>Standard building costs</span><b>${eur(std)}</b></div><div class="dr cost"><span>PFAS-free building costs</span><b>${eur(alt)}</b></div>`
      + `<div class="dn">Each building step costs this. The 5th step is the automated factory.</div>`;
  } else if (s.t === 'harbour') {
    top = 'HARBOUR';
    rows = `<div class="dr big"><span>RENT</span><b>${eur(HARBOUR_RENT[1])}</b></div>` + [2, 3, 4].map(n => `<div class="dr"><span>${n} harbours owned</span><b>${eur(HARBOUR_RENT[n])}</b></div>`).join('')
      + `<div class="dn">The owner also earns import income when every player has passed Pay day, if product bans are in force.</div>`;
  } else {
    top = 'UTILITY';
    rows = `<div class="dn big">If one utility is owned, rent is <b>4 times</b> the dice roll.</div><div class="dn big">If both utilities are owned, rent is <b>10 times</b> the dice roll.</div>`
      + `<div class="dn">${s.k === 'water' ? 'Collects the money when a card makes every player pay.' : 'Earns a €75 fee when another player uses a Filter card.'}</div>`;
  }
  rows += `<div class="dr mortv"><span>Mortgage value</span><b>${eur(mortValue(i))}</b></div>`;
  const foot = own ? `<div class="dow" style="background:${COL[own.p].c}">${esc(G.P[own.p].name)}${s.t === 'store' ? ' · ' + (own.b.length ? own.b.length + ' building' + (own.b.length > 1 ? 's' : '') : 'no buildings') : ''}${mort ? ' · MORTGAGED' : ''}</div>`
    : (o.price ? `<div class="dow free">Price ${eur(priceOf(i))}</div>` : `<div class="dow free">Not bought yet · ${eur(priceOf(i))}</div>`);
  return `<div class="deed${o.sm ? ' sm' : ''}${o.sel ? ' sel' : ''}${o.off ? ' off' : ''}${mort ? ' mort' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(title)}">
    <div class="dh" style="background:${bandColour(s)}"><small>TITLE DEED · ${top}</small><b>${esc(title)}</b></div>
    <div class="db">${rows}${o.note ? `<div class="dn warn">${esc(o.note)}</div>` : ''}${s.t === 'store' && own && own.b.length ? `<div class="dbl">${bldgText(own)}</div>` : ''}</div>${foot}${mort ? '<div class="dstamp">MORTGAGED</div>' : ''}</div>`;
}
function propInfo(i) {
  const s = SP[i]; let h = '';
  if (s.t === 'store') h += `<p class="note">${GROUPS[s.g].icon} ${esc(GROUPS[s.g].fact)}</p>`;
  h += `<div class="deedwrap">${deedHTML(i, { price: true })}</div>`;
  if (s.t === 'store') h += `<p class="note" style="margin-top:10px">The owner can only build when they own every ${esc(GROUPS[s.g].n)} store (${STREET[s.g].length} stores).</p>`;
  else if (s.t === 'harbour' && INFO.harbour) h += '';
  if (G && G.own[i]) h += `<p><b>Owner:</b> ${esc(G.P[G.own[i].p].name)}${s.t === 'store' ? `. Rent now: ${eur(rentOf(i))}` : ''}${G.own[i].mort ? ' (mortgaged: no rent)' : ''}</p>`;
  return h;
}
function tileClick(i) {
  if (!G) return;
  const s = SP[i];
  let title = s.name || s.n, kicker = 'SPACE', tone = 'neutral', body = '';
  if (s.t === 'exp') { title = 'Exposure space'; tone = 'exp'; body = `<p>${esc(INFO.exp)}</p>`; }
  else if (s.t === 'sup') { title = 'Support space'; tone = 'money'; body = `<p>${esc(INFO.sup)}</p>`; }
  else if (s.t === 'law') { title = 'Law space'; tone = 'law'; body = `<p>${esc(INFO.law)}</p>`; }
  else if (s.t === 'clean') { title = 'Clean-up day'; tone = 'water'; body = `<p>${esc(INFO.clean)}</p>`; }
  else if (s.t === 'corner') { title = s.n; body = `<p>${esc(INFO[s.k])}</p>`; }
  else { kicker = s.t === 'store' ? 'STORE' : s.t === 'harbour' ? 'HARBOUR' : 'UTILITY'; tone = 'money'; body = propInfo(i); }
  modal({ kicker, title, tone, wide: false, body, buttons: [{ id: 'ok', label: 'Close', cls: 'ghost' }] });
}

/* profile and log */
function openProfile(p) {
  const st = myProps(p).map(i => `<span class="lchip">${SP[i].ic} ${esc(SP[i].name)}${SP[i].t === 'store' ? ' · ' + G.own[i].b.length + ' bldg' : ''}${G.own[i].mort ? ' · mortgaged' : ''}</span>`).join(' ') || '<span class="empty">None yet</span>';
  const sets = fullStreets(p).map(gi => `${GROUPS[gi].icon} ${GROUPS[gi].n}`).join(', ') || 'none yet';
  const inR = countOwn(p.i), inW = G.pieces.filter(x => x.o === p.i && x.loc === 0).length;
  modal({
    kicker: p.bot ? 'BOT PLAYER' : 'PLAYER', title: `${p.icon} ${p.name}`, tone: 'neutral',
    body: `<p><b>Money:</b> ${eur(p.money)}${p.out ? ' (out of the game)' : ''}</p>
      <div class="sect">BUILDINGS</div><p>${stdCount(p)} standard (make PFAS) · ${altCount(p)} PFAS-free. Whole streets owned: ${sets}.</p>
      <div class="sect">PROPERTIES</div><div class="chips">${st}</div>
      <div class="sect">PFAS</div><p>${inR} in the river · ${inW} in Filter waste · ${p.st.produced} made by your buildings so far.</p>
      <div class="sect">CARDS</div><p>${p.research ? `Research Race discount: ${Math.round((1 - p.research) * 100)}% off the next PFAS-free building · ` : ''}${p.filters} Filter · ${p.cleanCards} Clean production · ${p.breakthrough} PFAS-free breakthrough · ${p.homeFilter} Home tap filter · ${p.subsidy} green subsidy building${p.subsidy === 1 ? '' : 's'}${p.cleanLeft ? ` · clean production active for ${p.cleanLeft} more round(s)` : ''}</p>`,
    buttons: [{ id: 'ok', label: 'Close', cls: 'ghost' }]
  });
}
function openLog() {
  const rows = G.log.slice(-90).reverse().map(l => `<div class="logl"><b>Lap ${l.r}</b>${esc(l.msg)}</div>`).join('') || '<p class="empty">Nothing has happened yet.</p>';
  modal({ kicker: 'LOG', title: 'What happened', tone: 'neutral', body: rows, buttons: [{ id: 'ok', label: 'Close', cls: 'ghost' }] });
}

/* ---------- build, sell and mortgage ---------- */
async function openBuild(p, opts) {
  opts = opts || {}; let sel = null, msg = '';
  const order = GROUPS.map((g, gi) => gi).sort((a, b) => STREET[a][0] - STREET[b][0]);
  return modal({
    kicker: opts.debt ? 'RAISE MONEY' : 'YOUR PROPERTIES', title: opts.debt ? `${p.name}: you owe ${eur(-p.money)}` : `${p.name}: build, sell and mortgage`,
    tone: opts.debt ? 'bad' : 'money', wide: true, xwide: true, body: '',
    buttons: [{ id: 'done', label: 'Done', cls: 'green' }],
    setup(card, close) {
      const body = card.querySelector('.mbody');
      const panel = i => {
        const o = G.own[i], s = SP[i]; let h = `<h3>${esc(s.name)}</h3>`;
        if (msg) h += `<div class="pmsg">${esc(msg)}</div>`;
        if (s.t === 'store') {
          const n = o.b.length, full = hasSet(p, s.g), a = buildCheck(p, i, 'std'), b = buildCheck(p, i, 'alt');
          h += `<p class="note">Buildings: ${bldgText(o)}<br>Rent now <b>${eur(rentOf(i))}</b>${n < 5 && full && !o.mort ? ` → ${eur(s.rents[n + 1])} with the next building` : ''}</p>`;
          if (!full) h += `<p class="empty">To build here you need every ${esc(GROUPS[s.g].n)} store. Still missing: ${esc(STREET[s.g].filter(j => !(G.own[j] && G.own[j].p === p.i)).map(j => SP[j].name + (G.own[j] ? ` (${G.P[G.own[j].p].name})` : ' (not bought yet)')).join(', '))}.</p>`;
          else if (n >= 5) h += '<p class="empty">Fully built: this is the automated factory.</p>';
          else {
            h += `<div class="pbtns"><button class="btn small" data-act="std" ${a.ok ? '' : 'disabled'}>Build standard · ${eur(a.price)}<br><span>makes PFAS</span></button>
              <button class="btn small green" data-act="alt" ${b.ok ? '' : 'disabled'}>Build PFAS-free · ${eur(b.price)}<br><span>makes no PFAS</span></button></div>`;
            if (!a.ok && !b.ok) h += `<p class="empty">${esc(a.why)}</p>`;
            else if (!a.ok && a.why !== 'Not enough money.') h += `<p class="empty">${esc(a.why)}</p>`;
            if (p.research > 0) h += `<p class="note">Research Race: your next PFAS-free building costs ${Math.round((1 - p.research) * 100)}% less. The price above already includes it.</p>`;
            if (p.subsidy > 0) h += `<p class="note">Green subsidy: your next ${p.subsidy} PFAS-free building${p.subsidy > 1 ? 's' : ''} cost 50% less. The price above already includes it.</p>`;
          }
          if (has('N12') && !o.mort && retroIndex(i) >= 0) { const rc = retroCheck(p, i); h += `<div class="pbtns"><button class="btn small green" data-act="retro" ${rc.ok ? '' : 'disabled'}>Retrofit to PFAS-free · ${eur(retroCost(i))}<br><span>Green Transition Grant, once per player</span></button></div>${rc.ok ? '' : `<p class="empty">${esc(rc.why)}</p>`}`; }
          if (n) h += `<div class="pbtns"><button class="btn small ghost" data-act="sell" ${sellCheck(p, i) ? '' : 'disabled'}>Sell a building · +${eur(Math.floor(o.b[n - 1].c / 2))}</button></div>${sellCheck(p, i) ? '' : '<p class="empty">Sell evenly: sell from the store with the most buildings first.</p>'}`;
        }
        if (o.mort) {
          const u = unmortgageCheck(p, i);
          h += `<div class="pbtns"><button class="btn small yellow" data-act="unmort" ${u.ok ? '' : 'disabled'}>Lift the mortgage · ${eur(unmortCost(i))}</button></div><p class="empty">Mortgaged: no rent. Lifting it costs the mortgage plus 10%.${u.ok ? '' : ' ' + u.why}</p>`;
        } else {
          const m = mortgageCheck(p, i);
          h += `<div class="pbtns"><button class="btn small yellow" data-act="mort" ${m.ok ? '' : 'disabled'}>Mortgage · +${eur(mortValue(i))}</button></div>${m.ok ? '<p class="empty">A mortgaged property earns no rent. You can lift it later for the same amount plus 10%.</p>' : `<p class="empty">${esc(m.why)}</p>`}`;
        }
        return h;
      };
      const render = () => {
        const props = myProps(p);
        if (!props.length) { body.innerHTML = '<p class="empty">You do not own anything yet. Land on a space to buy it.</p>'; return; }
        if (sel === null || !props.includes(sel)) sel = props[0];
        let left = '';
        order.forEach(gi => {
          const st = STREET[gi], mine = st.filter(i => G.own[i] && G.own[i].p === p.i); if (!mine.length) return;
          const full = hasSet(p, gi), g = GROUPS[gi];
          left += `<div class="sect"><span class="sw" style="background:${g.c}"></span>${esc(g.n.toUpperCase())} · you own ${mine.length} of ${st.length}${full ? ' · whole street ✔' : ''}</div><div class="deeds">${mine.map(i => deedHTML(i, { sm: true, sel: i === sel })).join('')}</div>`;
        });
        const other = props.filter(i => SP[i].t !== 'store');
        if (other.length) left += `<div class="sect">HARBOURS AND UTILITIES</div><div class="deeds">${other.map(i => deedHTML(i, { sm: true, sel: i === sel })).join('')}</div>`;
        const intro = opts.debt ? `Sell buildings or mortgage properties until you have <b>€0 or more</b>. You have ${eur(p.money)}.`
          : `Click a card, then build, sell or mortgage. You can only build when you own <b>every store of that colour</b>, evenly. The 5th building is the automated factory (like a hotel). Standard buildings make PFAS. PFAS-free buildings cost ${TUNE.alt} times as much and make none. You have <b>${eur(p.money)}</b>.`;
        body.innerHTML = `<p class="note">${intro}</p><div class="mgr"><div class="mgrl">${left}</div><div class="panel">${panel(sel)}</div></div>`;
      };
      render();
      body.addEventListener('click', e => {
        const d = e.target.closest('.deed[data-i]');
        if (d) { sel = +d.dataset.i; msg = ''; render(); return; }
        const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return;
        const i = sel, act = b.dataset.act; msg = '';
        if (act === 'sell') { const v = doSell(p, i); msg = `Sold a building for ${eur(v)}.`; }
        else if (act === 'mort') { doMortgage(p, i); msg = `Mortgaged for ${eur(mortValue(i))}.`; }
        else if (act === 'unmort') { doUnmortgage(p, i); msg = 'The mortgage is lifted.'; }
        else if (act === 'retro') { msg = doRetrofit(p, i) ? 'A standard building is now PFAS-free.' : 'The retrofit did not work.'; }
        else if (doBuild(p, i, act)) {
          const k = G.lastBuildPfas || 0; msg = k ? `Built. The standard building starts up and makes ${k} PFAS, which ${pfasDest()}.` : 'Built.';
          layoutPieces(); checkRiver();
        }
        renderTiles(); renderFactories(); renderPlayers(); renderTurn(); render();
        if (G.over) close('done');
      });
    }
  });
}

/* ---------- held cards ---------- */
async function openCards(p) {
  const hasR = countOwn(p.i) > 0;
  return modal({
    kicker: 'CARDS', title: `${p.name}'s cards`, tone: 'exp',
    body: `<div class="stageline"><div><b>🧪 Filter card · ${p.filters}</b><small>Moves up to 2 of your own PFAS to Filter waste${p.filterWeak ? ' (only 1 next time: your filter failed)' : ''}. Buy them at the Lab corner.</small></div><div></div>
        <button class="btn small green" data-id="filter" ${p.filters && hasR ? '' : 'disabled'}>Use</button></div>
      <div class="stageline"><div><b>✨ Clean production · ${p.cleanCards}</b><small>For 2 rounds your standard buildings add half the PFAS.${p.cleanLeft ? ` Active now: ${p.cleanLeft} round(s) left.` : ''}</small></div><div></div>
        <button class="btn small green" data-id="clean" ${p.cleanCards ? '' : 'disabled'}>Activate</button></div>
      <div class="stageline"><div><b>💡 PFAS-free breakthrough · ${p.breakthrough}</b><small>Applies by itself to your next PFAS-free building (10% cheaper).</small></div><div></div><div></div></div>
      <div class="stageline"><div><b>🚰 Home tap filter · ${p.homeFilter}</b><small>Applies by itself: you skip the next card that makes every player pay.</small></div><div></div><div></div></div>
      <div class="stageline"><div><b>🌱 Green subsidy · ${p.subsidy} building${p.subsidy === 1 ? '' : 's'}</b><small>Applies by itself to your next PFAS-free buildings: 50% of that street’s price off each.</small></div><div></div><div></div></div>${p.research ? `<div class="stageline"><div><b>🔬 Research Race · ${Math.round((1 - p.research) * 100)}% off</b><small>Applies by itself to your next PFAS-free building. All discounts together never go below ${Math.round(TUNE.altFloor * 100)}% of the price.</small></div><div></div><div></div></div>` : ''}`,
    buttons: [{ id: 'close', label: 'Close', cls: 'ghost' }],
    setup(card, close) { card.querySelectorAll('button[data-id]').forEach(b => b.addEventListener('click', () => close(b.dataset.id))); }
  });
}

/* ---------- trade ---------- */
const streetBuilt = i => SP[i].t === 'store' && STREET[SP[i].g].some(j => G.own[j] && G.own[j].b.length);
const deedsRow = list => list.length ? `<div class="deeds">${list.map(i => deedHTML(i, { sm: true })).join('')}</div>` : '<p class="empty">nothing</p>';
/* an offer: a = proposer, b = other player, ga = stores a gives, gb = stores b gives, cash = what a pays b (negative: b pays a) */
function tradeProblem(o) {
  const A = G.P[o.a], B = G.P[o.b];
  if (A.out || B.out) return 'A player is out of the game.';
  if (o.ga.some(i => !G.own[i] || G.own[i].p !== o.a) || o.gb.some(i => !G.own[i] || G.own[i].p !== o.b)) return 'A property in this offer changed owner.';
  if ([...o.ga, ...o.gb].some(streetBuilt)) return 'A street with buildings cannot be traded.';
  if (o.cash > 0 && A.money < o.cash) return `${A.name} cannot pay ${eur(o.cash)}.`;
  if (o.cash < 0 && B.money < -o.cash) return `${B.name} cannot pay ${eur(-o.cash)}.`;
  if (!o.ga.length && !o.gb.length && !o.cash) return 'The offer is empty.';
  return '';
}
async function applyTrade(o) {
  const A = G.P[o.a], B = G.P[o.b];
  o.ga.forEach(i => { G.own[i].p = o.b; }); o.gb.forEach(i => { G.own[i].p = o.a; });
  if (o.cash > 0) transfer(A, B, o.cash, 'Trade'); else if (o.cash < 0) transfer(B, A, -o.cash, 'Trade');
  const gl = o.ga.map(i => SP[i].name).join(', ') || 'nothing', rl = o.gb.map(i => SP[i].name).join(', ') || 'nothing';
  log(`Trade: ${A.name} gives ${gl}; ${B.name} gives ${rl}${o.cash ? '; cash ' + eur(Math.abs(o.cash)) + (o.cash > 0 ? ' from ' + A.name : ' from ' + B.name) : ''}`);
  renderTiles(); renderPlayers(); renderTurn();
  await say(`Trade done. ${A.name} gives ${gl}. ${B.name} gives ${rl}.${o.cash ? ` ${o.cash > 0 ? A.name : B.name} also pays ${eur(Math.abs(o.cash))}.` : ''}`, 2200);
}
const offerHTML = o => {
  const A = G.P[o.a], B = G.P[o.b];
  return `<div class="sect">${esc(A.name.toUpperCase())} GIVES</div>${deedsRow(o.ga)}<div class="sect">${esc(B.name.toUpperCase())} GIVES</div>${deedsRow(o.gb)}${o.cash ? `<p style="margin-top:10px"><b>${esc(o.cash > 0 ? A.name : B.name)} also pays ${eur(Math.abs(o.cash))}.</b></p>` : ''}`;
};

/* build an offer: p proposes to q. init pre-fills the choices (used for counter-offers). Returns the offer or null. */
async function composeTrade(p, q, init) {
  const give = new Set(init ? init.ga : []), get = new Set(init ? init.gb : []);
  let dir = init && init.cash < 0 ? 'get' : 'pay', amt = init ? Math.abs(init.cash) : 0;
  const valid = () => (give.size || get.size || amt > 0) && (amt === 0 || (dir === 'pay' ? p.money >= amt : q.money >= amt));
  const r = await modal({
    kicker: init ? 'COUNTER-OFFER' : 'TRADE', title: init ? `${p.name}: your counter-offer to ${q.name}` : `${p.name} and ${q.name}`, tone: 'neutral', wide: true, xwide: true, body: '',
    buttons: [{ id: 'go', label: init ? 'Send counter-offer' : 'Offer this trade', cls: 'green', disabled: true }, { id: 'x', label: 'Cancel', cls: 'ghost' }],
    setup(card) {
      const body = card.querySelector('.mbody'), go = card.querySelector('[data-id="go"]');
      const list = (who, side, set) => { const ps = myProps(who); return ps.length ? `<div class="deeds" data-side="${side}">${ps.map(i => deedHTML(i, { sm: true, off: streetBuilt(i), sel: set.has(i), note: streetBuilt(i) ? 'Sell the buildings on this street first.' : '' })).join('')}</div>` : '<p class="empty">Nothing to trade</p>'; };
      body.innerHTML = `<p class="note">Click the cards you want to give or get. A mortgaged property stays mortgaged. Streets with buildings cannot be traded. ${esc(q.name)} can accept, decline or make a counter-offer.</p>
        <div class="sect">${esc(p.name.toUpperCase())} GIVES</div>${list(p, 'give', give)}<div class="sect">${esc(q.name.toUpperCase())} GIVES</div>${list(q, 'get', get)}
        <div class="sect">CASH</div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div class="seg"><button type="button" data-dir="pay" class="${dir === 'pay' ? 'on' : ''}">${esc(p.name)} pays</button><button type="button" data-dir="get" class="${dir === 'get' ? 'on' : ''}">${esc(q.name)} pays</button></div>
        <input class="numin" type="number" min="0" step="10" value="${amt}" aria-label="Cash amount"> <span class="note">${esc(p.name)} has ${eur(p.money)}. ${esc(q.name)} has ${eur(q.money)}.</span></div>`;
      const inp = body.querySelector('.numin'); go.disabled = !valid();
      body.addEventListener('click', e => {
        const d = e.target.closest('.deed[data-i]');
        if (d && !d.classList.contains('off')) {
          const set = d.parentElement.dataset.side === 'give' ? give : get, i = +d.dataset.i;
          if (set.has(i)) { set.delete(i); d.classList.remove('sel'); } else { set.add(i); d.classList.add('sel'); }
          go.disabled = !valid();
        }
      });
      body.addEventListener('input', e => { if (e.target === inp) { amt = Math.max(0, Math.floor(+inp.value || 0)); go.disabled = !valid(); } });
      body.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
        dir = b.dataset.dir; body.querySelectorAll('[data-dir]').forEach(x => x.classList.toggle('on', x === b)); go.disabled = !valid();
      }));
    }
  });
  if (r !== 'go') return null;
  return { a: p.i, b: q.i, ga: [...give], gb: [...get], cash: amt ? (dir === 'pay' ? amt : -amt) : 0 };
}

/* a human answers an offer: accept, decline or counter */
async function humanRespondTrade(o, isCounter) {
  const A = G.P[o.a], B = G.P[o.b];
  for (;;) {
    const r = await modal({
      kicker: isCounter ? `COUNTER-OFFER FROM ${A.name.toUpperCase()}` : `TRADE OFFER FROM ${A.name.toUpperCase()}`, title: `${B.name}, what do you answer?`, tone: 'neutral', wide: true, body: offerHTML(o),
      buttons: [{ id: 'yes', label: 'Accept', cls: 'green' }, { id: 'counter', label: 'Counter-offer', cls: '' }, { id: 'no', label: 'Decline', cls: 'red' }]
    });
    if (r === 'yes') return { act: 'accept' };
    if (r === 'no') return { act: 'decline' };
    const c = await composeTrade(B, A, { ga: o.gb, gb: o.ga, cash: -o.cash });
    if (c) return { act: 'counter', offer: c };
  }
}

/* the talks: offers go back and forth until someone accepts or declines (max 4 offers) */
async function negotiate(o) {
  await tip('trade');
  for (let n = 0; n < 4; n++) {
    const bad = tradeProblem(o); if (bad) { await say(`Trade cancelled. ${bad}`, 1800); return false; }
    const A = G.P[o.a], B = G.P[o.b];
    const ans = B.bot ? botRespondTrade(o, n >= 2) : await humanRespondTrade(o, n > 0);
    if (ans.act === 'accept') { await applyTrade(o); return true; }
    if (ans.act === 'decline') { await say(`${B.name} declines the trade.`, 1500); return false; }
    await say(`${B.name} makes a counter-offer to ${A.name}.`, 1500);
    o = ans.offer;
  }
  await say('The talks end without a deal.', 1500); return false;
}

async function openTrade(p) {
  const others = alive().filter(q => q.i !== p.i);
  let q = others.length === 1 ? others[0] : null;
  if (!q) {
    const r = await modal({ kicker: 'TRADE', title: 'Trade with…', tone: 'neutral', body: '<p>Choose a player.</p>', buttons: [...others.map(o => ({ id: String(o.i), label: (o.bot ? '🤖 ' : '') + o.name })), { id: 'x', label: 'Cancel', cls: 'ghost' }] });
    if (r === 'x') return false; q = G.P[+r];
  }
  const o = await composeTrade(p, q, null);
  if (!o) return false;
  return negotiate(o);
}
