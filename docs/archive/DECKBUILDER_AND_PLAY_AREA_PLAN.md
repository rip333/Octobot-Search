# Deckbuilder and play area plan

**Status:** S1, D1-D3 and P1-P4 are implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).
The simulator format check below is still open, because the import box needs the owner's login.

Differences from this plan, as built:

- The catalog holds player cards, hero kits and copy counts only, not every encounter card. It is about 50 KB
  compressed. Cerebro supplies encounter cards at import time.
- Player and encounter cards from one import land in separate piles, because discards follow the owner.
- Setup, Permanent and two-sided cards are also placed beside the deck, face up, each in its own spot; more than
  eight in one import share a pile (owner decision, 2026-12-16). The hero starts in alter-ego form.
- Six cards open like a book: Ant-Man, Wasp, Angel, and En Sabah Nur's three Apocalypse stages. A C side beside a
  linked A and B is always that card opened (owner, 2026-12-16). The build script measures its image, because only
  the image tells which way it opens: Archangel is wide, the rest are tall. Each is one card on the table. Flip goes
  through all three forms, the menu names each, and the card closes when it enters a hand or another pile.
- The play area also reads the deckbuilder's own MarvelCDB text. Its first line names the hero, and the hero's own
  cards that MarvelCDB's import cannot reach are put back.
- An encounter can have several villains (owner, 2026-12-16), because *Fear No Evil* plays an underling with a
  scenario. Each set keeps its own villain and main scheme piles, with one encounter deck.
- The export lists only the chosen cards, not the hero's own. Confirm this in the format check.
- Turning is in the menu and on Q and E. Double-click was dropped because it conflicts with selecting.
- Only the last hand can be removed, and only when it holds and owns no cards.
- Zoom uses the wheel or buttons. Pinch zoom is not supported.

Two features on one shared foundation:

- **Deckbuilder** (`/deckbuilder`): build a legal deck, then copy it as text that
  `play.marvelsimulator.com/decks` can import. It is one-way: decks leave Octobot and are not imported.
  It is another way to build a deck, alongside MarvelCDB and the simulator's own builder.
- **Play area** (`/play`): a browser table for Marvel Champions with cards, stacks, a hand and counters.
  It moves cards and does not enforce game rules. Setup is one box: paste any Octobot page link or a
  decklist. It is solo only, and one person can play up to five hands.

Build order: format check, shared catalog (S1), deckbuilder (D1-D3), play area (P1-P4).
Each slice is usable and reviewable on its own.

## What was checked on 2026-12-15

| Finding | Effect on the plan |
| --- | --- |
| The simulator's import box accepts a MarvelCDB or MC4DB link, a deck ID, or a card list: `3x Drop Kick`, one per line. This comes from the interface text in its public client; the import itself needs a login and was not run. | Export is plain text, not an encoded code. |
| After reading a pasted list, the simulator asks the user to choose the hero. | The hero does not need to be in the text. The UI tells the user which hero to choose. |
| 24 names among 844 unique non-hero cards belong to more than one card. "Spider-Man" alone has seven. | A name-only list can be ambiguous. This is the main export risk. |
| Cerebro has no deck limit or copies-per-pack field. MarvelCDB has both (`deck_limit`, `quantity`). | Cerebro alone cannot support either feature. |
| Cerebro IDs match MarvelCDB codes. Of 2,073 MarvelCDB player cards, 3 lack an exact match: `10098`, `26002`, `63012`. The last two differ only by a side letter. | The two sources join by ID, with a short exception list. |
| 81 encounter codes lack an exact match. The ones sampled are main schemes, which Cerebro splits into A and B sides. | The join must handle side letters. |
| The full MarvelCDB catalog is 7.9 MB, over the 5 MiB limit in `src/api/http.ts`. | Do not fetch it at runtime. |
| Sampled card images are 350-430 KB each. | The play area must not load images for hidden cards. |

## Format check (before D3)

Signed in to the simulator, paste this into the import box and record what it reads and what it skips:

```text
3x Drop Kick
1x Nick Fury
1x Spider-Man
1x Spider-Man (Hobie Brown)
1x 27049
```

This answers three questions: which card a duplicate name picks, whether a subname in brackets works,
and whether card codes work. Also record whether the simulator adds the hero's own cards itself once a
hero is chosen.

If neither subnames nor codes work, export still works for every uniquely named card. The export panel
then lists the ambiguous cards so the user can correct them in the simulator.

## S1 - Shared card catalog

A script joins Cerebro and MarvelCDB into a committed file, `src/data/card-catalog.json`.

- **Why a committed file:** no new runtime dependency, instant filtering, and repeatable tests. The cost
  is running the script after each new release. Measured without rules text, all 4,701 records are about
  890 KB, or 92 KB compressed.
- **Fields:** code, name, subname, type, aspect, cost, resources, traits, set, pack, quantity,
  deck limit, duplicate codes, unique, permanent, setup, and front/back image IDs. No rules text.
- **Loading:** only the two new pages import it, so other pages do not grow.
- **Failure:** the script stops on an unexplained unmatched card instead of dropping it.
- **Images:** move the image ID logic out of `CardImage.tsx` into a shared pure function. Both features
  use the existing `/api/card-images/v1/` route.

Files: `scripts/build-card-catalog.mjs`, `src/data/card-catalog.json`, `src/utils/cardCatalog.ts`.

**Done when:** running the script twice gives identical output, the known mismatches have tests, and
existing card images are unchanged.

## Deckbuilder

### D1 - Deck rules and text format

Pure functions in `src/deck/`, with no UI.

- Deck state: hero code, chosen aspects, and card code to quantity.
- Validation: 40-50 cards including the hero's 15, aspect choice, copies per card, and unique cards.
  Problems are shown as warnings and never block export.
- Copies are counted across reprints, using MarvelCDB's duplicate codes.
- Seven heroes have special deckbuilding data: Spider-Woman, Gamora, Adam Warlock, Cyclops, Cable,
  Maria Hill and Wonder Man. Each gets a test.
- `formatDeckText` turns a deck into the export text and reports any card whose name is ambiguous.

### D2 - Builder page

- Choose a hero; the hero's own cards are added and locked.
- Card pool: one search box for name, trait and card text, and on/off chips for aspect,
  type, cost and resource; several can be on at once. With no aspect chip on, it shows what the deck allows.
  With a mouse, pointing at a row shows its card image.
- Deck list grouped by type, with +/- buttons, count, cost curve, resource totals and warnings.
- The browser remembers one working deck (`localStorage`), so a refresh does not lose it. "New deck"
  clears it after a confirmation. There are no accounts, no server storage and no deck library.
- `localStorage` rather than cookies, because cookies are small and are sent to the server on every request.
- If browser storage is blocked or cleared, the builder still works and starts empty.
- On phones, the pool and the deck are two tabs.

### D3 - Export

- **Copy for the simulator** puts the text on the clipboard and shows "Choose *hero* in the simulator".
- **Copy for MarvelCDB** writes the form `marvelcdb.com/deck/import` reads, taken from its public source on
  2026-12-16: the hero, then every card including the hero's own, as `3x Name (Pack)`. Its import cannot
  reach a second card with the same name in the same pack, so those are left out and listed for the player.
  **Verified 2026-12-16:** the owner imported an exported deck into MarvelCDB.
- Whether the text includes the hero's own cards follows the format check.

**Done when:** a deck exported here imports into the simulator with the same cards, confirmed by the
owner. Any ambiguous cards are named, and a refresh keeps the working deck.

## Play area

### Design

- **Everything on the table is a stack.** A single card is a stack of one. Moving, rotating, flipping,
  merging and splitting then have one implementation each.
- **State changes go through one pure reducer.** This gives undo, saving and simple tests.
- **HTML elements with CSS transforms, plus pointer events.** No game engine or drag library. A normal
  game has few visible objects because decks draw as one stack.
- **The saved table keeps a small record per distinct card:** name, type, and front and back image. Any
  imported card, including community cards outside the catalog, then survives a refresh without another
  request. A version number lets old saves be migrated or rejected clearly.

```ts
type Seat = 0 | 1 | 2 | 3 | 4;
type CardInstance = { id: string; code: string; faceUp: boolean; owner: Seat | 'encounter' };
type Stack = { id: string; x: number; y: number; rotation: 0 | 90 | 180 | 270; cards: CardInstance[] };
type Counter = { id: string; x: number; y: number; label: string; value: number; stackId?: string };
type CardFace = { name: string; type: string; front: string; back?: string };
type Table = { version: 1; cards: Record<string, CardFace>; stacks: Stack[]; counters: Counter[]; hands: CardInstance[][]; activeHand: Seat };
```

Array order is draw order: later stacks appear on top.

### P1 - Table, cards and stacks

- Pan, zoom, drag and box-select.
- Rotate by 90 degrees and flip. Two-sided cards show their real reverse side.
- Drop on the middle of another card to stack. Drop nearer the edge to overlap, which suits attachments.
- Flipping a stack also reverses its order, like a physical deck.
- Undo and redo. The table saves automatically.
- Import one card from its Octobot link, which proves the import box end to end.

### P2 - Import: the whole of game setup

There is no setup wizard. The play area has one box, **Add cards**. Paste something, press Add, and the
cards appear on the table. Repeat for each part of the game.

| Paste | Example | Copies of each card |
| --- | --- | --- |
| A card | `/card/01084` | 1 |
| A set (hero, villain, modular) | `/cards/si/...` | As printed in the set |
| A pack | `/cards/pi/...` | As printed in the pack |
| A Merlin community set | `/cards/ms/...` | As Merlin reports |
| A Cerebro community set | `/cards/usi/...` | 1, because Cerebro has no count |
| A classification or type | `/cards/cl/...`, `/cards/type/...` | 1 |
| A search | `/search?query=...` | 1 |
| Any of these with filters | The same link with its filters | As for the unfiltered page |
| A decklist | `3x Drop Kick`, one per line | As written |

Two shortcuts avoid copying a link:

- **Add to play area** on every results and card page sends exactly the cards shown, after filters.
- **Play this deck** in the deckbuilder sends the working deck, including its hero's set.

How an import lands:

- Each import becomes one stack, ready to shuffle.
- Identities, villains and main schemes are placed face up beside it, because they never belong in a
  deck. This is the only automatic sorting.
- The A and B sides of a card become one two-sided card, with a C side when the card opens.
- Before adding more than 250 cards, it asks for confirmation. The largest pack measured has 209.
- Importing adds to the table. "Clear table" is separate and can be undone.

**Example solo game:** paste a hero's set and a decklist, then a villain set, the Standard set and a
modular set. Merge stacks by dragging. For two-handed solo, switch to hand 2 and paste the
second hero's set and decklist.

Implementation notes:

- Filters currently exist only in page memory, so a copied link loses them. Filtered links depend on
  `TODO.md` P1.4, "Put sort and filters in the URL", which becomes a prerequisite for that row. The
  **Add to play area** button does not need it.
- Links are matched to known Octobot routes with `parseBrowseRoute` and `isCerebroCardId`. Nothing else is
  fetched, so a pasted link cannot send the app to another site.
- Link imports use the same fetch functions, search fallback and filter functions as the pages themselves,
  so the table gets the same cards the page shows.
- Merlin returns a `quantity` per card (checked 2026-12-15), which `MerlinCard` must start keeping. It did
  not return a header allowing browser requests, so Merlin links need a small internal API route. Cerebro
  can be called from the browser, as search does today.
- Printed copies for official cards come from the shared catalog. If a count is unknown, use 1 and say so.
- A decklist line with an unknown or ambiguous name is shown for the user to pick a card. The other lines
  still import.

### P3 - Decks and hand

- Draw one or several, shuffle, search, look at the top cards, and place on the top or bottom.
- A hand tray at the bottom: drag in, drag out and reorder.
- **One to five hands.** The table starts with one; a + button adds more. An empty hand can be removed.
- **Switching hands:** numbered tabs on the tray, each showing its card count, or Shift+1 to Shift+5. Only
  the active hand is shown. The table itself is shared and does not change.
- Drawing always goes to the active hand. Dropping a card on another hand's tab passes it to that hand.
- Player cards belong to the hand that was active when they were imported. Encounter cards belong to the
  encounter deck. A menu action changes the owner.
- Discard sends a card to its owner's pile, whichever hand is active, so decks never mix. Reshuffle
  returns that pile to its deck.
- Switching hands is not an undo step. Undoing a draw returns the card from the hand that drew it.

### P4 - Counters

- Counters with + and - buttons for damage, threat, health and a custom label.
- A counter dropped on a card moves with it.
- Markers for stunned, confused and tough.

### Controls

| Action | Key | Mouse or touch |
| --- | --- | --- |
| Flip, or the next form of a card that opens | F | Menu |
| Rotate 90 degrees | Q / E | Double-click, menu |
| Shuffle | R | Menu |
| Draw that many | 1-9 | Menu |
| Switch hand | Shift+1 to Shift+5 | Numbered tabs |
| Enlarge card | Hold Alt | Menu |
| Undo | Ctrl+Z | Toolbar |

Every action is also in a menu, opened by right-click or long press, so nothing needs a keyboard.

**Done when:** a one-hand game and a multi-hand game can each be set up and played to the end without
leaving the page; five hands keep separate cards and discard piles; a refresh restores the table and
every hand; and no action loses or duplicates a card.

The last point gets a randomized test: after any sequence of actions, the same cards still exist.

## Risks

| Risk | Response |
| --- | --- |
| The simulator changes its import format | Keep the format in one file with one fixture test. |
| Image traffic. 100 distinct card faces at about 400 KB is roughly 40 MB on a first visit. | Load only visible faces, draw card backs in CSS, and rely on the existing cache. Check hosting usage before release. |
| A new pack is missing until the script runs | Show the catalog date on both pages. |
| Dragging is awkward on phones | Target desktop and tablet first. Phones get the menu actions. |

## Not included

- Online multiplayer. The owner decided on solo only, 2026-12-15.
- Rules enforcement or automated villain turns. The simulator already does this.
- Community cards in the deckbuilder or in search. The play area accepts them only through the community
  set pages Octobot already has.
- A setup wizard or scenario picker.
- Deck import into the deckbuilder, a library of saved decks, accounts and cloud saves.
- 3D and physics.

## Verification

Each slice runs `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Dragging, touch and
layout also need a check in a real browser, because the component tests do not calculate layout.

## Decisions

- **Decided 2026-12-15:** the play area is solo only, with up to five hands.
- **Decided 2026-12-15:** the deckbuilder is export-only and keeps its working deck in the browser.
- **Decided 2026-12-15:** this work ranks after the existing items in `TODO.md`. By then P1.4 (filters in the
  URL) and any chosen redesign should be in place, so recheck both, and the dated findings above, before
  starting.
