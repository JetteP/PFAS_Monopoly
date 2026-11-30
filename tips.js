'use strict';
/* ---------- Tips: a short explanation the first time something new happens. Can be turned off. ---------- */
UI.tips = true;
function setTips(on) {
  UI.tips = on;
  const b = $('#tipsBtn'); if (b) { b.textContent = on ? '💡 Tips: on' : '💡 Tips: off'; b.classList.toggle('off', !on); }
}
const queueTip = k => { if (G && UI.tips && !G.tipsSeen[k] && !G.tipQueue.includes(k)) G.tipQueue.push(k); };
async function tip(key) {
  if (!G || !UI.tips || G.tipsSeen[key] || !TIPS[key] || !humansLeft()) return;
  G.tipsSeen[key] = true;
  const t = TIPS[key];
  const r = await modal({
    kicker: 'TIP · FIRST TIME THIS HAPPENS', title: t.title, tone: 'water', wide: !!t.wide, body: t.body(),
    buttons: [{ id: 'ok', label: 'Got it', cls: 'green' }, { id: 'off', label: 'Turn tips off', cls: 'ghost' }]
  });
  if (r === 'off') setTips(false);
}

/* the river as a strip of 20 spaces, with the zones coloured */
function riverStrip(withDie) {
  const z = n => (n >= 5 && n <= 7) ? 'orchard' : (n >= 10 && n <= 13) ? 'farm' : (n >= 14 && n <= 19) ? 'town' : n === 20 ? 'sea' : 'plain';
  const cells = Array.from({ length: 20 }, (_, k) => `<i class="rc ${z(k + 1)}">${k + 1}</i>`).join('');
  return `<div class="rstrip"><div class="rcells">${cells}</div>
    <div class="rlab"><span style="flex:4">start</span><span style="flex:3" class="lo">orchard farm</span><span style="flex:2"></span><span style="flex:4" class="lf">farm</span><span style="flex:6" class="lt">town</span><span style="flex:1" class="ls">sea</span></div>
    <div class="rarrow">PFAS flow this way →${withDie ? ' &nbsp; each lap the Flow die moves every PFAS 2 to 5 spaces' : ''}</div></div>`;
}
const dots = () => (G ? G.P.slice(0, G.n) : []).map(p => `<span class="pdot big" style="background:${COL[p.i].c}"></span>`).join('');

const TIPS = {
  lap: { title: 'The end of a lap', wide: true, body: () => `<p>A <b>lap</b> is over when every player has passed Pay day since the last one. This happens about once every 6 turns each. Then things happen in this order:</p>
    <ol><li><b>Harbour owners</b> earn import income (if product bans are in force).</li><li>The <b>Flow die</b> moves the PFAS down the river (only if there is PFAS in it).</li><li>One <b>lap statement</b> shows the <b>fine</b> for the PFAS of your colour and the <b>community bill</b> for PFAS on the farms and in the town. Fines go into the Fund.</li><li>Everyone <b>votes on a law</b>.</li></ol>
    <p class="note">Nothing of this happens in between, so turns stay quick.</p>` },
  pfas: { title: 'PFAS is in the river', wide: true, body: () => `<p>PFAS has entered the river for the first time. It enters in three ways:</p>
    <ul><li>You <b>build a standard building</b>: 1 PFAS.</li><li>A customer <b>pays rent at a store with a standard building</b>: 1 PFAS. It does not matter how many buildings the store has.</li><li>Some <b>Exposure cards</b> add PFAS.</li></ul>
    <p>PFAS-free buildings never add any. The PFAS gets the <b>colour of the owner</b> ${dots()}. Each lap you pay a fine for every PFAS of your colour. PFAS never disappear: a Filter card only moves it into storage.</p>${riverStrip(false)}` },
  flow: { title: 'The Flow die', wide: true, body: () => `<p>The Flow die decides <b>how far the PFAS travels</b> down the river. It is rolled once per lap, and only when there is PFAS in the river. Every PFAS moves the same number of spaces.</p>${riverStrip(true)}
    <ul><li><b>Orchard farm, farm and town:</b> PFAS on these spaces cost everyone a <b>community bill</b> at the end of each lap.</li><li><b>Space 20, the sea:</b> PFAS stop here for ever. They still count towards the river limit (${G ? G.LIMIT : ''} PFAS). If the river holds that many, everyone loses.</li></ul>` },
  fine: { title: 'Fines for your PFAS', body: () => `<p>At the end of a lap you pay <b>${eur(has('G2') ? TUNE.fineG2 : TUNE.fine)} for every PFAS of your colour</b> that is in the river ${dots()}. This is the <b>penalty for the polluter</b>. The community bill (next tip) is a separate cost that everyone shares. Both are shown together in one lap statement.</p><p>All fines go into the <b>Fund</b>. Land on the Fund corner and you take half of the pot. Filter cards (bought at the Lab) can move your PFAS into storage, so they stop costing fines.</p>` },
  bill: { title: 'The community bill', body: () => `<p>PFAS on the orchard farm, the farm and in the town cost <b>every player</b> money: ${eur(TUNE.bill)} per PFAS, the same for everyone, whoever caused it. This is the clean-up and water-treatment cost that society carries. This is the <b>cost gap</b>: the polluter and everybody else pay the same.</p><p>The law <b>Polluter pays</b> changes this: then each PFAS is billed to its owner.</p>` },
  fund: { title: 'The Fund', body: () => `<p>All fines go into the Fund. When you land here you take <b>half of the pot</b> and one of your own PFAS goes to Filter waste for free.</p>` },
  lab: { title: 'The Lab and Filter cards', body: () => `<p>Here you can buy a <b>Filter card</b> for ${eur(TUNE.filter)}. It moves up to 2 of your own PFAS from the river into Filter waste.</p><p>They are only <b>stored, not destroyed</b>, and a “Waste leaks” card can bring them back. Your standard buildings keep making new PFAS.</p>` },
  hearing: { title: 'The Hearing (and jail)', body: () => `<p>At the Hearing you can pay ${eur(hearingFee())} and <b>repeal a law</b> that is in force. There is <b>no vote</b>: you choose which law stops. The law goes back to the bottom of the deck.</p><p>The Hearing is also the <b>jail</b>: you are sent here for three doubles in a row or for an “Illegal dumping” card. You get out by paying ${eur(TUNE.jailFee)} or by rolling a double.</p>` },
  harbour: { title: 'Harbours', body: () => `<p>Rent depends on how many of the 4 harbours the owner has: €25, €50, €100 or €200.</p><p>Twist: imported goods avoid national rules. At the end of each lap the owner also earns ${eur(TUNE.imports)} per harbour for each <b>product ban</b> in force: the foam ban, the essential-use test and the phase-out (not while the group restriction is in force).</p>` },
  util: { title: 'Water Works and Waste Treatment', body: () => `<p>Rent is <b>4 times your dice roll</b>, or 10 times if the owner has both.</p><p>The Water Works owner also collects the money when a card makes every player pay. The Waste Treatment owner earns a ${eur(75)} fee when another player uses a Filter card.</p>` },
  exposure: { title: 'Exposure cards', body: () => `<p>An Exposure card shows what happens when PFAS gets out: something in the river, in your wallet, or in the world around the factories. Some cards have <b>small print</b> that only applies while a certain law is in force.</p><p>Cards that charge you per building cost much less for <b>PFAS-free</b> buildings.</p>` },
  support: { title: 'Support cards', body: () => `<p>A Support card is <b>good news</b>: a grant, a prize, a clean-up contract, a free filter, or a <b>green subsidy</b> that makes your next PFAS-free buildings 50% cheaper. Subsidy cards are kept until you build.</p><p>PFAS-free builders get the most out of these cards.</p>` },
  cleanup: { title: 'Clean-up day', body: () => `<p>Land here and <b>one of your own PFAS</b> in the river moves to Filter waste, for free. If you have <b>no standard buildings</b>, two move. The worst-placed PFAS go first (town and farm cost the community bill).</p><p>They are only <b>stored, not destroyed</b>, and your standard buildings keep making new ones.</p>` },
  auction: { title: 'Auctions', body: () => `<p>When you land on a property nobody owns, you can <b>buy it</b> at the list price or <b>auction</b> it. If you cannot afford it, it goes to auction.</p><p>Everyone can bid, including you, with cash only. The <b>highest bid when the timer ends</b> wins and pays that amount, which can be more or less than the list price. A bid in the last 5 seconds restarts the clock at 5 seconds. If nobody bids, the property stays for sale.</p>` },
  law: { title: 'Law spaces', body: () => `<p>Landing on a law space makes you a <b>dictator</b> for a moment: you draw 2 laws and choose 1 (or none). It is in force at once, with no vote.</p><p>Laws also come up for a <b>vote</b> at the end of every lap.</p>` },
  doubles: { title: 'Doubles', body: () => `<p>If both dice show the same number, you move and then <b>roll again</b>. Three doubles in a row send you to jail (the Hearing corner), because so many quick production runs look like secret dumping.</p>` },
  build: { title: 'Building', wide: true, body: () => `<p>You can build on a street when you own <b>every store of that colour</b>. Click a card, then choose:</p>
    <ul><li><b>Standard</b> building: the Monopoly price, but it makes PFAS (a fine and a bill for you, and the risk of heavy cards).</li><li><b>PFAS-free</b> building: ${TUNE.alt} times the price, makes none.</li><li><b>Sell</b> a building for half, or <b>mortgage</b> a property for half its price (no rent while mortgaged).</li></ul><p>The 5th building is the automated factory, like a hotel.</p>` },
  trade: { title: 'Trading', body: () => `<p>Click cards to give or get, add cash if you like, and make an offer. The other player can <b>accept</b>, <b>decline</b> or make a <b>counter-offer</b>. Bots do this too.</p>` }
};
