'use strict';
/* ---------- The complete rules, opened with the home icon ---------- */
function openRules() {
  const lim = G ? G.LIMIT : Math.round(60 * TUNE.limScale);
  const streetRows = SP.filter(x => x.t === 'store').map(x => { const g = GROUPS[x.g];
    return `<tr><td><span class="sw" style="background:${g.c}"></span>${esc(x.name)}</td><td>${eur(x.price)}</td><td>${eur(x.rents[0] * TUNE.rent)}</td><td>${eur(x.rents[0] * TUNE.rent * 2)}</td>`
      + [1, 2, 3, 4, 5].map(k => `<td>${eur(x.rents[k] * TUNE.rent)}</td>`).join('') + `<td>${eur(g.hc)}</td><td>${eur(Math.round(g.hc * TUNE.alt / 5) * 5)}</td><td>${eur(mortValue(x.i))}</td></tr>`; }).join('');
  const lawRows = Object.keys(LAWS).map(id => {
    const L = LAWS[id], fx = [...L.fx, ...lawPriceLines(id)];
    return `<div class="rl"><b>${esc(L.t)}</b><br>${esc(L.what)}${fx.length ? `<ul>${fx.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${L.fail ? `<div class="failnote">${esc(L.fail)}</div>` : ''}</div>`;
  }).join('');
  const supRows = SUPPORT.map(c => `<div class="rl"><b>${esc(c.t)}</b><br>${esc(c.text)}</div>`).join('');
  const expoRows = EXPO.map(c => `<div class="rl"><b>${esc(c.t)}</b><br>${esc(c.text)}${c.small ? `<br><i>Small print: ${esc(c.small)}</i>` : ''}</div>`).join('');
  const S = [
    ['Quick start', true, `<ol>
      <li>You win by being the <b>last player who is not bankrupt</b>. Put the other players out of business with rent, fines and card costs.</li>
      <li><b>Everybody loses together</b> if the river holds ${lim} PFAS (with this number of players). PFAS never leave the river.</li>
      <li>Buy streets, own <b>every store of one colour</b>, then build <b>factory buildings</b> on them. Buildings raise the rent a lot, like houses and hotels in Monopoly.</li>
      <li>Prices, rents and building costs are <b>exactly those of Monopoly</b>. Each building is <b>standard</b> (the Monopoly price, but it makes PFAS) or <b>PFAS-free</b> (${TUNE.alt} times the price, makes none).</li>
      <li>Fines, the community bill and many Exposure cards cost you more when you own PFAS or standard buildings.</li></ol>`],
    ['A turn, step by step', false, `<ol>
      <li>You may <b>Build</b>, <b>Trade</b> or use a <b>Card</b> before you roll.</li>
      <li>Press <b>Roll dice</b>. You move that many spaces clockwise. Passing Pay day gives you ${eur(PAYDAY)}. If both dice show the same number (a <b>double</b>), you roll again after your move. <b>Three doubles in a row</b> send you to jail.</li>
      <li>You use the space you land on (buy it, pay rent, draw a card, and so on).</li>
      <li>After your move you can still <b>Build</b>, <b>Trade</b> or use a <b>Card</b>. When you are done, press <b>End turn</b>.</li>
      <li>Nothing happens to the river after each turn. When every player has passed Pay day, a <b>lap</b> ends (see “End of a lap”).</li></ol>
      <p>If a player rolls but forgets to build, they can still build before pressing End turn.</p>`],
    ['Money, Pay day and bankruptcy', false, `<ul>
      <li>Everyone starts with <b>${eur(TUNE.start)}</b>.</li>
      <li><b>Pass</b> Pay day: collect ${eur(PAYDAY)}. <b>Land exactly on</b> Pay day: collect ${eur(PAYDAY * 2)} (the ${eur(PAYDAY)} for passing, plus ${eur(PAYDAY)} for landing).</li>
      <li>If your money drops below €0, you must raise cash: <b>sell buildings</b> (you get half of what you paid) and <b>mortgage properties</b> (see Mortgages). A person chooses what to sell or mortgage. A bot does it by itself.</li>
      <li>If you cannot get back to €0, you are <b>bankrupt and out</b>. All your properties go to the player you owed last (if the last bill was a fine or card, they go back to the bank). Your buildings are lost. Mortgaged properties stay mortgaged. Your PFAS stay in the river.</li>
      <li>Fines go into the <b>Fund</b> (see the Fund corner).</li></ul>`],
    ['Streets, rent and building prices', false, `<p>When you land on a property nobody owns, you may buy it for the listed price, or <b>auction</b> it: everyone who is still in the game can bid (cash only), the highest bid when the timer ends wins, and a bid in the last 5 seconds restarts the clock at 5 seconds. If you cannot afford the listed price, it must be auctioned. If nobody bids, it stays for sale. When you land on someone else’s property, you pay rent.</p>
      <table class="tbl sm"><tr><th>STORE</th><th>BUY</th><th>RENT</th><th>WHOLE STREET, EMPTY</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>EACH BUILDING: STANDARD</th><th>EACH BUILDING: PFAS-FREE</th><th>MORTGAGE</th></tr>${streetRows}</table>
      <p class="note">Columns 1 to 5 are the rent with that many buildings on that store (5 is the automated factory, like a hotel). Building prices are before laws and differ per street, like houses in Monopoly: the dearer the street, the dearer each building. A PFAS-free building costs ${TUNE.alt} times the standard price of its own street. Laws and cards change them.</p>
      <ul><li><b>Harbours:</b> rent €25 if the owner has 1 harbour, €50 for 2, €100 for 3, €200 for 4.</li>
      <li><b>Water Works and Waste Treatment:</b> rent is 4 times your dice roll, or 10 times if the owner has both.</li>
      <li>The harbours are South, West, North and East Harbour.</li>
      <li><b>Harbour twist:</b> while the group restriction is not in force, each harbour pays its owner ${eur(TUNE.imports)} for every product ban in force (foam ban, essential-use test, phase-out), at the end of each lap.</li></ul>`],
    ['Mortgages and selling', false, `<ul>
      <li>You can <b>mortgage</b> any property you own for <b>half its price</b>, at any time you can open your properties (Build button). Before you mortgage a store, every building on its street must be sold.</li>
      <li>A mortgaged property earns <b>no rent</b>. It shows a grey “MORTGAGED” mark on the board.</li>
      <li>To <b>lift</b> a mortgage, pay the mortgage amount plus <b>10%</b>. You cannot build on a street while one of its stores is mortgaged.</li>
      <li>You can <b>sell buildings</b> back to the bank for half of what you paid, evenly (the store with the most buildings first).</li>
      <li>You can sell a property to another player with <b>Trade</b>: pick the cards and the cash. A mortgaged property stays mortgaged.</li></ul>`],
    ['Building', false, `<ul>
      <li>You can only build on a street when you own <b>every store of that colour</b> (and none of them is mortgaged). Harbours and utilities cannot have buildings.</li>
      <li>There are 5 stages: ${STAGES.map((s, k) => `${k + 1} ${s}`).join(', ')}. Stage 5 works like a hotel.</li>
      <li><b>Build evenly:</b> a store can only get its next building when no other store on the street has fewer. You can build as many as you can pay for, on your own turn only, before or after you roll.</li>
      <li>Each building is either <b>standard</b> or <b>PFAS-free</b>. You choose each time. Mixed streets are allowed.</li>
      <li>A PFAS-free building costs ${TUNE.alt} times the standard price <b>of the same street</b>, so it differs per street like Monopoly houses. The “PFAS-free breakthrough” card (10% off), the “Green subsidy” Support cards (50% off the next 1, 2 or 3 buildings) and the law “Support for alternatives” make it cheaper. Laws that tighten PFAS rules make standard buildings dearer. The “Phase-out” law only lets you build standard buildings up to step 2.</li>
      <li>Each building you build with a <b>standard</b> factory also makes <b>${TUNE.emitBuild} PFAS</b> straight away (see “When does PFAS enter the river?”).</li>
      <li>You can <b>sell</b> buildings back for half of what you paid, but also evenly (highest first).</li>
      <li>You cannot trade a property while any store on its street has buildings.</li></ul>`],
    ['When does PFAS enter the river?', false, `<p><b>PFAS enters the river in these cases only:</b></p><ol>
      <li><b>You build a standard building:</b> it makes ${TUNE.emitBuild} PFAS at once.</li>
      <li><b>A customer buys something at a store that has a standard building</b> (a visitor pays rent there): that sale makes ${TUNE.emit} PFAS. It does not matter how many buildings are on the store. A store with only PFAS-free buildings makes none. The PFAS take the colour of the store’s owner. Laws and cards can cut the amount (essential-use test −50% on the Cookware, Takeaway, Cosmetics and Ski streets, group restriction −30%, wild card +50%, clean production −50%), and the game keeps the leftover fractions for the next time. Two laws change <i>when</i> you pay: the production tax (once per PFAS) and the factory-gate filters (new PFAS goes straight into Filter waste for a storage fee).</li>
      <li><b>Exposure cards:</b> “PFAS in products”, “Precursor breaks down”, “Unknown PFAS”, and “Waste leaks” (PFAS comes back from Filter waste).</li>
      <li><b>Foam transition:</b> if the foam ban is voted down, 1 grey PFAS enters at the end of each lap, for 3 laps.</li></ol>
      <p><b>PFAS does not enter</b> when you build PFAS-free, when the owner lands on their own store, when a store has no buildings, or when no rent is paid (for example during a boycott or when the property is mortgaged).</p>
      <p>On the board, a standard building is a <b>brown factory with smoke</b>. A PFAS-free building is a <b>green factory with a leaf</b>. New PFAS start on river space 1. Grey PFAS belong to nobody, so nobody pays fines for them.</p>`],
    ['The river, fines and the community bill', false, `<ul>
      <li>The river has 20 spaces. PFAS enter at space 1 and flow towards the sea at space 20. PFAS in the sea stay there and still count.</li>
      <li><b>River limit:</b> ${lim} PFAS (spaces 1 to 20) with this number of players. If the river reaches it, everyone loses at once.</li>
      <li><b>Flow die:</b> once per lap, and only when there is PFAS in the river, the Flow die moves every PFAS 2 to 5 spaces (faces 2, 3, 3, 4, 4, 5). Heavy rain and short-chain cards add 1 space the next time it is rolled.</li>
      <li><b>Zones:</b> orchard farm (spaces 5 to 7), farm (10 to 13), town (14 to 19).</li>
      <li><b>Two different costs, one lap statement.</b> At the end of every lap a single pop-up shows both.</li>
      <li><b>Fine (the penalty for the polluter):</b> you pay <b>${eur(TUNE.fine)} for each PFAS of your colour in the river</b> (${eur(TUNE.fineG2)} under Polluter pays). Fines go into the Fund.</li>
      <li><b>Community bill (the cost society carries):</b> each PFAS in a farm or the town costs <b>every player ${eur(TUNE.bill)}</b>, whoever caused it. Under Polluter pays, each PFAS is billed to its owner instead (${eur(TUNE.billG2)} with 4 players). The tighter drinking-water standard makes town PFAS cost 75% more.</li>
      <li><b>Filter waste:</b> PFAS moved there are stored, not destroyed. They are not in the river and do not cost fines or bills, but a leak card can bring them back.</li></ul>`],
    ['End of a lap', false, `<p>A lap ends when every player has passed Pay day since the last lap ended (about once every 6 turns each). Then these things happen in this order:</p><ol>
      <li>Harbour owners earn their import income.</li>
      <li>The foam transition adds its grey PFAS (only if the foam ban failed). If the river is full, the game ends.</li>
      <li>The Flow die moves the PFAS (only if there is PFAS in the river).</li>
      <li>If the tighter drinking-water standard is in force, the water works moves 2 PFAS from the town to Filter waste.</li>
      <li>Harbour owners and PFAS-free builders (under Green procurement) are paid. Other laws can pay here too: Industrial Protection Act, Green Trade Agreement.</li>
      <li>Laws that work at the end of a lap: Break the Forever Bond (destroys PFAS in Filter waste, and the Circular Economy Act pays for it), Clean Zone Bonus and Public PFAS register (money from the bank).</li>
      <li>One lap statement: fines and the community bill. Bankruptcies are checked.</li>
      <li>Research Race: each player may pay to roll for a discount on their next PFAS-free building.</li>
      <li>Everyone votes on a law.</li>
      <li>Environmental Emergency is checked for the new lap, and Right to Know turns the next Exposure card face up.</li></ol>
      <p>A pop-up only appears when something really happens. Clean production counts down once per round of turns. The law deck alternates two regulation laws with one newer law.</p>`],
    ['Laws', false, `<ul>
      <li><b>Law space (§):</b> draw 2 laws. The player who landed picks 1 (or none). It is in force straight away, with no vote. The other law goes to the bottom of the deck.</li>
      <li><b>Lap vote:</b> at the end of each lap, everyone votes on the next law in the deck. A majority YES puts it in force. A tie fails.</li>
      <li><b>Hearing corner:</b> land there normally (not in jail), pay ${eur(hearingFee())}, and <b>choose</b> a law in force to repeal. There is no vote. The law goes back to the bottom of the deck.</li>
      <li>When a bot decides about a law, you first read it and press Continue. Then the bot decides.</li>
      <li>Laws stack: their effects add up.</li></ul>
      ${lawRows}`],
    ['Doubles and jail', false, `<ul>
      <li>Roll a <b>double</b> (both dice the same) and you move, use the space, then roll again.</li>
      <li><b>Three doubles in a row</b> send you straight to jail, which is the Hearing corner. The reason is shown on screen: so many quick production runs look like secret dumping.</li>
      <li>The “<b>Illegal dumping</b>” Exposure card also sends you to jail, without passing Pay day.</li>
      <li>In jail you can pay ${eur(TUNE.jailFee)} and then roll as normal, or roll for a double (3 tries). A double frees you and you move that many spaces, with no extra roll. After the third try without a double you pay ${eur(TUNE.jailFee)} and move.</li>
      <li>You still collect rent and can build, trade and mortgage while in jail. Landing on the Hearing normally is only a visit.</li></ul>`],
    ['Trading', false, `<ul>
      <li>Press <b>Trade</b>, choose a player, click the cards each side gives, and add cash if you want.</li>
      <li>The other player can <b>accept</b>, <b>decline</b> or make a <b>counter-offer</b> (change the cards and cash and send it back). Bots do the same, both when they receive an offer and when they make one.</li>
      <li>After 4 offers in a row without a deal, the talks end.</li></ul>`],
    ['Tips pop-ups', false, `<p>The first time something new happens (PFAS in the river, the Flow die, fines, the Fund and so on) a short <b>tip</b> explains it. Press <b>Tips</b> at the top to turn these on or off, or press “Turn tips off” in a tip.</p>`],
    ['Support cards', false, `<p>Landing on a Support space (€) draws one of these cards. They are good news. Green subsidy cards are kept until you build PFAS-free: the discount is 50% of the price of that street, so it is worth more on a dear street.</p>${supRows}`],
    ['Exposure cards', false, `<p>Landing on an Exposure space (?) draws one of these cards. “Small print” only applies while the named law is in force.</p>${expoRows}`],
    ['Corners and other spaces', false, `<ul>
      <li><b>Pay day:</b> ${esc(INFO.payday)}</li>
      <li><b>Hearing:</b> ${esc(INFO.hearing)}</li>
      <li><b>Fund:</b> ${esc(INFO.fund)}</li>
      <li><b>Lab:</b> ${esc(INFO.lab)}</li>
      <li><b>Exposure:</b> ${esc(INFO.exp)}</li>
      <li><b>Support:</b> ${esc(INFO.sup)}</li>
      <li><b>Law space:</b> ${esc(INFO.law)}</li>
      <li><b>Clean-up day:</b> ${esc(INFO.clean)}</li>
      <li><b>Water Works:</b> ${esc(INFO.water)}</li>
      <li><b>Waste Treatment:</b> ${esc(INFO.waste)}</li></ul>`],
    ['What the messages on screen mean', false, `<ul>
      <li><b>“… is the last to pass Pay day. The river moves on, then everyone votes on a law.”</b> A lap has ended and the end-of-lap steps start.</li>
      <li><b>“… pays … rent. Buildings there: …”</b> The visitor paid rent. The text says how many buildings the store has, because the rent depends on it.</li>
      <li><b>“A standard building sells the product, and that makes N PFAS.”</b> The store has a standard building, so PFAS in its owner’s colour are added to the river.</li>
      <li><b>“…the laws in force cut its PFAS, so none is added this time.”</b> The amount is still below 1 PFAS. The game keeps the leftover and adds it next time.</li>
      <li><b>“… builds N buildings. The standard ones make N PFAS …”</b> A bot built. Each standard building makes PFAS when it is built.</li>
      <li><b>Lap statement</b> The fine for your PFAS in the river (it goes into the Fund) and the community bill for PFAS on farms and in the town, in one table.</li>
      <li><b>“Imports avoid the national product bans. Harbour income …”</b> Harbour owners earn money because of the product bans in force. It is paid at the end of a lap.</li>
      <li><b>“… was short of money: … sold and … mortgaged, both at half price.”</b> A bot’s money went below €0, so buildings were sold and properties mortgaged.</li>
      <li><b>“… is mortgaged, so … collects no rent.”</b> You landed on a mortgaged property.</li>
      <li><b>“The industry-funded study cancels this law decision.”</b> The Exposure card cancelled one law vote or law space pick.</li>
      <li><b>“The foam transition adds 1 grey PFAS …”</b> The foam ban was voted down, so a grey PFAS arrives each lap for 3 laps.</li></ul>`],
    ['How a game ends', false, `<p>There is no round limit. The game ends when only one player is left (that player wins), or when the river holds ${lim} PFAS (everyone loses).</p>`]
  ];
  modal({
    kicker: 'THE RULES', title: 'Forever chemicals: who pays?', tone: 'neutral', wide: true,
    body: `<div class="rules">${S.map(s => `<details${s[1] ? ' open' : ''}><summary>${esc(s[0])}</summary><div class="rbody">${s[2]}</div></details>`).join('')}</div>`,
    buttons: [{ id: 'ok', label: 'Close', cls: 'green' }]
  });
}
