# Slice completion report

## 1. Slice, date, and status

Desktop deckbuilder, DB-01 through DB-15, 2026-12-20. Claude implemented all fifteen slices in one branch
(`feat/desktop-deckbuilder`) and one pull request, because Rip asked to finish every slice and open a single PR.
This replaces the plan's one-slice-per-handoff gate for this work.
**Implemented and checked locally. Not yet verified by Codex. Not merged. Not deployed.**

Baseline: `origin/main` a8240fb. Its tree is the same as the planned baseline, 4164891.

## 2. Requested outcome

Faster desktop deckbuilding, with recognizable printed art, colors and symbols. Decisions: D-015 in the Search
Decision Index, and the DB-01 to DB-15 notes in `TODO.md`.

## 3. Shared production seams changed

- `src/deck/library.ts` adds a new browser key, `octobot-deck-library` (version 1). On every save it also copies
  the plain active deck to `octobot-deck`. `loadDeck` (used by Play) now returns the active library deck.
- `src/utils/browserStorage.ts`: new `readStoredResult` reports four outcomes: missing, found, unreadable or
  blocked.
- `src/utils/cardCatalog.ts`: new `packLabelOf(id)`. It returns a product name only when the ID prefix maps to
  exactly one product.
- `src/deck/poolFilter.ts` is rewritten. Its only callers are the deckbuilder components.

## 4. Behavior before and after

- **DB-01:** Rows show a small crop of the card art, an aspect accent, the printed cost and the resource icons in
  printed order. Cost 0, no cost and cost X look different. If an image fails, the card type shows as text.
  The hero selector shows identity art.
- **DB-02:** At 1200 px and wider, the page has three columns: cards, card details, deck. Each column scrolls by
  itself. Dividers resize the columns, double-click resets them, and the sizes are remembered. Hover or focus
  shows a card. Click or Space pins it, and Escape unpins it. Export now sits in a section that opens on click;
  the export formats are unchanged. Narrower screens keep the old layout.
- **DB-03:** The aspect buttons for the deck are separate from the card scope (Eligible or All cards). Cards the
  deck cannot use are labeled "Not allowed: X" in the list. After adding, the deck shows a warning. One quantity
  control works in both lists. Hero kits cannot be edited.
- **DB-04:** The search box understands `t:`, `c<=`, `r:`, `a:`, `trait:`, `text:"…"`, `in:deck` and `-` (not).
  Mistakes show a hint. There are 7 stable sort orders, and one button resets all filters.
- **DB-05:** Undo and redo (buttons, Ctrl+Z, Ctrl+Shift+Z). Keyboard keys: `/` (search), arrows, 0 to 3, + and −,
  Space, Escape, M. Shortcuts do nothing while you type in a text field.
- **DB-06:** Named filter sets are saved in this browser. Saving with an existing name replaces that set.
- **DB-07:** A maybe board. It is never counted, checked, exported or played. Moving a card to the deck is undone
  in one step.
- **DB-08:** Group the deck by type, cost, aspect, resource, trait or tag. Groups can be collapsed. Tags are saved
  per card.
- **DB-09:** An Analysis view: copies by cost, resource, type, aspect and trait; average cost with what it was
  divided by; with or without the hero kit.
- **DB-10:** Many decks are stored, under a version number. The old deck is moved over once. Saved data this
  version cannot read is never overwritten: the page opens read-only instead. If another tab changes the decks,
  this tab stops saving, and Play is not offered for its unsaved deck.
- **DB-11:** Decks can be created, renamed, duplicated, opened and deleted. Each deck has its own undo history.
  A deck still called "Untitled deck" takes its hero's name.
- **DB-12:** Snapshots never change once taken, and none are dropped. Any two versions can be compared. A
  snapshot is restored as a new deck.
- **DB-13 to DB-15:** A test hand drawn from the same pile Play builds. You can replace cards once. The chance of
  drawing at least one chosen card, trait, type or tag is shown with N, the number of hits and the number of
  draws.

## 5. Files changed

- **New:** `src/deck/{cardCues,draft,shortcuts,presets,analysis,library,draw}.ts`, plus tests for each and
  `poolQuery.test.ts`. Components `CardBits`, `CardRow`, `Inspector`, `DeckList`, `Analysis`, `LibraryPanel`
  and `HandTester`.
- **Changed:** `Deckbuilder.tsx`, `CardPool.tsx`, `Chips.tsx`, `ExportPanel.tsx`, `Deckbuilder.module.css`,
  `poolFilter.ts`, `storage.ts`, `browserStorage.ts`, `cardCatalog.ts`, `CONTEXT.md` and `TODO.md`. In the
  browser tests: `e2e/deckbuilder.e2e.ts` (rewritten) and `e2e/table.e2e.ts` (new button names).
- **Dependencies:** none added.

## 6. Regression coverage

| Contract | Proof |
| --- | --- |
| Eligibility cases: Wolverine/Aggression with Coulson, Cyclops, Cable, Gamora, Spider-Woman, Warlock | `poolQuery.test.ts`, e2e Coulson test |
| Query operators, hints, sorts, stored filters | `poolQuery.test.ts`, e2e query test |
| Undo/redo, maybe board moves, tag limits | `draft.test.ts`, e2e keyboard and maybe tests |
| Migration, unreadable or newer data, blocked storage, Play's deck | `library.test.ts` |
| Snapshots are never dropped (review fix) | `library.test.ts` "keeps every snapshot" |
| No immediate redraw, copy conservation, odds of 2 hits in 5 drawing 2 = 70% | `draw.test.ts` |
| Lazy art loading, broken images, 320 px phone, axe at 1100 and 1440 px | `e2e/deckbuilder.e2e.ts` |

## 7. Verification results

- `npm run typecheck`, `npm run lint`: pass.
- `npm test`: 807 of 807 in 59 files. The baseline was 715 in 51 files.
- `npm run test:e2e`: 95 of 95, offline against fixtures.
- `npm run build` against live Cerebro: pass.
- `git diff --check`: clean.
- Screenshots: `E:\Development\Marvel Champions\Deckbuilder-2026-12-20\proof\{before,after}-{1440x900,1920x1080}.png`.
  "Before" is the live site on 2026-12-20. "After" is a local live-data build.
- Image requests with a hero chosen: about 14 on load at 1440×900 and 20 at 1920×1080; before, none (the old
  rows had no art). Art loads only within 150 px of view. An e2e test proves scrolling the list loads more.
- Ponytail review: no Must fix items. Both Should fix items are fixed: snapshots are no longer capped at 50, and
  the unused stats CSS is deleted.

## 8. Limitations and owner judgment

- **Set marks:** the repository has no verified set symbols or colors. `SET_MARKS` is an empty, tested seam, so
  rows show no set mark. This is a known coverage gap.
- **Pack labels:** IDs that start with `10` match two products, so those cards show no pack label.
- **Hand size:** neither the catalog nor Cerebro has it. Hand size is entered by hand (default 5) and labeled as
  generic. No hero-specific opening rules.
- **Row art:** each row crops the full card image; there are no separate thumbnails. Images load lazily.
- **Two tabs:** each tab stops saving once the other one writes. Reload to continue.
- **Not tested:** real phones, screen readers, browsers other than Chrome, and the MarvelCDB import itself.
- **Next:** Codex verification of the whole PR against the DB-01 to DB-15 notes.
