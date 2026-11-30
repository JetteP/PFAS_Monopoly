# Forever Chemicals: Who Pays? (PFAS Game)

An interactive, Monopoly-style board game about PFAS pollution, built for the Honours module *Forever Chemicals*. Players buy properties, build, pay for exposure events and vote on laws. The aim is to bankrupt the other players. Play against 1 to 3 computer players, or with several people.

**Current version:** v13 (30 November 2026)

## Contents

- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [What changed in v13](#what-changed-in-v13)
- [Rules and code details](#rules-and-code-details)
- [Testing](#testing)
- [Open sources and to-do (for Jette)](#open-sources-and-to-do-for-jette)

## Quick start

No build step or installation is needed.

1. Unzip `Forever_chemicals_who_pays_v13.zip`.
2. Open the folder in VS Code (**File → Open Folder…**).
3. Either double-click `index.html`, or run a local server from the VS Code terminal:

```bash
python3 -m http.server 8000
```

Then go to <http://localhost:8000>. Stop the server with **Ctrl+C**. After editing a file, hard refresh the browser (**Cmd+Shift+R** on Mac, **Ctrl+Shift+R** on Windows) to avoid cached scripts.

Alternatively, install the **Live Server** extension in VS Code, right-click `index.html` and choose **Open with Live Server**.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | Entry point. Loads the styles and all scripts. |
| `style.css` | Styling. |
| `data.js` | Static data: colours, stores, laws and Exposure cards (including their sources). |
| `board.js` | Board drawing (SVG): 11 by 11 grid, 40 spaces. |
| `rules.js` | Game state and rules, including `everyonePays` and the voting logic. |
| `flow.js` | Turn flow, landing on spaces, setup and end of game (`landExposure` lives here). |
| `auction.js` | Auction of unowned properties (list price or auction, cash only). |
| `bots.js` | Computer players, using simple rules of thumb. |
| `ui.js` | UI helpers: modals, dice, banner and player panels. |
| `tips.js` | First-time tips that explain new events. Can be turned off. |
| `rulesdoc.js` | The complete rules, opened with the home icon in the game. |
| `fonts/` | Local copies of the Fredoka, Nunito and Patrick Hand fonts. |

Scripts are loaded in this order: `data.js`, `board.js`, `rules.js`, `bots.js`, `ui.js`, `tips.js`, `rulesdoc.js`, `auction.js`, `flow.js`.

## What changed in v13

Eleven new Exposure cards were added from Jette's updated sheet (`Law_and_Exposure_cards-2.xlsx`). Only the good ones were added. Cards already in the game, cards already dropped as repeats or weak, and cards removed from the sheet were skipped.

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

- **"Every player pays" cards** (Fish advisory, Tap-water test, Water works upgrade, Backyard eggs, Sea foam) go through `everyonePays(amtOf, label, {to})`. The `to` option is one of:
  - `'ww'`: Water Works owner (default)
  - `'wt'`: Waste Treatment owner
  - `'bank'`: the bank
- **Home tap filter:** uses the `p.homeFilter` counter. One payment is skipped per card, and only when the player would really pay (amount above 0).
- **Building stop:** sets `p.noBuildRound = G.round + 1`. `buildCheck` refuses building in that round.
- **TV investigation:** sets `G.mustLaw`.
  - At the next law space, the "Pick no law" button is hidden.
  - A bot that likes neither law picks one at random.
  - The flag clears after the pick.
  - An industry-funded study (`G.noVote`) is used up first.
- **Lobbying in Brussels:** runs the normal repeal vote (`voteModal('G3','repeal')`). If it passes, the law goes to the bottom of the deck, as at the Hearing.
- **Async handlers:** Exposure effect handlers may now be async (`landExposure` awaits them).
- **Display:** the kept-card counter, the Cards pop-up and the player panel show the Home tap filter.

## Testing

- Each new card was forced through `landExposure` in headless Chrome, with and without the small-print law, and with and without owners. No page errors.
- Bot batches ran without errors:
  - 2 players: 16 games
  - 3 players: 8 games
  - 4 players: 16 games

## Open sources and to-do (for Jette)

- [ ] **No source yet:** TV investigation and Home tap filter. Both show "Team proposal (source to be added)".
- [ ] **Weak fit between card and source.** A better source for each would let the tag change from "Scenario" to "Backed by a project source".
  - Building stop: the source is a review of construction debris, not a soil-limit rule.
  - Well closed: the source is a Chinese groundwater study, not a Dutch well closure.
  - Harbour dredging: the RIVM sea foam page says nothing about sludge.
  - Sewage sludge on fields: the source is a general food and drinking-water assessment.
- [ ] **Placeholder sources:** the 19 newer laws (N1 to N19) still show placeholders.


Cmd + K -> V 

Hosted: jettep.github.io/PFAS_Monopoly/
