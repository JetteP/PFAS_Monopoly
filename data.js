'use strict';
/* ---------- Static data: colours, stores, laws, Exposure cards ----------
   Monopoly-style version (27 Nov 2026): buildings on streets, full colour needed, bankrupt the others. */

const COL = [
  { name: 'Orange', c: '#F5A04C', d: '#C9700F' },
  { name: 'Green',  c: '#69BE7F', d: '#1F9A52' },
  { name: 'Blue',   c: '#5DA6DE', d: '#1F6FD1' },
  { name: 'Purple', c: '#A98DDC', d: '#6F4FD6' }
];
const ICONS = ['🍳', '🧥', '🥡', '💄', '⛷️', '📱'];
const GREY = '#8D98A5';
/* Numbers that can be tuned (a test page can override them with window.__TUNE) */
const TUNE = Object.assign({
  start: 1500,      // starting money
  payday: 200,      // passing Pay day. Landing exactly on it pays double.
  fine: 20,          // fine per own PFAS in the river, each lap
  fineG2: 10,        // the same fine under "Polluter pays"
  bill: 4,          // community bill per PFAS on a farm or in the town (every player pays this per PFAS)
  billG2: 16,       // community bill per PFAS under "Polluter pays" (4 players): the owner pays it all
  limScale: 0.75,   // river limit scale: 30 PFAS with 2 players, 34 with 3, 45 with 4
  rent: 1,          // rent scale (1 = exactly like Monopoly)
  alt: 3,         // a PFAS-free building costs this many times the standard price of that street
  emit: 1,        // PFAS added each time a visitor pays at a store that has a standard building
  emitBuild: 1,   // PFAS added each time a standard building is built
  filter: 100,      // price of a Filter card
  hearing: 100,     // fee at the Hearing to repeal a law (no vote)
  prodTax: 40,      // law 'Production tax': paid once for each PFAS produced
  gateFee: 15,      // law 'Filters at the factory gate': storage fee for each PFAS produced
  procure: 0.1,     // law 'Green procurement': share of the street's building price paid each lap per PFAS-free building
  g4: 100,          // one-off cost for everyone under "Support for alternatives"
  imports: 10,      // harbour income per product ban per harbour, each time everyone has passed Pay day
  botAlt: 0.35,     // how often a bot builds PFAS-free when the river is still clean
  jailFee: 50,      // paying your way out of the Hearing (jail)
  destroyN: 2,      // law 'Break the Forever Bond': PFAS destroyed per lap
  circ: 25,         // law 'Circular Economy Act': paid to the Waste Treatment owner per PFAS destroyed
  emergAt: 6,       // law 'Environmental Emergency': PFAS in river, farms and town that triggers it
  zoneBonus: 10,    // law 'Clean Zone Bonus': per clean zone, per player
  harbourBonus: 15, // law 'Green Trade Agreement': per harbour per lap
  patent: 40,       // law 'Innovation Patent'
  cleanReward: 30,  // law 'Clean-up Reward'
  registerBonus: 30,// law 'Public PFAS register'
  researchFee: 50,  // law 'Research Race'
  repealFee: 50,    // law 'Emergency Repeal Act': Hearing fee
  filterUp: 3,      // law 'Filter Upgrade': PFAS per Filter card
  legacyN: 3,       // law 'Legacy Pollution Act': PFAS moved when it comes in force
  deckMix: 2,       // law deck: this many regulation laws, then 1 newer law, and so on
  altFloor: 0.4,    // PFAS-free buildings never cost less than this share of their price
  maxRounds: Infinity // no time limit (tests can set a number)
}, window.__TUNE || {});
const PAYDAY = TUNE.payday;

/* hc = cost of one standard building on that street (like Monopoly house prices) */
const GROUPS = [
  { n: 'Cookware',    c: '#A9714B', price: 0,  hc: 50,  icon: '🍳', fact: 'Non-stick coatings are fluoropolymers. Factories making them have polluted whole towns.' },
  { n: 'Outdoor',     c: '#5BAA72', price: 0, hc: 50,  icon: '🧥', fact: 'PFAS make jackets and boots shed water and dirt.' },
  { n: 'Takeaway',    c: '#D9604F', price: 0, hc: 100,  icon: '🥡', fact: 'PFAS stop grease soaking through food paper and boxes, and can leach into food.' },
  { n: 'Cosmetics',   c: '#E58DB0', price: 0, hc: 150, icon: '💄', fact: 'PFAS make make-up water-resistant and smooth.' },
  { n: 'Ski',         c: '#7FB6D9', price: 0, hc: 150, icon: '🎿', fact: 'PFAS ski wax makes skis glide faster. It washes into the snowmelt.' },
  { n: 'Furniture',   c: '#E3B84C', price: 0, hc: 200, icon: '🛋️', fact: 'PFAS make sofas and carpets stain-resistant.' },
  { n: 'Electronics', c: '#5A6BB8', price: 0, hc: 200, icon: '📱', fact: 'PFAS are used in batteries and in making electronics.' },
  { n: 'Home & Garage', c: '#EE9A55', price: 0, hc: 100, icon: '🎨', fact: 'PFAS are used in paints and coatings, car wax and some pesticides.' }
];
/* Prices and rents are exactly those of Monopoly (UK/US), space by space. Rent by number of buildings (0 to 5).
   With every store of the colour and no building, the rent is doubled. Buildings cost the same on a whole street. */
const STORE_PRICE = { 1: 60, 3: 60, 6: 100, 8: 100, 9: 120, 11: 140, 13: 140, 14: 160, 16: 180, 18: 180, 19: 200, 21: 220, 23: 220, 24: 240, 26: 260, 27: 260, 29: 280, 31: 300, 32: 300, 34: 320, 37: 350, 39: 400 };
const STORE_RENT = {
  1: [2, 10, 30, 90, 160, 250], 3: [4, 20, 60, 180, 320, 450],
  6: [6, 30, 90, 270, 400, 550], 8: [6, 30, 90, 270, 400, 550], 9: [8, 40, 100, 300, 450, 600],
  11: [10, 50, 150, 450, 625, 750], 13: [10, 50, 150, 450, 625, 750], 14: [12, 60, 180, 500, 700, 900],
  16: [14, 70, 200, 550, 750, 950], 18: [14, 70, 200, 550, 750, 950], 19: [16, 80, 220, 600, 800, 1000],
  21: [18, 90, 250, 700, 875, 1050], 23: [18, 90, 250, 700, 875, 1050], 24: [20, 100, 300, 750, 925, 1100],
  26: [22, 110, 330, 800, 975, 1150], 27: [22, 110, 330, 800, 975, 1150], 29: [24, 120, 360, 850, 1025, 1200],
  31: [26, 130, 390, 900, 1100, 1275], 32: [26, 130, 390, 900, 1100, 1275], 34: [28, 150, 450, 1000, 1200, 1400],
  37: [35, 175, 500, 1100, 1300, 1500], 39: [50, 200, 600, 1400, 1700, 2000]
};
const MORT_RATE = 0.5, UNMORT_FEE = 0.1;       // mortgage value = half the price; to lift it pay that plus 10%
const HARBOUR_RENT = [0, 25, 50, 100, 200];
/* The five building stages. Stages 1 to 4 are like houses, stage 5 is like a hotel. */
const STAGES = ['Workshop', 'Production line', 'Factory hall', 'Industrial plant', 'Fully automated factory'];

/* The ring: 40 spaces in Monopoly order, clockwise from the top-left corner (11 by 11 grid).
   Colour groups 2-3-3-3-3-3-3-2 (cheapest to dearest), harbours at the station spots (5, 15, 25, 35),
   utilities at 12 and 28, Exposure, Support, law and Clean-up day spaces where Monopoly has Community Chest, Chance and the taxes. */
const SP = [
  { t: 'corner', k: 'payday',  n: 'Pay day', ic: '💶', sub: 'Pass: €' + PAYDAY, sub2: 'Land: €' + PAYDAY * 2 },   // 0
  { t: 'store', g: 0, l: ['Non-stick', 'Pans'],      ic: '🍳' },                        // 1
  { t: 'exp' },                                                                         // 2
  { t: 'store', g: 0, l: ['Baking', 'Trays'],        ic: '🍪' },                        // 3
  { t: 'sup' },                                                                         // 4
  { t: 'harbour', l: ['South', 'Harbour'],                ic: '⚓', price: 200 },             // 5
  { t: 'store', g: 1, l: ['Rain', 'Jackets'],        ic: '🧥' },                        // 6
  { t: 'law' },                                                                         // 7
  { t: 'store', g: 1, l: ['Hiking', 'Boots'],        ic: '🥾' },                        // 8
  { t: 'store', g: 1, l: ['Camping', 'Tents'],       ic: '⛺' },                        // 9
  { t: 'corner', k: 'hearing', n: 'Hearing', ic: '⚖️', sub: 'Repeal a law' },           // 10
  { t: 'store', g: 2, l: ['Pizza', 'Takeaway'],      ic: '🍕' },                        // 11
  { t: 'util', k: 'water', l: ['Water', 'Works'],    ic: '🚰', price: 150 },            // 12
  { t: 'store', g: 2, l: ['Burger', 'Bar'],          ic: '🍔' },                        // 13
  { t: 'store', g: 2, l: ['Popcorn', 'Stand'],       ic: '🍿' },                        // 14
  { t: 'harbour', l: ['West', 'Harbour'],                ic: '⚓', price: 200 },             // 15
  { t: 'store', g: 7, l: ['Paint', 'Shop'],          ic: '🎨' },                        // 16
  { t: 'exp' },                                                                         // 17
  { t: 'store', g: 7, l: ['Garden', 'Centre'],       ic: '🌱' },                        // 18
  { t: 'store', g: 7, l: ['Car', 'Care'],            ic: '🚗' },                        // 19
  { t: 'corner', k: 'fund', n: 'Fund', ic: '🏦', sub: 'Take half the pot' },            // 20
  { t: 'store', g: 3, l: ['Make-up', 'Store'],       ic: '💄' },                        // 21
  { t: 'clean' },                                                                       // 22
  { t: 'store', g: 3, l: ['Skincare', 'Shop'],       ic: '🧴' },                        // 23
  { t: 'store', g: 3, l: ['Nail', 'Bar'],            ic: '💅' },                        // 24
  { t: 'harbour', l: ['North', 'Harbour'],                ic: '⚓', price: 200 },             // 25
  { t: 'store', g: 4, l: ['Ski Wax', 'Shop'],        ic: '🎿' },                        // 26
  { t: 'store', g: 4, l: ['Snow', 'Sports'],         ic: '🏂' },                        // 27
  { t: 'util', k: 'waste', l: ['Waste', 'Treatment'], ic: '♻️', price: 150 },           // 28
  { t: 'store', g: 4, l: ['Ski', 'Rental'],          ic: '⛷️' },                        // 29
  { t: 'corner', k: 'lab', n: 'Lab', ic: '🧪', sub: 'Buy a Filter card' },              // 30
  { t: 'store', g: 5, l: ['Sofa', 'Store'],          ic: '🛋️' },                        // 31
  { t: 'store', g: 5, l: ['Carpet', 'Shop'],         ic: '🧶' },                        // 32
  { t: 'exp' },                                                                         // 33
  { t: 'store', g: 5, l: ['Curtain', 'Shop'],        ic: '🪟' },                        // 34
  { t: 'harbour', l: ['East', 'Harbour'],                ic: '⚓', price: 200 },             // 35
  { t: 'law' },                                                                         // 36
  { t: 'store', g: 6, l: ['Phone', 'Shop'],          ic: '📱' },                        // 37
  { t: 'sup' },                                                                         // 38
  { t: 'store', g: 6, l: ['Gadget', 'Store'],        ic: '🎧' }                         // 39
];
SP.forEach((s, i) => { s.i = i; if (s.l) s.name = s.l.join(' ').trim(); });
SP[5].name = 'South Harbour'; SP[15].name = 'West Harbour'; SP[25].name = 'North Harbour'; SP[35].name = 'East Harbour';
SP.forEach(s => { if (s.t === 'store') { s.price = STORE_PRICE[s.i]; s.rents = STORE_RENT[s.i]; } });
const WW_IDX = 12, WT_IDX = 28;
/* all store spaces of one street */
const STREET = GROUPS.map((g, gi) => SP.filter(s => s.t === 'store' && s.g === gi).map(s => s.i));
STREET.forEach((st, gi) => { GROUPS[gi].price = Math.min(...st.map(i => STORE_PRICE[i])); });   // cheapest store of the street

/* Learning goals and source tags */
const GOALS = {
  P: ['Persistence', '#8E6BE8'], M: ['Spread', '#2E9BE6'], C: ['Cost gap', '#E88A1A'],
  R: ['Regulation', '#3B6FD4'], A: ['Alternatives', '#22A66B']
};
const TAGS = {
  E:  'Backed by a project source',
  En: 'Backed by a project source. The numbers are our own estimate',
  S:  'Scenario: our best estimate of what could happen'
};

/* ---------- The 13 regulation laws, then the 19 newer laws (see the end of this block) ----------
   what = what the law is. fx = what changes in the game (building prices are worked out by the game and added to the card).
   yes / no = reasons, each with a label (Health, Buyers, Money, ...). */
const NONESS = [0, 2, 3, 4];     // Cookware, Takeaway, Cosmetics, Ski
const LAWS = {
  G1: { t: 'Firefighting foam: ban now', goals: 'RM', tag: 'En', src: 'de Kort s22 · Itumoh et al. s5',
    what: 'Fire services may no longer use foam that contains PFAS. They must switch to PFAS-free foam.',
    fx: [],
    fail: 'If it is voted down: a transition starts. 1 grey PFAS (nobody’s colour) enters the river each lap for 3 laps.',
    yes: [['Health', 'Foam PFAS soaks into soil and drinking-water sources, and from there ends up in people’s blood.'],
          ['Money', 'Cleaning up polluted fire-training sites is very costly, and often not possible at all.'],
          ['Policy', 'The EU already restricts some foam PFAS, so this follows existing policy.']],
    no: [['Safety', 'Fire services need time to test new foam. A weaker foam could fail on a real fire.'],
         ['Money', 'Every fire brigade must replace its stock and retrain, and taxpayers cover it.'],
         ['Industry', 'Makers of PFAS foam lose a market, and standard buildings get dearer.']] },
  G2: { t: 'Polluter pays', goals: 'CR', tag: 'E', src: 'Greenpeace (2026) · de Kort s31',
    what: 'The community bill is no longer split equally. Each PFAS on a farm or in the town is billed to the player whose colour it is.',
    fx: [`The fine each lap drops from €${TUNE.fine} to €${TUNE.fineG2} per PFAS of your colour.`, `Each PFAS on a farm or in the town is billed to its owner (€${TUNE.billG2} with 4 players), instead of €${TUNE.bill} to every player.`],
    yes: [['Health', 'People living near polluted sites carry the health risk, so the cost should fall on who caused it.'],
          ['Money', 'You pay for your own PFAS, not a quarter of everyone’s.'],
          ['Incentive', 'Every owner gets a reason to switch to PFAS-free buildings.']],
    no: [['Money', 'PFAS never break down, so you keep paying for years, even after you switch to PFAS-free.'],
         ['Industry', 'Higher costs can push small firms to close and take jobs with them.'],
         ['Legal', 'It is hard to prove which factory caused which PFAS, so court cases delay the clean-up.']] },
  G3: { t: 'Group restriction (REACH)', goals: 'RA', tag: 'En', src: 'de Kort s35–s53 · Itumoh et al. s5',
    what: 'All PFAS are restricted as one group (more than 10,000 substances), instead of one substance at a time.',
    fx: ['Standard buildings make 30% less PFAS.'],
    yes: [['Health', 'Banning one PFAS at a time lets industry swap it for a similar one that is just as harmful.'],
          ['Money', 'One rule for the whole EU is cheaper to enforce than thousands of separate ones.'],
          ['Environment', 'PFAS never break down, so stopping use early is the only way to keep them out of the river.']],
    no: [['Buyers', 'Some products with no alternative, such as certain medical devices, get dearer or disappear.'],
         ['Money', 'The process takes years and costs producers a lot to adapt.'],
         ['Industry', 'Uses with no alternative yet could stall while the rules are written.']] },
  G4: { t: 'Support for alternatives', goals: 'A', tag: 'En', src: 'Itumoh et al. s5 · de Kort s54 · EU Commission',
    what: 'The state pays part of the cost of switching to PFAS-free production. It is paid for by a one-off charge on every player.',
    fx: [`Every player pays €${TUNE.g4} once.`],
    yes: [['Health', 'Cheaper safe alternatives mean fewer PFAS in food, water and everyday products.'],
          ['Buyers', 'Safer products reach the shops sooner and stay affordable.'],
          ['Industry', 'Small firms can afford to switch.']],
    no: [['Money', 'Everyone pays now, even firms that never used PFAS.'],
         ['Safety', 'Some alternatives are still unproven and may wear out sooner or work worse.'],
         ['Fairness', 'It rewards firms that waited, instead of those that switched early.']] },
  G5: { t: 'Wild card: PFAS allowed again', goals: 'RP', tag: 'S', src: 'de Kort s56, s30',
    what: 'An earlier limit on PFAS is dropped, so factories may use them more freely.',
    fx: ['Standard buildings make 50% more PFAS.'],
    yes: [['Money', 'Production gets much cheaper, and products stay cheap for buyers.'],
          ['Industry', 'Industry gets room to grow and keeps its jobs.'],
          ['Buyers', 'Waterproof, non-stick and stain-proof products stay easy to find.']],
    no: [['Health', 'More PFAS in water and food. PFAS are linked to higher cholesterol, a weaker immune response and some cancers.'],
         ['Environment', 'PFAS never break down, so the river fills faster.'],
         ['Money', 'Cleaning up later costs far more than preventing it now.']] },
  G6: { t: 'Tighter drinking-water standard', goals: 'CM', tag: 'E', src: 'Greenpeace (2026) · Rozendaal (EW) · Itumoh et al. s4.1',
    what: 'The legal limit for PFAS in tap water is made much stricter. Water companies must filter more.',
    fx: ['The community bill for PFAS in the town zone is 75% higher.', 'Each lap the water works moves 2 PFAS from the town to Filter waste.'],
    yes: [['Health', 'About a third of Dutch residents have tap water above the RIVM guideline of 4.4 ng/L.'],
          ['Buyers', 'Everyone drinks tap water every day, so even small amounts add up in the body.'],
          ['Money', 'Filtering at the water works protects everyone at once.']],
    no: [['Money', 'Filters cost money, and the bill reaches every household.'],
         ['Environment', 'Filtering only moves PFAS into waste. It does not destroy them.'],
         ['Health', 'Short-chain PFAS slip through many filters, so the water is still not fully clean.']] },
  E1: { t: 'Essential-use test', goals: 'RA', tag: 'En', src: 'EU Commission (essential-use communication) · Itumoh et al. s5', grps: NONESS,
    what: 'A use of PFAS is only allowed if society needs it AND there is no acceptable alternative. Non-essential uses are restricted: non-stick cookware, takeaway packaging, cosmetics and ski wax. Essential uses, such as protective clothing, electronics and batteries, stay allowed.',
    fx: ['Standard buildings on the Cookware, Takeaway, Cosmetics and Ski streets make 50% less PFAS.', 'Rent on those four streets is halved for one round.'],
    yes: [['Health', 'Most of these products are not needed for health or safety, and PFAS-free versions exist.'],
          ['Environment', 'Cookware, packaging, make-up and wax are used by millions of people and end up in water and landfill.'],
          ['Policy', 'It is the test the EU Commission proposes for deciding which uses may continue.']],
    no: [['Buyers', 'Some people need the coated products, and the alternatives can be dearer or wear out sooner.'],
         ['Industry', 'Shops on those four streets lose sales while customers switch.'],
         ['Legal', 'Deciding what is “essential” is hard, and every industry argues that its use is.']] },
  L1: { t: 'Production tax', goals: 'CR', tag: 'S', src: 'Scenario (an economic instrument)',
    what: 'PFAS makers pay a tax once, on the day a PFAS is produced. The yearly fine for PFAS in the river stops.',
    fx: [`Fines at the end of a lap stop. Instead you pay €${TUNE.prodTax} for every PFAS your buildings produce, one time. The tax goes into the Fund.`, 'The community bill stays.'],
    yes: [['Money', 'A tax at the source is simple to collect, and every new PFAS carries a price from the start.'],
          ['Incentive', 'Firms see the cost before they build, so more of them choose PFAS-free.'],
          ['Policy', 'Pollution taxes already exist for some other pollutants.']],
    no: [['Environment', 'PFAS never break down, but you pay only once. The PFAS already in the river stop costing the polluter anything.'],
         ['Money', 'Water users and taxpayers still pay for the clean-up through the community bill.'],
         ['Fairness', 'A fixed tax per PFAS is the same for a careful firm and a careless one.']] },
  L2: { t: 'Long-chain ban', goals: 'MA', tag: 'En', src: 'Praetorius s35 · Itumoh et al. s5',
    what: 'Long-chain PFAS are banned, so industry switches to short-chain PFAS. Short-chain PFAS are less likely to build up in the body, but they are more mobile and slip through many filters.',
    fx: ['The fine for each PFAS of your colour is halved.', 'The Flow die moves every PFAS 1 extra space each lap.'],
    yes: [['Health', 'Long-chain PFAS build up in the body, so banning them lowers the most persistent exposure.'],
          ['Policy', 'It follows existing bans on well-known long-chain PFAS such as PFOS and PFOA.'],
          ['Industry', 'Producers have a ready replacement, so factories can keep running.']],
    no: [['Environment', 'Short-chain PFAS travel further and faster in water, so they reach farms and the town sooner.'],
         ['Health', 'The replacements are still PFAS. They do not break down either.'],
         ['Money', 'This is a “regrettable substitution”: when the next PFAS is banned, firms switch again and clean-up costs keep rising.']] },
  L3: { t: 'Phase-out of standard buildings', goals: 'RA', tag: 'En', src: 'de Kort (REACH restriction) · Itumoh et al. s5',
    what: 'A transition period starts. Existing factories may keep running, but a store may only get standard buildings up to step 2. Steps 3, 4 and 5 must be PFAS-free.',
    fx: ['From now on, standard buildings can only be built as step 1 or 2 on a store.', 'Steps 3 to 5 can only be PFAS-free.'],
    yes: [['Health', 'A clear end date stops new PFAS-making capacity from being built.'],
          ['Industry', 'Firms can plan their investments when the rules are clear.'],
          ['Environment', 'Every PFAS-free building is a PFAS that never reaches the river.']],
    no: [['Money', 'PFAS-free buildings cost much more, so small firms may not afford to grow.'],
         ['Safety', 'Some uses have no alternative yet, so growth stops where it is needed.'],
         ['Environment', 'Factories that already exist keep making PFAS, so the river keeps filling.']] },
  L4: { t: 'Filters at the factory gate', goals: 'PC', tag: 'En', src: 'Itumoh et al. s4.1 and s4.2',
    what: 'Factories must capture PFAS in their waste before it leaves the site. The captured PFAS are stored, not destroyed. Storage costs money and can leak.',
    fx: [`New PFAS from your buildings go straight into Filter waste, not into the river. You pay a €${TUNE.gateFee} storage fee for each one (to the Waste Treatment owner, or into the Fund if nobody owns it).`, 'A “Waste leaks” card brings back 2 PFAS instead of 1.'],
    yes: [['Environment', 'Captured PFAS stay out of rivers, farms and drinking water, at least for now.'],
          ['Health', 'Fewer PFAS reach the water people drink.'],
          ['Industry', 'Filters at the factory are a technology that exists today.']],
    no: [['Persistence', 'Filtering does not destroy PFAS. It moves the problem into waste that must be stored for ever.'],
         ['Money', 'Every PFAS made costs a storage fee, so production gets dearer.'],
         ['Safety', 'Stored waste can leak later, so the bill passes to the next generation.']] },
  L5: { t: 'Compensation fund', goals: 'CR', tag: 'S', src: 'Greenpeace (2026) · Blake',
    what: 'The community bill no longer disappears. It is paid into the Fund, which compensates the people who live and farm near the polluted water.',
    fx: ['Everything that players pay as community bill goes into the Fund. Whoever lands on the Fund corner takes half of the pot.'],
    yes: [['Fairness', 'Residents and farmers who carry the damage get something back.'],
          ['Money', 'It pays for tests, filters and clean-up around polluted sites.'],
          ['Policy', 'It makes the size of the damage visible in one place.']],
    no: [['Incentive', 'The polluter does not pay any more than before, so nothing pushes firms to make less PFAS.'],
         ['Fairness', 'In the game, whoever lands on the Fund corner by chance takes half, not the people who were harmed.'],
         ['Money', 'Paying for damage afterwards costs more than preventing it.']] },
  L6: { t: 'Green public procurement', goals: 'A', tag: 'S', src: 'Itumoh et al. s5 · EU Commission',
    what: 'Governments buy only PFAS-free products. That creates steady demand for PFAS-free factories.',
    fx: [`At the end of each lap, every PFAS-free building earns its owner ${Math.round(TUNE.procure * 100)}% of its street’s building price: €${Math.round(GROUPS[0].hc * TUNE.procure / 5) * 5} on the cheapest streets up to €${Math.round(GROUPS[6].hc * TUNE.procure / 5) * 5} on the dearest.`],
    yes: [['Industry', 'A sure buyer makes it safe to invest in PFAS-free production.'],
          ['Environment', 'Public money steers the market towards products without PFAS.'],
          ['Buyers', 'Schools, hospitals and offices get products without PFAS.']],
    no: [['Money', 'Taxpayers pay more for the same products.'],
         ['Safety', 'Some PFAS-free products are unproven for demanding uses.'],
         ['Fairness', 'It rewards firms that can afford PFAS-free buildings, and small firms may not.']] }
};
/* ---------- 19 new laws (team proposal, v8). Positive or neutral, one effect each. ---------- */
const SRC_NEW = 'Team proposal (source to be added)';
Object.assign(LAWS, {
  N1: { t: 'Break the Forever Bond', goals: 'P', tag: 'En', src: 'Trang et al. (2022), Science',
    what: 'The government invests in technology that destroys PFAS instead of only filtering them out.',
    fx: [`At the end of each lap, ${TUNE.destroyN} PFAS in Filter waste are destroyed for good (if there are any). Destroyed PFAS leave the game.`],
    yes: [['Persistence', 'Destroying PFAS is the only way to end the problem. Filtering only moves it.'], ['Health', 'Destroyed PFAS can never leak back into the water.'], ['Environment', 'Waste stores do not have to keep growing.']],
    no: [['Money', 'Destruction technology is costly and uses a lot of energy.'], ['Safety', 'If the process is not controlled well, it can create other harmful substances.'], ['Time', 'The methods are still being scaled up and cannot handle all the waste yet.']] },
  N2: { t: 'Waste Storage Act', goals: 'P', tag: 'En', src: 'de Kort s49–s50 (end-of-life handling, management plan)',
    what: 'Stricter storage requirements stop captured PFAS from returning to the environment.',
    fx: ['While the law is in force, the Exposure card “Waste leaks” does nothing, even with Filters at the factory gate.'],
    yes: [['Environment', 'Captured PFAS stay captured.'], ['Health', 'Fewer PFAS return to rivers and drinking-water sources.'], ['Money', 'It prevents new clean-ups that would cost more later.']],
    no: [['Money', 'Safe storage sites cost money to build and to inspect.'], ['Persistence', 'PFAS stay in storage for ever, so the problem passes to the next generation.'], ['Fairness', 'People who live near storage sites carry the risk.']] },
  N3: { t: 'Independent Science Act', goals: 'R', tag: 'En', src: 'Blake (2025), They Poisoned the World',
    what: 'PFAS safety assessments must be done independently of the manufacturers.',
    fx: ['While the law is in force, the Exposure card “Industry-funded study” no longer cancels a law decision.'],
    yes: [['Health', 'Assessments are not shaped by the firms they judge.'], ['Policy', 'Laws are decided on evidence, not on doubt created by industry.'], ['Trust', 'People trust results more when nobody with a stake paid for them.']],
    no: [['Money', 'Independent testing costs the public more.'], ['Time', 'Waiting for independent studies delays decisions.'], ['Industry', 'Firms say their own experts know the products best.']] },
  N4: { t: 'Rhine Treaty', goals: 'MR', tag: 'S', src: 'Scenario (an international agreement) · de Kort s31 (PFAS cross borders) · ICPR (2020)',
    what: 'Countries along the Rhine agree to reduce PFAS emissions.',
    fx: ['Whenever the Exposure card “Rhine from upstream” is drawn, roll a die. A grey PFAS enters the river only on a 1 or 2.'],
    yes: [['Environment', 'A large part of the pollution comes from abroad, so only joint rules can reduce it.'], ['Fairness', 'Countries upstream share responsibility for what arrives downstream.'], ['Health', 'Less PFAS in the river means less in drinking water.']],
    no: [['Legal', 'Treaties take years and depend on every country keeping to them.'], ['Money', 'Every country pays to reduce its own emissions.'], ['Industry', 'Firms may move production to countries outside the treaty.']] },
  N5: { t: 'Circular Economy Act', goals: 'PA', tag: 'S', src: 'Scenario (a reward) · EU Circular Economy Action Plan (2020)', req: 'N1',
    what: 'The government rewards companies that contribute to sustainable waste management.',
    fx: [`The owner of Waste Treatment receives ${'€' + TUNE.circ} from the bank for every PFAS destroyed.`],
    note: 'This law only comes up after “Break the Forever Bond” is in force, because nothing is destroyed before that.',
    yes: [['Industry', 'A reward makes destroying PFAS a business.'], ['Environment', 'Waste no longer has to be stored for ever.'], ['Money', 'A paid market for destruction attracts private investment.']],
    no: [['Fairness', 'Only the owner of Waste Treatment earns.'], ['Incentive', 'Paying per PFAS rewards collecting more waste, not producing less.'], ['Money', 'Taxpayers pay the reward.']] },
  N6: { t: 'Environmental Emergency', goals: 'PR', tag: 'S', src: 'Scenario (precautionary principle) · de Kort s39',
    what: 'Industrial production is temporarily restricted when pollution reaches critical levels.',
    fx: [`If the river, farms and town together hold ${TUNE.emergAt} or more PFAS at the start of a lap, standard buildings produce 50% less PFAS during that lap.`],
    yes: [['Health', 'It stops pollution from growing when levels are critical.'], ['Environment', 'The limit applies exactly when it is needed.'], ['Policy', 'It follows the precautionary principle: act before the damage is proven.']],
    no: [['Industry', 'Plants must slow down at short notice, which costs jobs and income.'], ['Fairness', 'Careful firms are restricted together with careless ones.'], ['Legal', 'Deciding where the limit lies is difficult and argued over.']] },
  N7: { t: 'Industrial Protection Act', goals: 'RC', tag: 'S', src: SRC_NEW,
    what: 'The government prioritises economic growth and protects domestic industry against international competition.',
    fx: [`At the end of each lap, every standard building earns its owner ${Math.round(TUNE.procure * 100)}% of its street’s building price (€${Math.round(GROUPS[0].hc * TUNE.procure / 5) * 5} to €${Math.round(GROUPS[6].hc * TUNE.procure / 5) * 5}), the same scale as Green public procurement.`],
    yes: [['Industry', 'Jobs and income stay in the country.'], ['Money', 'Firms that earn more can invest and pay taxes.'], ['Buyers', 'Products made nearby stay available and affordable.']],
    no: [['Environment', 'It rewards exactly the buildings that make PFAS.'], ['Health', 'More PFAS made means more PFAS in food and water.'], ['Money', 'Cleaning up later costs far more than the payments now.']] },
  N8: { t: 'Emergency Repeal Act', goals: 'R', tag: 'S', src: SRC_NEW,
    what: 'The government makes it easier to reverse regulations after economic pressure from industry.',
    fx: [`Repealing a law at the Hearing costs €${TUNE.repealFee} instead of €${TUNE.hearing}.`],
    yes: [['Industry', 'Rules that do not work can be removed quickly.'], ['Policy', 'A law that causes harm should be easy to undo.'], ['Money', 'Firms and the state save the cost of long procedures.']],
    no: [['Environment', 'Protection can be removed as easily as it was introduced.'], ['Health', 'Laws that protect people could be repealed under pressure from industry.'], ['Legal', 'Frequent changes make the rules unreliable for everyone, including firms.']] },
  N9: { t: 'Clean Zone Bonus', goals: 'CP', tag: 'S', src: SRC_NEW,
    what: 'The government rewards regions that recover from pollution.',
    fx: [`At the end of each lap, for each zone (Orchard farm, Farm, Town) that has held PFAS earlier in the game and holds none now, every player receives €${TUNE.zoneBonus} from the bank.`],
    yes: [['Health', 'Recovered land and drinking water are worth money to everyone.'], ['Incentive', 'Everyone gains when the zones are clean, so players are rewarded for cleaning together.'], ['Money', 'The state pays for results, not for promises.']],
    no: [['Fairness', 'Players who polluted get the same bonus as those who did not.'], ['Persistence', 'A zone that looks clean may only have passed its PFAS on downstream to the sea.'], ['Money', 'The reward pays for the result, not for the clean-up work.']] },
  N10: { t: 'Research Race', goals: 'A', tag: 'S', src: 'Scenario · de Kort s40 (research still needed) · Cousins et al. (2019)',
    what: 'Companies can invest in developing safer alternatives to PFAS.',
    fx: [`Once per lap, each player may pay €${TUNE.researchFee} and roll a die. On 1 or 2 the research fails. On 3 or 4 your next PFAS-free building costs 20% less. On 5 or 6 it costs 50% less.`, `All discounts together never take a PFAS-free building below ${Math.round(TUNE.altFloor * 100)}% of its price.`],
    yes: [['Industry', 'Research is how PFAS-free alternatives become cheaper and better.'], ['Buyers', 'Tested alternatives reach the shops sooner.'], ['Money', 'Every euro spent on research now lowers the price of switching later.']],
    no: [['Money', 'Research can fail, and the money spent is gone.'], ['Fairness', 'Large firms can try again and again. Small firms cannot.'], ['Time', 'Results take years, and PFAS are made in the meantime.']] },
  N11: { t: 'Filter Upgrade', goals: 'P', tag: 'En', src: 'Appleman et al. (2014), Water Research',
    what: 'Investment in better water-treatment technology makes PFAS removal more efficient.',
    fx: [`Each Filter card removes ${TUNE.filterUp} PFAS instead of 2. If the card “Filter fails” applies, only 1 PFAS is removed.`],
    yes: [['Health', 'More PFAS leave drinking-water sources with every filter.'], ['Environment', 'Rivers and farmland are cleaned up faster.'], ['Industry', 'The technology already exists and can be installed now.']],
    no: [['Persistence', 'Filtering moves PFAS into waste. It does not destroy them.'], ['Money', 'Better filters cost more to build and to run.'], ['Safety', 'Filter waste piles up faster and must be stored.']] },
  N12: { t: 'Green Transition Grant', goals: 'A', tag: 'S', src: 'Scenario (a subsidy) · de Kort s40, s54',
    what: 'Financial support helps businesses replace polluting infrastructure.',
    fx: ['Once per player while the law is in force, you may replace one standard building with a PFAS-free building of the same step. You pay 50% of the PFAS-free price for that step. PFAS already released stay in the environment.', 'You do this in the build window (Build, sell and mortgage).'],
    yes: [['Industry', 'A plant can be rebuilt instead of closed, so jobs stay.'], ['Environment', 'Every replaced plant stops adding PFAS.'], ['Money', 'The state pays half, so firms can afford the switch sooner.']],
    no: [['Money', 'Public money pays for a change firms could have made themselves.'], ['Persistence', 'PFAS already in the river and farms stay there.'], ['Fairness', 'Only firms with enough cash for the other half can use it.']] },
  N13: { t: 'Innovation Patent', goals: 'A', tag: 'S', src: 'Scenario (a reward) · de Kort s40 (alternatives exist)',
    what: 'Companies that develop PFAS-free alternatives receive a financial reward.',
    fx: [`Whenever you build a PFAS-free building, you receive €${TUNE.patent} from the bank.`],
    yes: [['Industry', 'A reward makes it worth being the first to switch.'], ['Alternatives', 'More PFAS-free capacity is built, sooner.'], ['Money', 'A reward now costs less than cleaning up later.']],
    no: [['Money', 'Taxpayers pay firms for a change that is in their own interest.'], ['Safety', 'Rewarding speed may favour alternatives that are not fully tested.'], ['Fairness', 'Firms that polluted for years are rewarded for stopping.']] },
  N14: { t: 'Clean-up Reward', goals: 'PC', tag: 'S', src: 'Scenario (a reward) · de Kort s31 (clean-up is costly) · Itumoh et al. s4.1',
    what: 'The government pays companies that actively remove pollution.',
    fx: [`Whenever you use a Filter card, you receive €${TUNE.cleanReward} from the bank.`],
    yes: [['Environment', 'Paying for clean-up makes removing PFAS worthwhile.'], ['Money', 'Filter cards are expensive, and the reward shares the cost.'], ['Incentive', 'Players who clean up are rewarded, not only those who avoid building.']],
    no: [['Incentive', 'Paying for clean-up can make polluting look cheap.'], ['Persistence', 'Filtering does not destroy PFAS.'], ['Money', 'Taxpayers pay while the polluter does not.']] },
  N15: { t: 'Green Trade Agreement', goals: 'AR', tag: 'S', src: SRC_NEW,
    what: 'International agreements encourage trade in PFAS-free products and technology.',
    fx: [`At the end of each lap, every harbour owner receives €${TUNE.harbourBonus} from the bank for each harbour they own.`],
    yes: [['Industry', 'More trade in PFAS-free goods creates work in the ports.'], ['Policy', 'Common standards make it harder to move polluting production abroad.'], ['Buyers', 'PFAS-free products become easier to buy.']],
    no: [['Fairness', 'Only the owners of harbours gain.'], ['Money', 'Trade rules can make some products dearer for buyers.'], ['Legal', 'Agreements take years to negotiate and are hard to enforce.']] },
  N16: { t: 'Legacy Pollution Act', goals: 'PC', tag: 'En', src: 'de Kort s29, s31 (persistence, clean-up)',
    what: 'Historical contamination remains a problem even after factories switch to PFAS-free production.',
    fx: [`When the law comes into force, ${TUNE.legacyN} PFAS move from the river, farms and town into Filter waste. Grey PFAS go first.`],
    yes: [['Health', 'Old PFAS keep harming people after production has stopped.'], ['Fairness', 'Nobody can be billed for pollution from decades ago, so the public pays.'], ['Environment', 'Fewer PFAS stay in the water now.']],
    no: [['Money', 'Taxpayers pay for pollution that firms caused.'], ['Persistence', 'The PFAS are moved to waste, not destroyed.'], ['Incentive', 'If someone else will clean up, polluting looks free.']] },
  N17: { t: 'Right to Know', goals: 'R', tag: 'En', src: 'Blake (2025) · de Kort s54 (users may not know they use PFAS)',
    what: 'Companies and authorities must publish information about PFAS.',
    fx: ['While the law is in force, the top Exposure card is turned face up at the start of each lap, so everyone can see what is coming.'],
    yes: [['Health', 'People can prepare before the harm happens.'], ['Fairness', 'Everyone has the same information.'], ['Money', 'Firms can plan instead of being surprised.']],
    no: [['Industry', 'Publishing data costs time and can reveal trade secrets.'], ['Money', 'Reporting and checking data costs firms and authorities money.'], ['Legal', 'Information alone does not reduce pollution. Someone must still act on it.']] },
  N18: { t: 'Impact assessment', goals: 'R', tag: 'S', src: SRC_NEW,
    what: 'Before a rule comes into force, its effects must be researched and published.',
    fx: ['While the law is in force, every law vote shows how each player’s yearly fine and community bill would change if the law passes. It uses the PFAS on the board at that moment.'],
    yes: [['Policy', 'Decisions are based on facts, not on guesses.'], ['Fairness', 'Everyone sees who gains and who pays before voting.'], ['Money', 'Costly mistakes are found before they happen.']],
    no: [['Time', 'Research slows down decisions while PFAS keep spreading.'], ['Money', 'Assessments cost money, and the numbers can be wrong.'], ['Fairness', 'Whoever pays for the research can shape the numbers.']] },
  N19: { t: 'Public PFAS register', goals: 'RC', tag: 'S', src: SRC_NEW,
    what: 'A public register shows which firms still release PFAS.',
    fx: [`At the end of each lap, every player who owns at least one building and has no PFAS of their colour in the river, farms or town receives €${TUNE.registerBonus} from the bank.`],
    yes: [['Incentive', 'Buyers choose clean firms when they can see who pollutes.'], ['Health', 'Firms that keep PFAS out of the water are rewarded.'], ['Fairness', 'The same rule applies to every player.']],
    no: [['Persistence', 'A firm looks clean once its PFAS have reached the sea, but they are still there.'], ['Money', 'Registers cost firms time and money.'], ['Industry', 'Small firms struggle to keep the records.']] }
});

Object.keys(LAWS).forEach(id => { LAWS[id].id = id; });
/* Streets that sell non-essential PFAS products (Cookware, Takeaway, Cosmetics, Ski) */
/* Laws that ban products. Imports can avoid them, so harbours earn money from them. */
const IMPORT_LAWS = ['G1', 'E1', 'L3'];

/* ---------- The Exposure cards ---------- */
const EXPO = [
  { id: 'fish', t: 'Fish advisory', goals: 'CM', tag: 'En', src: 'Itumoh et al. s1.4 · Blake',
    text: 'Fish from the river are unsafe to eat. Every player pays €50 for lost catch and testing.',
    small: 'If Polluter pays is active: pay €15 per PFAS of your colour instead.', law: 'G2' },
  { id: 'rain', t: 'Heavy rain', goals: 'M', tag: 'E', src: 'de Kort s30',
    text: 'Heavy rain speeds up the river. The next time the Flow die is rolled, every PFAS moves 1 extra space.' },
  { id: 'tap', t: 'Tap-water test', goals: 'C', tag: 'En', src: 'Greenpeace (2026) · Rozendaal (EW)',
    text: 'A test finds PFAS above the guideline. Every player pays €60 towards new filters.',
    small: 'If Tighter standard is active: nobody pays.', law: 'G6' },
  { id: 'filterfail', t: 'Filter fails', goals: 'PM', tag: 'E', src: 'Itumoh et al. s4.1.1 · Praetorius s35',
    text: 'Your filter does not catch short-chain PFAS. Your next Filter card removes 1 PFAS, not 2.' },
  { id: 'leak', t: 'Waste leaks', goals: 'P', tag: 'E', src: 'Itumoh et al. s4.2',
    text: 'Stored filter waste leaks. Move 1 PFAS from Filter waste back to river space 1.' },
  { id: 'unknown', t: 'Unknown PFAS', goals: 'RP', tag: 'E', src: 'Blake epilogue · de Kort s37',
    text: 'Researchers find a new, unregulated PFAS. Place 1 grey PFAS in the river. Nobody owns it.',
    small: 'If Group restriction is active: it is covered, place nothing.', law: 'G3' },
  { id: 'sue', t: 'Class action', goals: 'CR', tag: 'En', src: 'Blake epilogue',
    text: 'Residents sue. The player with the most PFAS in the river pays €50 to every other player.',
    small: 'If Polluter pays is active: pay €100 to each.', law: 'G2' },
  { id: 'leaked', t: 'Leaked documents', goals: 'CR', tag: 'En', src: 'Blake preface · de Kort s49',
    text: 'Internal papers show the company knew about the risks. The player with the most standard buildings pays €150.',
    small: 'If Group restriction is active: €75, reporting duties already exist.', law: 'G3' },
  { id: 'inspect', t: 'Health inspection', goals: 'CA', tag: 'S', src: 'Scenario (like Monopoly street repairs)',
    text: 'Inspectors check your factory buildings. Pay €30 for each standard building and €8 for each PFAS-free building.',
    small: 'A fully automated factory (the 5th building) pays €90 if it is standard and €22 if it is PFAS-free.' },
  { id: 'cleanup', t: 'Clean-up order', goals: 'CP', tag: 'S', src: 'Scenario · Blake (polluted towns)',
    text: 'A court orders a clean-up of the land around your factories. Pay €45 for each standard building. PFAS-free buildings pay nothing.',
    small: 'If Polluter pays is active: pay €68 for each standard building.', law: 'G2' },
  { id: 'advance', t: 'Advance to Pay day', goals: 'C', tag: 'S', src: 'Scenario (like Monopoly: Advance to Go)',
    text: 'Move straight to Pay day and collect €' + PAYDAY * 2 + '.' },
  { id: 'dump', t: 'Illegal dumping', goals: 'RC', tag: 'S', src: 'Scenario (like Monopoly: Go to Jail) · Blake (secret dumping)',
    text: 'Inspectors catch illegal dumping of PFAS waste at your site. Go straight to the Hearing, which works as jail here. Do not pass Pay day.' },
  { id: 'boycott', t: 'Boycott', goals: 'CA', tag: 'S', src: 'Scenario',
    text: 'Shoppers avoid PFAS products. Roll for a store colour: those stores earn nothing this round.',
    small: 'If that product is restricted by the Essential-use test: nothing happens.', law: 'E1' },
  { id: 'products', t: 'PFAS in products', goals: 'MC', tag: 'E', src: 'Praetorius s37 · PFAS uses overview (2020)',
    text: 'Everyday products release PFAS. The player who owns the most stores adds 1 PFAS to the river.' },
  { id: 'precursor', t: 'Precursor breaks down', goals: 'P', tag: 'E', src: 'Praetorius s24 · de Kort s29',
    text: 'Precursors turn into persistent PFAS. Every player with a PFAS past space 5 adds 1 at space 5.' },
  { id: 'study', t: 'Industry-funded study', goals: 'R', tag: 'S', src: 'de Kort s56, s59',
    text: 'A study paid by industry raises doubt. The next law decision (a vote or a law space) is cancelled.' },
  { id: 'wwup', t: 'Water works upgrade', goals: 'CP', tag: 'En', src: 'Greenpeace (2026) · Itumoh et al. s4.1',
    text: 'The water works filters 1 PFAS out of the town zone into Filter waste. Every player pays €30.',
    small: 'If Tighter standard is active: it filters 2 PFAS.', law: 'G6' },
  { id: 'short', t: 'Short-chain surprise', goals: 'MA', tag: 'E', src: 'Praetorius s35 · Itumoh et al. s5',
    text: 'A “safer” short-chain replacement is more mobile. The next time the Flow die is rolled, every PFAS moves 1 extra space.',
    small: 'If Group restriction is active: no extra move.', law: 'G3' },
  { id: 'rhine', t: 'Rhine from upstream', goals: 'MR', tag: 'S', src: 'Team proposal (source to be added)',
    text: 'PFAS arrive from factories abroad. Place 1 grey PFAS at river space 1. This happens even if Group restriction is active.',
    small: 'If the Rhine Treaty is active: roll a die. A grey PFAS enters only on a 1 or 2.', law: 'N4' },
  { id: 'eggs', t: 'Backyard eggs', goals: 'CM', tag: 'En', src: 'RIVM (2025), home-produced eggs risk assessment',
    text: 'People near the Dordrecht plant are told not to eat eggs from their own hens. Every player pays €10 for each PFAS in the farm zone.',
    small: 'If Polluter pays is active: pay €10 per PFAS of your colour in the farm zone instead.', law: 'G2' },
  { id: 'airport', t: 'Airport foam spill', goals: 'PM', tag: 'En', src: 'Adams (2026), TravelWires: Schiphol PFAS soil treatment',
    text: 'Firefighting foam reaches the ditches. Place 1 grey PFAS in the river.',
    small: 'If Firefighting foam: ban now is active: place nothing.', law: 'G1' },
  { id: 'buildstop', t: 'Building stop', goals: 'CA', tag: 'S', src: 'Liu et al. (2024), PFAS in construction and demolition debris',
    text: 'New soil limits halt dredging and construction. The player with the most standard buildings can’t build next round.' },
  { id: 'seafoam', t: 'Sea foam on the beach', goals: 'MC', tag: 'En', src: 'RIVM (2023), PFAS in sea foam along the Dutch coast',
    text: 'Foam on the North Sea coast shows high PFAS levels. Every player pays €20. The owner of Waste Treatment collects it.' },
  { id: 'wellclosed', t: 'Well closed', goals: 'CP', tag: 'S', src: 'Xingchun et al. (2023), PFAS in groundwater and well depth',
    text: 'A drinking-water company closes a groundwater well. The owner of Water Works pays €75 to the Fund.',
    small: 'If Tighter standard is active: pay €150.', law: 'G6' },
  { id: 'dredging', t: 'Harbour dredging', goals: 'CP', tag: 'S', src: 'RIVM (2023), PFAS in sea foam along the Dutch coast',
    text: 'Dredged harbour sludge is polluted and must be stored. Each harbour owner pays €25 per harbour they own.' },
  { id: 'tvdoc', t: 'TV investigation', goals: 'R', tag: 'S', src: 'Team proposal (source to be added)',
    text: 'A documentary sparks public anger. On the next law space, a law must be chosen: no law is not an option.' },
  { id: 'lobby', t: 'Lobbying in Brussels', goals: 'R', tag: 'En', src: 'The Forever Pollution Project (2024), The Forever Lobbying Project',
    text: 'Industry lobbies the EU. If Group restriction is active, it goes straight to a repeal vote.',
    small: 'If Group restriction is not active: nothing happens.', law: 'G3' },
  { id: 'birdeggs', t: 'Bird eggs study', goals: 'PM', tag: 'E', src: 'Ricolfi et al. (2024), PFAS in wild bird eggs',
    text: 'Researchers find PFAS in wild bird eggs along the river. Place 1 grey PFAS in the farm zone.' },
  { id: 'sludge', t: 'Sewage sludge on fields', goals: 'M', tag: 'S', src: 'Schepens et al. (2023), RIVM, PFAS in food and drinking water',
    text: 'Sludge from sewage treatment is spread on farmland. Move 1 PFAS from the town zone to the farm zone.' },
  { id: 'homefilter', t: 'Home tap filter', goals: 'C', tag: 'S', src: 'Team proposal (source to be added)', keep: true,
    text: 'You fit a carbon filter on your tap. Keep this card: you skip the next card that makes every player pay.' },
  { id: 'breakthrough', t: 'PFAS-free breakthrough', goals: 'A', tag: 'S', src: 'Itumoh et al. s5 · de Kort s40', keep: true,
    text: 'A lab finds a cheaper alternative. Keep this card: your next PFAS-free building costs 10% less.' },
  { id: 'clean', t: 'Clean production', goals: 'RA', tag: 'E', src: 'de Kort s42', keep: true,
    text: 'A cleaner process is found. Keep this card: for 2 rounds your standard buildings add half the PFAS.' }
];
const EXPO_BY = {}; EXPO.forEach(c => { EXPO_BY[c.id] = c; });

/* ---------- The Support cards (good news: money, subsidies, help) ---------- */
const greenBonusAmt = hc => Math.round(hc * 0.25 / 5) * 5;
const SUPPORT = [
  { id: 'grant', t: 'Transition grant', goals: 'AC', tag: 'S', src: 'Scenario (like Monopoly: the bank pays you)',
    text: 'The government pays a transition grant to industry in your region. Collect €100.' },
  { id: 'refund', t: 'Tax refund', goals: 'C', tag: 'S', src: 'Scenario (like Monopoly: income tax refund)',
    text: 'The tax office finds you paid too much. Collect €60.' },
  { id: 'greenbonus', t: 'Green bonus', goals: 'A', tag: 'S', src: 'Scenario · Itumoh et al. s5',
    text: 'Buyers reward clean producers. Collect a bonus for each PFAS-free building you own: 25% of its street’s building price (€' + greenBonusAmt(50) + ' to €' + greenBonusAmt(200) + '). The automated factory pays 3 times as much.' },
  { id: 'contract', t: 'Clean-up contract', goals: 'PA', tag: 'S', src: 'Scenario · Itumoh et al. s4',
    text: 'A water company hires you for clean-up work. Collect €80, or €120 if you own at least one PFAS-free building.' },
  { id: 'export', t: 'Export deal', goals: 'A', tag: 'S', src: 'Scenario',
    text: 'Shops abroad want PFAS-free products. Collect €30 for each of your stores that has a PFAS-free building (at most 3 stores).' },
  { id: 'prize', t: 'Research prize', goals: 'A', tag: 'S', src: 'Scenario',
    text: 'A prize for the cleanest producer. Collect €100 if you have the fewest PFAS in the river (a tie counts). Otherwise collect €30.' },
  { id: 'whistle', t: 'Whistleblower reward', goals: 'CR', tag: 'S', src: 'Scenario · Blake (the company knew)',
    text: 'You help inspectors find a polluter. The player with the most PFAS in the river pays you €40. If that is you, or nobody has PFAS yet, collect €20 from the bank.' },
  { id: 'storage', t: 'Free storage', goals: 'PC', tag: 'En', src: 'Itumoh et al. s4.2',
    text: 'A waste company stores 2 of your PFAS for free. They move from the river to Filter waste. They are stored, not destroyed.' },
  { id: 'filtergift', t: 'Donated filter', goals: 'PC', tag: 'S', src: 'Scenario · Itumoh et al. s4.1',
    text: 'A water company donates a filter. Take 1 Filter card (worth €' + TUNE.filter + ').' },
  { id: 'sub1', t: 'Green subsidy: 1 building', goals: 'A', tag: 'S', src: 'Itumoh et al. s5 · de Kort s54', keep: true, n: 1,
    text: 'The government supports PFAS-free production. Keep this card: your next PFAS-free building costs 50% less. This is half of that street’s own price, so it saves more on a dear street.' },
  { id: 'sub2', t: 'Green subsidy: 2 buildings', goals: 'A', tag: 'S', src: 'Itumoh et al. s5 · de Kort s54', keep: true, n: 2,
    text: 'The government supports PFAS-free production. Keep this card: your next 2 PFAS-free buildings cost 50% less each. This is half of that street’s own price, so it saves more on a dear street.' },
  { id: 'sub3', t: 'Green subsidy: 3 buildings', goals: 'A', tag: 'S', src: 'Itumoh et al. s5 · de Kort s54', keep: true, n: 3,
    text: 'The government supports PFAS-free production. Keep this card: your next 3 PFAS-free buildings cost 50% less each. This is half of that street’s own price, so it saves more on a dear street.' }
];
const SUP_BY = {}; SUPPORT.forEach(c => { SUP_BY[c.id] = c; });


/* Info texts for non-store spaces */
const INFO = {
  harbour: `Rent: €25 if the owner has 1 harbour, €50 for 2, €100 for 3, €200 for 4. Twist (our assumption): while the group restriction is NOT active, the owner earns €${TUNE.imports} for every product ban in force (foam ban, essential-use test, phase-out) each time the last player has passed Pay day, because imported products avoid national rules.`,
  water: 'Rent: 4 times your dice roll (10 times if the owner has both Water Works and Waste Treatment). When a card makes every player pay (fish advisory, tap-water test, water works upgrade), the owner pays nothing and collects the money. Treating water is a business.',
  waste: `Rent: 4 times your dice roll (10 times if the owner has both utilities). Whenever another player uses a Filter card, they pay the owner a €75 disposal fee. Clean-up can become a business.`,
  payday: `Collect €${PAYDAY} every time you pass Pay day. If you land on it exactly, you collect €${PAYDAY * 2}. When the last player has passed Pay day, everybody votes on a law.`,
  hearing: `Also the jail: you are sent here for three doubles in a row or an Illegal dumping card. Out of jail: pay €${TUNE.jailFee}, or roll for a double (3 tries). Land here by normal movement and you are just visiting: pay €${TUNE.hearing} and you choose one law in force to repeal. There is no vote. The law goes back to the bottom of the deck.`,
  fund: 'All fines go into the Fund. Land here to take half the pot and move 1 of your own PFAS to Filter waste for free.',
  lab: `Land here to buy a Filter card for €${TUNE.filter}. It moves up to 2 of your own PFAS to Filter waste. They are stored, not destroyed.`,
  exp: 'Draw an Exposure card. Something happens in the river, to your money or to the world around the factories.',
  sup: 'Draw a Support card. Good news: a grant, a prize, a contract, a free filter, or a subsidy for PFAS-free buildings that you keep.',
  clean: 'Clean-up day: one of your own PFAS in the river moves to Filter waste for free. If you have no standard building, two of them do. No cost, no card. They are stored, not destroyed.',
  law: 'Draw 2 laws and pick 1 to put in force straight away, with no vote. You may also choose no law. Laws also come up for a vote when the last player has passed Pay day.'
};
