'use strict';
/* ---------- Board drawing (SVG). Ring: 11 by 11 grid of 100-unit cells, 40 spaces. ---------- */
const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
function setT(node, x, y, instant) {
  if (instant) node.style.transition = 'none';
  node.style.transform = `translate(${x}px,${y}px)`;
  if (instant) { void node.getBoundingClientRect(); node.style.transition = ''; }
}

const CELL = 100;
const SIDE = 10;                       // cells per side, corner to corner
function cellXY(i) {
  if (i <= 10) return [i * CELL, 0];
  if (i <= 20) return [SIDE * CELL, (i - 10) * CELL];
  if (i <= 30) return [SIDE * CELL - (i - 20) * CELL, SIDE * CELL];
  return [0, SIDE * CELL - (i - 30) * CELL];
}
function sideOf(i) {
  if (i % 10 === 0) return 'corner';
  if (i < 10) return 'top';
  if (i < 20) return 'right';
  if (i < 30) return 'bottom';
  return 'left';
}
/* The middle (river, farms, town) was drawn for a 700-unit square. It is scaled to fill the 900-unit middle. */
const CT = 'translate(100 100) scale(1.2857) translate(-100 -100)';

/* River: 20 spaces, S-shaped, 5 per row */
const RIV = [null];
[260, 360, 460, 560, 660].forEach(x => RIV.push([x, 215]));
[660, 560, 460, 360, 260].forEach(x => RIV.push([x, 355]));
[260, 360, 460, 560, 660].forEach(x => RIV.push([x, 495]));
[660, 560, 460, 360, 260].forEach(x => RIV.push([x, 635]));
const zoneOf = n => (n >= 5 && n <= 7) ? 'orchard' : (n >= 10 && n <= 13) ? 'farm' : (n >= 14 && n <= 19) ? 'town' : n === 20 ? 'sea' : '';
const isBillZone = n => n >= 5 && n <= 7 || n >= 10 && n <= 13 || n >= 14 && n <= 19;

const BOX = { x: 430, y: 698, w: 150, h: 90 }; // Filter waste box
let svgRoot, tileEls = [], spaceEls = [], badgeEls = [], pawnLayer, piecesLayer, hlEl, factEls = [];
let meterBar, meterTxt, fundTxt, wasteTxt, wasteTitle;

function bandRect(i) {
  const [x, y] = cellXY(i), s = sideOf(i);
  if (s === 'top') return { x: x + 9, y: y + 79, w: 82, h: 13, v: false };
  if (s === 'bottom') return { x: x + 9, y: y + 8, w: 82, h: 13, v: false };
  if (s === 'left') return { x: x + 79, y: y + 9, w: 13, h: 82, v: true };
  return { x: x + 8, y: y + 9, w: 13, h: 82, v: true };
}
function contentBox(i) {
  const [x, y] = cellXY(i), s = sideOf(i);
  if (s === 'top') return { cx: x + 50, y0: y + 7 };
  if (s === 'bottom') return { cx: x + 50, y0: y + 24 };
  if (s === 'left') return { cx: x + 40, y0: y + 12 };
  return { cx: x + 58, y0: y + 12 };
}

const INK = '#4A382C', PAPER = '#FFF8E7';
const ZFILL = { orchard: '#CDE9A6', farm: '#F7E2A0', town: '#F2D3B8', sea: '#A5DBEF', '': '#E7F4EE' };

function drawBoard() {
  const svg = $('#board'); svg.innerHTML = ''; svgRoot = svg;
  tileEls = []; spaceEls = []; badgeEls = []; factEls = [];
  const defs = el('defs', {}, svg);
  const grad = (id, a, b, x2, y2) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  defs.innerHTML = grad('grass', '#CBE8AE', '#A5D393', 1, 1) + grad('expg', '#FFE9BC', '#F8C47C', 0, 1) + grad('lawg', '#E3EDFB', '#B7CBEF', 0, 1) + grad('supg', '#E4F6D2', '#AEDC96', 0, 1) + grad('cleang', '#DDF1F0', '#9FD3D2', 0, 1)
    + grad('cg-payday', '#A8DB93', '#5BAA62', 1, 1) + grad('cg-hearing', '#CDBDF0', '#8D75CC', 1, 1) + grad('cg-fund', '#FBDC8C', '#E4A53A', 1, 1) + grad('cg-lab', '#98E0D2', '#4AA79A', 1, 1)
    + grad('seag', '#7FD3DD', '#359CB3', 0, 1) + grad('frame', '#3C7B73', '#27585A', 0, 1)
    + `<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#2a1a00" flood-opacity=".26"/></filter>
    <filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#2a1a00" flood-opacity=".26"/></filter>
    <filter id="wc" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="4" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="11" result="blot"/>
      <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.42  0 0 0 0 0.28  0 0 0 0.8 -0.34" result="dark"/>
      <feComposite in="dark" in2="shape" operator="in" result="darks"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.039" numOctaves="3" seed="23" result="blot2"/>
      <feColorMatrix in="blot2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 .95  0 0 0 0.7 -0.3" result="lite"/>
      <feComposite in="lite" in2="shape" operator="in" result="lites"/>
      <feMerge><feMergeNode in="shape"/><feMergeNode in="darks"/><feMergeNode in="lites"/></feMerge>
    </filter>
    <filter id="wcg" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="6" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="3" seed="10" result="blot"/>
      <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0.18  0 0 0 0 0.42  0 0 0 0 0.2  0 0 0 1.0 -0.42" result="dark"/>
      <feComposite in="dark" in2="shape" operator="in" result="darks"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.021" numOctaves="3" seed="22" result="blot2"/>
      <feColorMatrix in="blot2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 .95  0 0 0 0.9 -0.42" result="lite"/>
      <feComposite in="lite" in2="shape" operator="in" result="lites"/>
      <feMerge><feMergeNode in="shape"/><feMergeNode in="darks"/><feMergeNode in="lites"/></feMerge>
    </filter>
    <filter id="wcw" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="8" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="15" result="blot"/>
      <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.3  0 0 0 0 0.42  0 0 0 1.0 -0.45" result="dark"/>
      <feComposite in="dark" in2="shape" operator="in" result="darks"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.026" numOctaves="3" seed="27" result="blot2"/>
      <feColorMatrix in="blot2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 .95  0 0 0 0.8 -0.38" result="lite"/>
      <feComposite in="lite" in2="shape" operator="in" result="lites"/>
      <feMerge><feMergeNode in="shape"/><feMergeNode in="darks"/><feMergeNode in="lites"/></feMerge>
    </filter>
    <filter id="wc2" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="9" result="warp"/>
      <feDisplacementMap in="SourceGraphic" in2="warp" scale="4" xChannelSelector="R" yChannelSelector="G" result="shape"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="16" result="blot"/>
      <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0.6  0 0 0 0 0.45  0 0 0 0 0.3  0 0 0 0.7 -0.3" result="dark"/>
      <feComposite in="dark" in2="shape" operator="in" result="darks"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.039" numOctaves="3" seed="28" result="blot2"/>
      <feColorMatrix in="blot2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 .95  0 0 0 0.6 -0.26" result="lite"/>
      <feComposite in="lite" in2="shape" operator="in" result="lites"/>
      <feMerge><feMergeNode in="shape"/><feMergeNode in="darks"/><feMergeNode in="lites"/></feMerge>
    </filter>`;

  /* frame and ring background */
  const fr = el('g', { filter: 'url(#wc2)' }, svg);
  el('rect', { x: -16, y: -16, width: 1132, height: 1132, rx: 46, fill: 'url(#frame)' }, fr);
  el('rect', { x: -8, y: -8, width: 1116, height: 1116, rx: 40, fill: 'none', stroke: '#8FCBBF', 'stroke-width': 3, opacity: .55 }, fr);
  el('rect', { x: 0, y: 0, width: 1100, height: 1100, rx: 32, fill: '#F7EBCB' }, fr);

  drawCentre(svg);

  /* tiles: shapes first (watercolour filter), then all text on top so it stays crisp */
  const gS = el('g', { filter: 'url(#soft)' }, svg);
  const gT = el('g', { filter: 'url(#wc)' }, gS);
  textLayer = el('g', { 'pointer-events': 'none' }, svg);
  dynLayer = el('g', { 'pointer-events': 'none' }, svg);
  SP.forEach(s => { tileEls[s.i] = drawTile(s.i, gT); });

  hlEl = el('rect', { class: 'hl', x: 0, y: 0, width: 94, height: 94, rx: 14 }, svg);
  piecesLayer = el('g', { transform: CT }, svg);
  pawnLayer = el('g', {}, svg);
}
let textLayer, dynLayer;

function drawTile(i, parent) {
  const s = SP[i], [x, y] = cellXY(i);
  const g = el('g', { class: 'tile' }, parent), t = { g };
  g.addEventListener('click', () => { if (window.tileClick) tileClick(i); });
  const tx = (px, py, txt, size, fill, w, extra) => el('text', Object.assign({ x: px, y: py, 'font-size': size, 'font-weight': w || 400, 'text-anchor': 'middle', fill: fill }, extra || {}), textLayer, txt);

  if (s.t === 'corner') {
    t.base = el('rect', { x: x + 3, y: y + 3, width: 94, height: 94, rx: 18, fill: `url(#cg-${s.k})`, stroke: INK, 'stroke-width': 2.2, class: 'tbase' }, g);
    const shadow = { stroke: 'rgba(60,35,20,.55)', 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
    if (s.sub2) {
      tx(x + 50, y + 40, s.ic, 32, '#000');
      tx(x + 50, y + 59, s.n, 20, '#FFF8E7', 400, shadow);
      tx(x + 50, y + 74, s.sub, 13.5, '#FFF8E7', 400, shadow);
      tx(x + 50, y + 89, s.sub2, 14.5, '#FFF3B0', 400, shadow);
    } else {
      tx(x + 50, y + 47, s.ic, 36, '#000');
      tx(x + 50, y + 67, s.n, 20, '#FFF8E7', 400, shadow);
      tx(x + 50, y + 85, s.sub, 13, '#FFF8E7', 400, shadow);
    }
    return t;
  }
  if (s.t === 'clean') {
    t.base = el('rect', { x: x + 3, y: y + 3, width: 94, height: 94, rx: 14, fill: 'url(#cleang)', stroke: INK, 'stroke-width': 2, class: 'tbase' }, g);
    tx(x + 50, y + 54, '🧹', 40, '#000');
    tx(x + 50, y + 74, 'Clean-up', 16, '#1F6460', 400);
    tx(x + 50, y + 90, 'day', 15, '#1F6460', 400);
    return t;
  }
  if (s.t === 'exp' || s.t === 'law' || s.t === 'sup') {
    const isE = s.t === 'exp', isS = s.t === 'sup';
    t.base = el('rect', { x: x + 3, y: y + 3, width: 94, height: 94, rx: 14, fill: isE ? 'url(#expg)' : isS ? 'url(#supg)' : 'url(#lawg)', stroke: INK, 'stroke-width': 2, class: 'tbase' }, g);
    tx(x + 50, y + 66, isE ? '?' : isS ? '€' : '§', 64, isE ? '#B35F00' : isS ? '#2F7A3F' : '#3F55A8', 400);
    tx(x + 50, y + 87, isE ? 'Exposure' : isS ? 'Support' : 'Law', 16, isE ? '#8A4A00' : isS ? '#2A6B38' : '#34479A', 400);
    return t;
  }
  /* store, harbour, utility */
  const band = bandRect(i), cb = contentBox(i);
  const bandCol = s.t === 'store' ? GROUPS[s.g].c : s.t === 'harbour' ? '#2F5E8F' : s.k === 'water' ? '#2B9AC8' : '#6E9A4A';
  t.base = el('rect', { x: x + 3, y: y + 3, width: 94, height: 94, rx: 13, fill: PAPER, stroke: INK, 'stroke-width': 2, class: 'tbase' }, g);
  el('rect', { x: band.x, y: band.y, width: band.w, height: band.h, rx: 6.5, fill: bandCol, stroke: INK, 'stroke-width': 1.3 }, g);
  t.cb = cb; t.band = band;
  t.ic = tx(cb.cx, cb.y0 + 25, s.ic, 27, '#000');
  tx(cb.cx, cb.y0 + 42, s.l[0], 17, INK, 400, { stroke: INK, 'stroke-width': .5 });
  if (s.l[1]) tx(cb.cx, cb.y0 + 56.5, s.l[1], 17, INK, 400, { stroke: INK, 'stroke-width': .5 });
  t.price = tx(cb.cx, cb.y0 + 70, '', 17, '#6B563F', 400, { stroke: '#6B563F', 'stroke-width': .35 });
  t.own = el('rect', { x: x + 4, y: y + 4, width: 92, height: 92, rx: 12, fill: 'none', stroke: '#000', 'stroke-width': 6, opacity: 0, 'pointer-events': 'none' }, g);
  return t;
}

/* little hand-drawn things for the landscape */
function tree(g, x, y, s, col, apples) {
  col = col || '#5FAE6C';
  el('rect', { x: x - 2.6 * s, y: y, width: 5.2 * s, height: 13 * s, rx: 2, fill: '#8A6446', stroke: INK, 'stroke-width': 1 }, g);
  [[0, -7, 12], [-9, -1, 9.5], [9, -1, 9.5], [0, -15, 9]].forEach(c => el('circle', { cx: x + c[0] * s, cy: y + c[1] * s, r: c[2] * s, fill: col, stroke: INK, 'stroke-width': 1.1 }, g));
  el('circle', { cx: x - 3 * s, cy: y - 11 * s, r: 5 * s, fill: '#fff', opacity: .22 }, g);
  if (apples) [[-6, -5], [5, -9], [8, 1], [-1, -15], [-10, 0]].forEach(a => el('circle', { cx: x + a[0] * s, cy: y + a[1] * s, r: 2.4 * s, fill: '#E2574C', stroke: INK, 'stroke-width': .7 }, g));
}
function blossom(g, x, y, s) {
  el('path', { d: `M${x} ${y + 16 * s} q-1 -10 ${-3 * s} -16 M${x} ${y + 6 * s} q8 -4 ${12 * s} -12`, fill: 'none', stroke: '#6B4A38', 'stroke-width': 3 * s, 'stroke-linecap': 'round' }, g);
  [[0, -8, 11], [-10, -2, 8], [10, -4, 8], [-4, -16, 8], [6, -14, 7]].forEach(c => el('circle', { cx: x + c[0] * s, cy: y + c[1] * s, r: c[2] * s, fill: '#F4B3C8', stroke: '#C77A98', 'stroke-width': .9 }, g));
  [[-4, -9], [6, -6], [-10, -1], [2, -16]].forEach(c => el('circle', { cx: x + c[0] * s, cy: y + c[1] * s, r: 2.6 * s, fill: '#FFE3EC' }, g));
}
function cow(g, x, y, s, flip) {
  const f = flip ? -1 : 1, G = el('g', { transform: `translate(${x} ${y}) scale(${f * s} ${s})` }, g);
  [[-9, 9], [-3, 9], [5, 9], [11, 9]].forEach(l => el('rect', { x: l[0] - 1.5, y: l[1], width: 3, height: 8, rx: 1, fill: '#F4E9D6', stroke: INK, 'stroke-width': .9 }, G));
  el('ellipse', { cx: 1, cy: 3, rx: 15, ry: 9.5, fill: '#FFFBF0', stroke: INK, 'stroke-width': 1.2 }, G);
  el('ellipse', { cx: -3, cy: 0, rx: 5.5, ry: 4, fill: '#4A382C' }, G); el('ellipse', { cx: 7, cy: 6, rx: 4.5, ry: 3.2, fill: '#4A382C' }, G);
  el('ellipse', { cx: -17, cy: -2, rx: 7, ry: 6.2, fill: '#FFFBF0', stroke: INK, 'stroke-width': 1.2 }, G);
  el('ellipse', { cx: -20.5, cy: 0.5, rx: 3.3, ry: 2.6, fill: '#F2B7A8' }, G);
  el('circle', { cx: -16, cy: -4, r: 1.1, fill: INK }, G);
  el('path', { d: 'M-19 -7 l-2 -4 M-14 -8 l1 -4', stroke: INK, 'stroke-width': 1.3, 'stroke-linecap': 'round' }, G);
}
function wheat(g, x, y, s) {
  [-7, 0, 7].forEach((dx, k) => {
    const h = 20 + (k % 2) * 4;
    el('path', { d: `M${x + dx * s} ${y + 10 * s} q${(k - 1) * 2 * s} ${-h / 2 * s} ${(k - 1) * 3 * s} ${-h * s}`, fill: 'none', stroke: '#B8923A', 'stroke-width': 1.8 * s, 'stroke-linecap': 'round' }, g);
    for (let j = 0; j < 4; j++) el('ellipse', { cx: x + dx * s + (k - 1) * 3 * s + (j % 2 ? 2.6 : -2.6) * s, cy: y + (-h + 3 + j * 4.2) * s, rx: 2.2 * s, ry: 3.6 * s, fill: '#EBC85A', stroke: '#B8923A', 'stroke-width': .7, transform: `rotate(${j % 2 ? 28 : -28} ${x + dx * s} ${y + (-h + 3 + j * 4.2) * s})` }, g);
  });
}
function house(g, x, y, s, wall, roof) {
  el('rect', { x: x - 11 * s, y: y - 6 * s, width: 22 * s, height: 16 * s, fill: wall || '#FBE6C8', stroke: INK, 'stroke-width': 1.2 }, g);
  el('polygon', { points: `${x - 14 * s},${y - 6 * s} ${x},${y - 19 * s} ${x + 14 * s},${y - 6 * s}`, fill: roof || '#D9684F', stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, g);
  el('rect', { x: x - 3 * s, y: y + 1 * s, width: 6 * s, height: 9 * s, fill: '#8A6446', stroke: INK, 'stroke-width': .9 }, g);
  el('rect', { x: x + 4 * s, y: y - 3 * s, width: 5 * s, height: 5 * s, fill: '#BFE7F2', stroke: INK, 'stroke-width': .8 }, g);
}
function lily(g, x, y, r, flower) {
  el('path', { d: `M${x} ${y} L${x + r} ${y - r * .25} A${r} ${r * .62} 0 1 1 ${x + r * .9} ${y + r * .1} Z`, fill: '#78C56E', stroke: '#3F8A4A', 'stroke-width': 1.1 }, g);
  if (flower) { el('circle', { cx: x - r * .2, cy: y - r * .15, r: r * .28, fill: '#F8C6D6', stroke: '#C77A98', 'stroke-width': .8 }, g); }
}
function fish(g, x, y, s, flip) {
  const f = flip ? -1 : 1, G = el('g', { transform: `translate(${x} ${y}) scale(${f * s} ${s})` }, g);
  const sw = el('g', { class: 'fish' }, G);
  el('path', { d: 'M-10 0 Q-2 -7 8 -1 L15 -7 L14 0 L15 7 L8 1 Q-2 7 -10 0Z', fill: '#F59A3A', stroke: '#B85A12', 'stroke-width': 1 }, sw);
  el('circle', { cx: -5, cy: -1.2, r: 1.2, fill: INK }, sw);
}

function drawFactory(g, x, y, col) {
  el('rect', { x: x + 31, y: y - 2, width: 8, height: 22, fill: '#8A8078', stroke: INK, 'stroke-width': 1.4 }, g);
  const sm = el('circle', { cx: x + 35, cy: y - 9, r: 5.5, fill: '#fff', opacity: .85, class: 'smoke' }, g);
  el('polygon', { points: `${x},${y + 8} ${x + 12},${y} ${x + 12},${y + 8} ${x + 24},${y} ${x + 24},${y + 8} ${x + 28},${y + 8} ${x + 28},${y + 26} ${x},${y + 26}`, fill: col, stroke: INK, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, g);
  el('rect', { x: x + 4, y: y + 14, width: 6, height: 6, fill: '#FFF8E7', opacity: .8 }, g);
  el('rect', { x: x + 16, y: y + 14, width: 6, height: 6, fill: '#FFF8E7', opacity: .8 }, g);
  el('rect', { x: x + 28, y: y + 10, width: 14, height: 16, fill: col, stroke: INK, 'stroke-width': 1.6 }, g);
  return sm;
}

function drawCentre(root) {
  const svg = el('g', { transform: CT }, root);
  const land = el('g', { filter: 'url(#wcg)' }, svg);
  el('rect', { x: 112, y: 112, width: 676, height: 676, rx: 30, fill: 'url(#grass)', stroke: '#7FB57A', 'stroke-width': 3 }, land);
  [[170, 300, 52, 22, '#B7DE9B'], [760, 410, 50, 22, '#B7DE9B'], [640, 770, 70, 16, '#B7DE9B'], [215, 560, 40, 18, '#E9F3C0'], [720, 560, 44, 20, '#E9F3C0'], [330, 250, 60, 14, '#E9F3C0'], [200, 440, 30, 12, '#B0D88F'], [730, 140, 42, 14, '#E9F3C0']].forEach(p =>
    el('ellipse', { cx: p[0], cy: p[1], rx: p[2], ry: p[3], fill: p[4], opacity: .75 }, land));

  /* sea */
  const sea = el('g', { filter: 'url(#wcw)' }, svg);
  el('rect', { x: 120, y: 696, width: 290, height: 92, rx: 28, fill: 'url(#seag)', stroke: '#2B7F95', 'stroke-width': 2.5 }, sea);
  [[160, 750], [240, 772], [300, 738], [350, 765], [190, 722]].forEach(p =>
    el('path', { d: `M${p[0]} ${p[1]} q7 -6 14 0 t14 0`, fill: 'none', stroke: '#E4F7FB', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, svg));
  el('text', { x: 190, y: 746, 'font-size': 24, 'text-anchor': 'middle', fill: '#FFF8E7', stroke: 'rgba(20,70,90,.65)', 'stroke-width': 4, 'paint-order': 'stroke' }, svg, 'Sea');

  /* river path: sandy bank, turquoise water, light core */
  const d = 'M150 215 L660 215 C770 215 770 355 660 355 L260 355 C150 355 150 495 260 495 L660 495 C770 495 770 635 660 635 L260 635 L260 712';
  const rv = el('g', { filter: 'url(#wcw)' }, svg);
  [['#E6D1A0', 76], ['#B9A06C', 72, .0], ['#35A9A4', 60], ['#6FD0C4', 34]].forEach((c, k) => {
    if (k === 1) return;
    el('path', { d, fill: 'none', stroke: c[0], 'stroke-width': c[1], 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: k === 3 ? .65 : 1 }, rv);
  });
  el('path', { d, fill: 'none', stroke: '#F3FFFB', 'stroke-width': 2.4, 'stroke-dasharray': '2 15', 'stroke-linecap': 'round', opacity: .8 }, svg);
  /* goldfish and lily pads, because rivers are lovely */
  fish(svg, 205, 215, .8); fish(svg, 700, 295, .7, true); fish(svg, 415, 355, .75, true); fish(svg, 300, 495, .7); fish(svg, 575, 635, .75, true);
  lily(svg, 560, 322, 10, true); lily(svg, 300, 384, 9); lily(svg, 610, 468, 9, true); lily(svg, 345, 664, 10);

  /* landscape for the three zones (drawn in the gaps between the river rows) */
  const dec = el('g', {}, svg);
  tree(dec, 488, 270, .95, '#5FAE6C', true); tree(dec, 540, 266, 1.05, '#70BB6A', true); tree(dec, 592, 270, .95, '#5FAE6C', true); tree(dec, 648, 262, .8, '#7CC274', true);
  cow(dec, 352, 418, .9); cow(dec, 452, 420, .9, true); wheat(dec, 402, 418, 1); wheat(dec, 520, 420, .9);
  house(dec, 480, 566, 1, '#FBE6C8', '#D9684F'); house(dec, 600, 566, 1, '#E8F0D8', '#5E8FB8'); house(dec, 660, 570, .8, '#FBE6C8', '#E0A03A');
  el('rect', { x: 530, y: 560, width: 20, height: 20, rx: 3, fill: '#9AD4E6', stroke: INK, 'stroke-width': 1.2 }, dec);
  el('path', { d: 'M536 560 v-10 h8 v10', fill: '#CFE9F2', stroke: INK, 'stroke-width': 1.2 }, dec);
  blossom(dec, 150, 560, 1.15); blossom(dec, 760, 540, 1); tree(dec, 735, 700, .9, '#6FB86B'); tree(dec, 175, 380, .85, '#78BE76');
  [[160, 640], [180, 655], [720, 240], [196, 300]].forEach(p => el('path', { d: `M${p[0]} ${p[1]} l-3 -9 M${p[0]} ${p[1]} l3 -10 M${p[0]} ${p[1]} l0 -11`, stroke: '#4F9A57', 'stroke-width': 2, 'stroke-linecap': 'round' }, dec));
  const pill = (x, y, w, txt, fill) => {
    el('rect', { x: x - w / 2, y: y - 15, width: w, height: 22, rx: 11, fill, stroke: INK, 'stroke-width': 1.3, opacity: .96 }, svg);
    el('text', { x, y, 'font-size': 15, 'text-anchor': 'middle', fill: '#3B2E27' }, svg, txt);
  };
  pill(540, 305, 122, 'Orchard farm', ZFILL.orchard); pill(400, 452, 160, 'Cow and wheat farm', ZFILL.farm); pill(540, 600, 70, 'Town', ZFILL.town);

  /* factories (source of the river) */
  const fg = el('g', {}, svg);
  COL.forEach((c, k) => {
    const x = 128 + k * 56, y = 134;
    el('line', { x1: x + 21, y1: y + 26, x2: x + 21, y2: 196, stroke: c.c, 'stroke-width': 6, 'stroke-linecap': 'round' }, fg);
    const g = el('g', { opacity: .3 }, fg);
    const sm = drawFactory(g, x, y, c.c);
    const lab = el('text', { x: x + 14, y: y + 22, 'font-size': 15, 'text-anchor': 'middle', fill: INK }, g, '');
    factEls[k] = { g, sm, lab };
  });

  /* river spaces */
  for (let n = 1; n <= 20; n++) {
    const [cx, cy] = RIV[n];
    spaceEls[n] = el('circle', { cx, cy, r: 28, fill: ZFILL[zoneOf(n)], stroke: '#FFF8E7', 'stroke-width': 4 }, svg);
    el('circle', { cx, cy, r: 30.5, fill: 'none', stroke: 'rgba(60,40,25,.45)', 'stroke-width': 1.3 }, svg);
    el('text', { x: cx, y: cy + 46, 'font-size': 16, 'text-anchor': 'middle', fill: '#1F4F5C', stroke: '#FFF8E7', 'stroke-width': 4, 'paint-order': 'stroke' }, svg, String(n));
    const bg = el('g', { opacity: 0 }, svg);
    el('rect', { x: cx + 14, y: cy - 38, width: 34, height: 20, rx: 10, fill: INK, stroke: '#FFF8E7', 'stroke-width': 2 }, bg);
    const bt = el('text', { x: cx + 31, y: cy - 23, 'font-size': 15, 'text-anchor': 'middle', fill: '#FFF8E7' }, bg, '');
    badgeEls[n] = { bg, bt };
  }

  /* river meter and fund */
  el('rect', { x: 500, y: 122, width: 280, height: 30, rx: 15, fill: PAPER, stroke: INK, 'stroke-width': 1.6 }, svg);
  meterBar = el('rect', { x: 504, y: 126, width: 0, height: 22, rx: 11, fill: '#35A9A4' }, svg);
  meterTxt = el('text', { x: 640, y: 144, 'font-size': 18, 'text-anchor': 'middle', fill: INK, stroke: '#FFF8E7', 'stroke-width': 4, 'paint-order': 'stroke' }, svg, '');
  el('rect', { x: 500, y: 158, width: 280, height: 24, rx: 12, fill: '#FCEBB6', stroke: INK, 'stroke-width': 1.4 }, svg);
  fundTxt = el('text', { x: 640, y: 175, 'font-size': 16.5, 'text-anchor': 'middle', fill: '#7A4B00' }, svg, '');

  /* Filter waste */
  el('rect', { x: BOX.x, y: BOX.y, width: BOX.w, height: BOX.h, rx: 18, fill: '#EAF6EC', stroke: '#4F9A87', 'stroke-width': 3, 'stroke-dasharray': '7 5' }, svg);
  wasteTitle = el('text', { x: BOX.x + BOX.w / 2, y: BOX.y + 18, 'font-size': 16, 'text-anchor': 'middle', fill: '#2B6B5A' }, svg, 'Filter waste');
  wasteTxt = el('text', { x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h - 7, 'font-size': 13.5, 'text-anchor': 'middle', fill: '#2B6B5A' }, svg, 'stored, not destroyed');

  /* legend */
  el('rect', { x: 596, y: 698, width: 192, height: 90, rx: 18, fill: PAPER, stroke: INK, 'stroke-width': 1.6, opacity: .96 }, svg);
  [['orchard', 'Orchard farm (5–7)'], ['farm', 'Farm (10–13)'], ['town', 'Town (14–19)'], ['sea', 'Sea (20)']].forEach((z, k) => {
    el('circle', { cx: 612, cy: 716 + k * 16, r: 5.5, fill: ZFILL[z[0]], stroke: INK, 'stroke-width': 1.1 }, svg);
    el('text', { x: 624, y: 721 + k * 16, 'font-size': 14.5, fill: '#4A382C' }, svg, z[1]);
  });
  el('text', { x: 692, y: 782, 'font-size': 12.5, 'text-anchor': 'middle', fill: '#B03A3A' }, svg, 'Farm and town PFAS cost a bill');
}

/* ---------- rendering from state ---------- */
const POFF = { 1: [[0, 0]], 2: [[-15, 0], [15, 0]], 3: [[-15, -11], [15, -11], [0, 15]], 4: [[-15, -13], [15, -13], [-15, 13], [15, 13]] };
function makePawn(p) {
  const g = el('g', { class: 'pawn' }, pawnLayer);
  el('ellipse', { cx: 0, cy: 14, rx: 12, ry: 4, fill: 'rgba(0,0,0,.28)' }, g);
  el('circle', { r: 15, fill: COL[p.i].c, stroke: '#FFF8E7', 'stroke-width': 3.5 }, g);
  el('circle', { r: 17.5, fill: 'none', stroke: INK, 'stroke-width': 1.3 }, g);
  el('text', { y: 6, 'font-size': 16, 'text-anchor': 'middle' }, g, p.icon);
  p.pawn = g;
  const [x, y] = cellXY(0); setT(g, x + 50, y + 50, true);
}
function renderPawns() {
  const byTile = {};
  G.P.forEach(p => { if (!p.out) (byTile[p.pos] = byTile[p.pos] || []).push(p); });
  for (const k in byTile) {
    const arr = byTile[k], [x, y] = cellXY(+k);
    arr.forEach((p, j) => { const o = POFF[arr.length][j]; setT(p.pawn, x + 50 + o[0], y + 50 + o[1]); });
  }
  G.P.forEach(p => {
    p.pawn.style.display = p.out ? 'none' : '';
    p.pawn.classList.toggle('act', p.i === G.turn && !G.over);
  });
  const c = G.P[G.turn];
  if (c && hlEl) { const [x, y] = cellXY(c.pos); hlEl.setAttribute('x', x + 3); hlEl.setAttribute('y', y + 3); }
}

/* owner label: a coloured bar that sticks out of the tile edge (no icon). Longer than before, not wider. */
function drawTag(g, i, pi) {
  const [x, y] = cellXY(i), side = sideOf(i), c = COL[pi];
  const r = side === 'top' ? { x: x + 26, y: y - 23, w: 48, h: 27 } : side === 'bottom' ? { x: x + 26, y: y + 96, w: 48, h: 27 }
    : side === 'left' ? { x: x - 13, y: y + 14, w: 17, h: 72 } : { x: x + 96, y: y + 14, w: 17, h: 72 };
  el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 6, fill: c.c, stroke: INK, 'stroke-width': 2.2 }, g);
}
/* a small factory: brown with smoke = standard (makes PFAS), green with a leaf = PFAS-free */
function smallFactory(g, cx, cy, std) {
  const fill = std ? '#C27A4B' : '#7FCB84', stroke = std ? '#6B3A22' : '#1F7A40';
  el('rect', { x: cx + 2.5, y: cy - 9, width: 4.6, height: 9, fill: std ? '#857569' : '#2F8F52', stroke: INK, 'stroke-width': 1 }, g);
  el('polygon', { points: `${cx - 8},${cy + 7} ${cx - 8},${cy - 2} ${cx - 3},${cy - 5} ${cx - 3},${cy - 2} ${cx + 2},${cy - 5} ${cx + 2},${cy - 2} ${cx + 8},${cy - 2} ${cx + 8},${cy + 7}`, fill, stroke, 'stroke-width': 1.7, 'stroke-linejoin': 'round' }, g);
  if (std) el('circle', { cx: cx + 5.2, cy: cy - 12.5, r: 3, fill: '#fff', stroke: '#9A9088', 'stroke-width': .9 }, g);
  else el('text', { x: cx + 5, y: cy - 9.5, 'font-size': 10, 'text-anchor': 'middle' }, g, '🌱');
}
/* buildings sit ON the colour strip, like Monopoly houses: 1 to 4 small factories, then one big factory (like a hotel) */
function bandFactory(g, cx, cy, std, big) {
  const k = big ? 1.55 : 1.05, fill = big ? (std ? '#A8402B' : '#3E9E5A') : (std ? '#C27A4B' : '#7FCB84'), stroke = std ? '#5E2E1A' : '#1F6B3A';
  const f = el('g', { transform: `translate(${cx} ${cy}) scale(${k})` }, g);
  el('rect', { x: 1.5, y: -7.5, width: 4.6, height: 7.5, fill: std ? '#6F6359' : '#2F8F52', stroke: INK, 'stroke-width': 1 }, f);
  if (big) el('rect', { x: -6.5, y: -6.5, width: 4, height: 6.5, fill: std ? '#6F6359' : '#2F8F52', stroke: INK, 'stroke-width': 1 }, f);
  el('polygon', { points: '-8.5,8 -8.5,-1 -3.5,-4 -3.5,-1 1.5,-4 1.5,-1 8.5,-1 8.5,8', fill, stroke, 'stroke-width': 1.7, 'stroke-linejoin': 'round' }, f);
  el('rect', { x: -6, y: 1.5, width: 3.2, height: 3.2, fill: '#FFF8E7', opacity: .85 }, f);
  el('rect', { x: 0, y: 1.5, width: 3.2, height: 3.2, fill: '#FFF8E7', opacity: .85 }, f);
  if (!std) el('text', { x: 4.5, y: 6.5, 'font-size': 6.5, 'text-anchor': 'middle' }, f, '🌱');
}
function drawBuildings(t, s, o) {
  const g = t.dyn, n = o.b.length; if (!n) return;
  const b = t.band, mx = b.x + b.w / 2, my = b.y + b.h / 2;
  const at = (k, cnt, step) => b.v ? [mx, my + (k - (cnt - 1) / 2) * step] : [mx + (k - (cnt - 1) / 2) * step, my];
  if (n === 5) { const [x, y] = at(0, 1, 0); bandFactory(g, x, y + 2, o.b[4].m === 'std', true); return; }
  o.b.forEach((bd, k) => { const [x, y] = at(k, n, 20); bandFactory(g, x, y + 2, bd.m === 'std', false); });
}
function renderTiles() {
  SP.forEach(s => {
    const t = tileEls[s.i]; if (!t || !t.own) return;
    const o = G.own[s.i];
    if (t.dyn) t.dyn.remove();
    t.dyn = el('g', {}, dynLayer);
    if (o) {
      t.own.setAttribute('stroke', COL[o.p].c); t.own.setAttribute('opacity', 1);
      drawTag(t.dyn, s.i, o.p);
      const col = COL[o.p].d;
      t.price.setAttribute('fill', col); t.price.setAttribute('stroke', col);
      if (s.t === 'store') { t.price.textContent = o.mort ? '' : eur(rentOf(s.i)); drawBuildings(t, s, o); }
      else if (s.t === 'harbour') { t.price.textContent = o.mort ? '' : eur(rentOf(s.i)); t.ic.setAttribute('opacity', 1); }
      else { t.price.textContent = o.mort ? '' : (utilCount(G.P[o.p]) >= 2 ? 10 : 4) + '× roll'; t.ic.setAttribute('opacity', 1); }
      if (o.mort) {
        const [mx, my] = cellXY(s.i);
        el('rect', { x: mx + 4, y: my + 4, width: 92, height: 92, rx: 12, fill: 'rgba(80,70,64,.52)' }, t.dyn);
        el('text', { x: mx + 50, y: my + 56, 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle', fill: '#fff', stroke: '#4A382C', 'stroke-width': 3.2, 'paint-order': 'stroke', transform: `rotate(-22 ${mx + 50} ${my + 52})` }, t.dyn, 'MORTGAGED');
      }
    } else {
      t.own.setAttribute('opacity', 0);
      t.price.setAttribute('fill', '#6B563F'); t.price.setAttribute('stroke', '#6B563F');
      t.price.textContent = eur(priceOf(s.i)); t.ic.setAttribute('opacity', 1);
    }
  });
}

const PL = { 1: [[0, 0]], 2: [[-7, 0], [7, 0]], 3: [[-8, -5], [8, -5], [0, 8]], 4: [[-7, -7], [7, -7], [-7, 7], [7, 7]], 5: [[-9, -9], [9, -9], [0, 0], [-9, 9], [9, 9]] };
const PGRID = [[-12, -12], [0, -12], [12, -12], [-12, 0], [0, 0], [12, 0], [-12, 12], [0, 12], [12, 12]];
function pcol(o) { return o < 0 ? GREY : COL[o].c; }
function makePieceEl(pc) {
  const g = el('g', { class: 'pcg' }, piecesLayer);
  el('circle', { r: 6, class: 'pc2 pop', fill: pcol(pc.o) }, g);
  pc.el = g; return pc;
}
function addPiece(owner, loc) {
  const pc = { id: G.nextId++, o: owner, loc, fresh: true };
  makePieceEl(pc); G.pieces.push(pc);
  return pc;
}
function layoutPieces() {
  const groups = {};
  G.pieces.slice().sort((a, b) => (a.o - b.o) || (a.id - b.id)).forEach(pc => { (groups[pc.loc] = groups[pc.loc] || []).push(pc); });
  for (let n = 1; n <= 20; n++) badgeEls[n].bg.setAttribute('opacity', 0);
  for (const loc in groups) {
    const arr = groups[loc], L = +loc;
    arr.forEach((pc, k) => {
      let x, y;
      if (L === 0) {
        x = BOX.x + 16 + (k % 10) * 13.2; y = BOX.y + 32 + Math.floor(k / 10) * 12;
      } else {
        const base = RIV[L], cnt = Math.min(arr.length, 9);
        const lay = cnt <= 5 ? PL[cnt] : PGRID, o = lay[k % cnt];
        x = base[0] + o[0]; y = base[1] + o[1];
      }
      setT(pc.el, x, y, pc.fresh); pc.fresh = false;
    });
    if (L >= 1 && arr.length > 9) { badgeEls[L].bg.setAttribute('opacity', 1); badgeEls[L].bt.textContent = arr.length; }
  }
  const n = riverCount(), w = (G.pieces.length - n);
  meterBar.setAttribute('width', Math.min(1, n / G.LIMIT) * 272);
  meterBar.setAttribute('fill', n / G.LIMIT > .75 ? '#E5484D' : n / G.LIMIT > .5 ? '#F0A020' : '#3F9FD8');
  meterTxt.textContent = `River: ${n} of ${G.LIMIT} PFAS`;
  fundTxt.textContent = `🏦 Fund: ${eur(G.fund)}`;
  wasteTitle.textContent = w ? `Filter waste · ${w}` : 'Filter waste';
}
function renderFactories() {
  G.P.forEach(p => {
    const f = factEls[p.i]; if (!f) return;
    const n = bldgs(p).length, std = stdCount(p);
    f.g.setAttribute('opacity', p.out ? .15 : n ? 1 : .3);
    f.lab.textContent = n ? n : '';
    f.sm.setAttribute('opacity', std ? .85 : 0);
  });
}
function flashZones() {
  const locs = new Set(G.pieces.filter(p => p.loc >= 1 && isBillZone(p.loc)).map(p => p.loc));
  locs.forEach(n => { spaceEls[n].classList.add('flash'); setTimeout(() => spaceEls[n].classList.remove('flash'), 1600); });
}
