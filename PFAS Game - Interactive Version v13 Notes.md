# PFAS Game: Interactive Version v13 Notes

Date: 30 Nov 2026. File: `Forever_chemicals_who_pays_v13.zip` (open `index.html`).

## What changed in v13
Eleven new Exposure cards, taken from Jette's updated sheet (`Law_and_Exposure_cards-2.xlsx`). Only the good ones were added: cards already in the game, cards already dropped as repeats or weak, and cards that were removed from the sheet were skipped.

| Card | Effect | Small print | Source (shown on the card) | Source fit |
|---|---|---|---|---|
| Backyard eggs | Every player pays €10 per PFAS in the farm zone (bank) | Polluter pays: €10 per PFAS of your colour | RIVM (2025), home-produced eggs | good |
| Airport foam spill | 1 grey PFAS in the river | Firefighting foam ban: nothing | Adams (2026), TravelWires, Schiphol | ok |
| Building stop | Player(s) with most standard buildings cannot build next round | none | Liu et al. (2024), construction and demolition debris | weak |
| Sea foam on the beach | Every player pays €20; Waste Treatment owner collects | none | RIVM (2023), sea foam | good |
| Well closed | Water Works owner pays €75 into the Fund | Tighter standard: €150 | Xingchun et al. (2023), groundwater | weak |
| Harbour dredging | Each harbour owner pays €25 per harbour (bank) | none | RIVM (2023), sea foam | weak |
| TV investigation | The next law space must choose a law ("no law" is removed) | none | none yet | missing |
| Lobbying in Brussels | If Group restriction is in force: repeal vote. Otherwise nothing | none | Forever Pollution Project (2024) | ok |
| Bird eggs study | 1 grey PFAS in the farm zone (space 10) | none | Ricolfi et al. (2024), bird eggs | good |
| Sewage sludge on fields | 1 PFAS moves from town zone back to farm zone (space 13) | none | Schepens et al. (2023), RIVM | weak |
| Home tap filter (keep card) | Skip the next card that makes every player pay | none | none yet | missing |

Sheet cards 24, 32, 33, 26, 27, 29, 30, 36, 38, 39, 41 and 47 were not added (repeats of cards in the game, or not a good fit).

## Rules and code details
- "Every player pays" cards (Fish advisory, Tap-water test, W ater works upgrade, Backyard eggs, Sea foam) go through `everyonePays(amtOf, label, {to})`. `to` is `'ww'` (Water Works owner, default), `'wt'` (Waste Treatment owner) or `'bank'`.
- Home tap filter: `p.homeFilter` counter. One payment is skipped per card, only when the player would really pay (amount above 0).
- Building stop: `p.noBuildRound = G.round + 1`; `buildCheck` refuses building in that round.
- TV investigation: `G.mustLaw`. At the next law space the "Pick no law" button is hidden. A bot that likes neither law picks one at random. The flag clears after the pick. An industry-funded study (`G.noVote`) is used up first.
- Lobbying: runs the normal repeal vote (`voteModal('G3','repeal')`). If it passes, the law goes to the bottom of the deck, as at the Hearing.
- Exposure effect handlers may now be async (`landExposure` awaits them).
- Kept-card counter, Cards pop-up and player panel show the Home tap filter.

## Testing
- Each new card forced through `landExposure` in headless Chrome (with and without the small-print law, with and without owners). No page errors.
- Bot batches: 2 players (16 games), 4 players (16 games), 3 players (8 games): no errors.

## Sources to chase (for Jette)
- TV investigation and Home tap filter have no source. They show "Team proposal (source to be added)" (TV) or the same text (Home tap filter).
- Weak fit between card and source: Building stop (a review of construction debris, not a soil-limit rule), Well closed (a Chinese groundwater study, not a Dutch well closure), Harbour dredging (RIVM sea foam page, nothing about sludge), Sewage sludge (a general food and drinking-water assessment). A better source for each would let the tag change from Scenario to "Backed by a project source".
- The 19 newer laws (N1 to N19) still show placeholder sources.
