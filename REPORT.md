# Slice completion report

## 1. Slice, date, and status

PR 16 follow-up: the three failures from the 2026-12-21 Codex retest (section 3b), on top of the earlier three
reproduced failures plus DB-16, DB-17 and DB-18, 2026-12-21, by Claude.
**Implemented, checked locally and pushed to PR 16 (branch `feat/desktop-deckbuilder`), on top of 5f2cf8d.
Codex verified the retest fixes; it has not retested sections 3c to 3f. Not merged.** Rip owns visual acceptance.

DB-01 to DB-15 are described in the pull request and in the previous version of this file (5f2cf8d). DB-02's
three columns, inspector, pinning and dividers are superseded by this work.

## 2. Requested outcome

Fix the three failures from the Codex review, then build the hero chooser, the two-column layout with image-only
previews, and a page that fits the window without scrolling. Source: "PR 16 follow-up" in `TODO.md` and D-016.

## 3. Failures fixed

1. **Stored decks lost on load.** `readLibrary` now checks that everything stored survives reading: drafts, cards,
   candidates, snapshots and entries. If anything would be lost, the page opens read-only: the stored bytes stay as
   they were, a notice says so, and Play is not offered. An old single deck that cannot be read in full is not migrated.
2. **Hero kit cards saved as player cards.** `setCopies`, `setCandidateCopies` and `toggleCandidate` refuse cards
   outside `DECK_POOL`. One already stored can be lowered or removed, never raised. A hero change, by choice, undo
   or another deck, clears the selection and preview.
3. **Old test hand kept after a hero change.** A hand belongs to the exact cards it was drawn from. Any change to
   those cards drops the hand, the chosen discards and a target that is no longer there. Filter and tag edits do not.

## 3b. Retest failures fixed

1. **Hidden keyboard edits.** Turning a page clears a selection in that list; any filter or sort change clears the
   selection. Every key that acts on a card now also needs its row on the screen, which covers a resize, an edit that
   moves the row to another page, and a hidden panel. With nothing selected, the arrows start at the first row shown.
2. **Clipped saved filters.** The list pages inside the space left in the window. Long names shorten with an
   ellipsis; Apply and Delete stay reachable.
3. **Discarded hand returning after Undo.** A hand is dropped for good when the cards it was drawn from change.

4. **Page Down in grouped decks** (Rip's request after the review). Grouped by trait, Page Down could go back to the
   first page. The selection is now one line of the deck, not a card, so a card in several groups is highlighted once
   and keeps its page for Page Down, a click and the arrows. The arrows now visit a card once in each group.
5. **51st saved filter** (same request). It is refused with a message and the typed name stays. The oldest filter used
   to be dropped while the page said "Saved". Updating a filter by name still works when the list is full.

Files: `DeckList.tsx`, `presets.ts`, `presets.test.ts`, `Deckbuilder.tsx`, `Paged.tsx`, `CardPool.tsx`, `HandTester.tsx`, the module CSS, `Deckbuilder.test.tsx`,
`e2e/deckbuilder.e2e.ts`. The new tests failed before the fixes: the hand and paging cases on the wrong
data, the filter case because no pager existed. The sort, filter, resize and deck-paging steps come after
the paging step in one test, so they were not seen failing separately.

## 3c. Aspect selection and eligibility removed (Rip, 2026-12-21)

- **Gone:** the aspect buttons at the top, the Eligible / All cards switch, "Not allowed" labels, and every aspect rule
  check, including the Spider-Woman, Adam Warlock, Gamora and Maria Hill aspect rules. The list always shows every player card.
- **Kept:** deck size, copy limits (one of each for Adam Warlock), and the aspect filter chips, tags and colors.
- **Changed:** a deck with no size or copy problems says "Ready", not "Legal", since aspects are no longer checked.
  Deck badges and Compare read aspects from the chosen cards.
- **Stored data:** the old `aspects` field stays in saved decks, unused, so they still read back whole. Saved filters
  from before lose only their Eligible / All cards choice.
- Unit tests for the removed rules were removed or rewritten, so the total fell from 834 to 819.

## 3d. Line under the hero removed (Rip's demo, 2026-12-21)

Deck name, "Saved in this browser", newest pack and Cerebro credit are gone. A line appears there only when the deck is
not being saved. The "to fix" list now closes on a click elsewhere, because it covers the deck tabs.

## 3e. Decks and Maybe tabs removed (Rip, 2026-12-21)

- **Gone:** both tabs, `LibraryPanel.tsx`, and creating, switching, renaming, duplicating and deleting decks, snapshots,
  comparison, the maybe board, its M key, its row menu buttons and the `in:maybe` search.
- **Kept:** the one open deck still saves by itself and feeds Play. Tags and saved filters are unchanged.
- **Stored data:** the storage format did not change. Extra decks, snapshots and maybe cards already in a browser are not
  shown, but every save writes them back unchanged (`library.test.ts`). None of this was ever on `main`.
- **Clear deck** (added at Rip's request) sits next to Redo. It removes the hero and every card and opens the hero chooser.
  One Undo brings them back, until the page is reloaded. Tags stay. Tests in `Deckbuilder.test.tsx`.
- Tests for the removed parts went with them: 820 unit tests became 802 (804 with Clear deck), and 101 browser tests became 99.

## 3f. Ponytail review fixes (2026-12-21)

1. **Damaged saved data no longer blocks saving for good.** Clear deck then asks before deleting all saved deck data and
   starting empty. Declining changes nothing. Data from a newer version is never offered for deletion.
2. **Ctrl+Z works after Clear deck,** and after any other empty deck opens the chooser, while its search box is empty.
3. **The card list draws at most 60 rows before it is measured,** not all 799. Picking a hero at 1440x900 went from
   130-145 ms to 25-28 ms on this computer.

Each has a test in `Deckbuilder.test.tsx` that failed before its fix. Left open, both small: Cancel in Change hero drops a
drawn hand and the list's page; a deck without a hero reopens the chooser when emptied after a reload.

## 4. Behavior before and after

- **DB-16:** An empty deck opens on a full-page chooser. A deck with a hero or cards opens directly. "Change hero"
  reopens it on the page with the current hero; Cancel keeps the deck. Each tile has a square from the top half of
  the hero side (515 of 710 px wide, centered, never stretched), the hero name and the alter ego. Search covers both
  names. Arrows, Page Up/Down, Home and End work. "Build without a hero" stays possible. Choosing is one undo step.
- **DB-17:** Two columns, 3 to 2. The inspector and dividers are deleted. Mouse, keyboard focus or a click shows only
  the card image, beside the row and clear of its buttons. Exit, Escape, filtering, turning the page or changing hero
  hides it. Tags and card details moved to a "⋯" menu on each row.
- **DB-18:** From 1200x640 the page is exactly as tall as the window. Lists show as many rows as fit, with a range and
  Previous/Next. Deck, Hero kit, Analysis, Hand and Export are tabs. Smaller windows still scroll.

## 5. Files changed

- **New:** `src/deck/{paging,heroChoice}.ts` with tests; `HeroChooser.tsx`, `Paged.tsx`, `RowActions.tsx`,
  `Deckbuilder.test.tsx`.
- **Deleted:** `Inspector.tsx`, `LibraryPanel.tsx`.
- **Changed:** `Deckbuilder`, `CardPool`, `CardRow`, `DeckList`, `HoverCard`, `HandTester`, `Analysis`,
  `ExportPanel`, the module CSS, `deck.ts`, `draft.ts`, `library.ts`, `shortcuts.ts`, `pages/deckbuilder.tsx`,
  `Shared.module.css`, `e2e/{deckbuilder,table}.e2e.ts`, `TODO.md`.
- **Dependencies:** none added.

## 6. Regression coverage

| Contract | Proof |
| --- | --- |
| Codex's three cases, plus undo, export, Play's deck, equal-size swap, filter and tag edits | `Deckbuilder.test.tsx` |
| One bad deck among healthy ones, dropped snapshot or card, migration run twice | `library.test.ts` |
| Kit cards refused at each edit | `draft.test.ts` |
| Chooser: both Spider-Men, both Black Panthers, Ironheart's forms, failed art, square and unstretched crops | `heroChoice.test.ts`, `Deckbuilder.test.tsx`, e2e portrait test |
| Fit at 1280x720, 1440x900, 1920x1080: no document scroll, nothing outside its column, last item reachable, preview at list edges, every tab, 12-card hand | e2e "everything fits" |
| No edit to a row off the screen after paging, sorting, filtering, a resize or deck paging | e2e "the keyboard never edits" |
| 18 and 50 long-named filters: all seen, inside the window, applied and deleted by mouse | e2e "every saved filter" |
| Grouped by trait: Page Down reaches the last page; every row there can be clicked and walked through | e2e "a card in several groups" |
| A 51st filter is refused, nothing dropped | `presets.test.ts`, e2e "every saved filter" |
| Hand and discards stay gone after a change and Undo | `Deckbuilder.test.tsx` |
| One page of card art requested, no other requests | e2e lazy art test |

With only `deck.ts`, `draft.ts` and `library.ts` reverted, 4 of the new tests fail.

## 7. Verification results

- `npm run typecheck`, `npm run lint`: pass.
- `npm test -- --hookTimeout=30000 --maxWorkers=5`: 808 of 808 in 62 files. Plain `npm test` was not run this round.
- `npx playwright test --fully-parallel --workers=4`: 99 of 99, offline fixtures, Chrome.
  One earlier run failed the play area test "a counter is dragged up onto the table with a finger" once (98 of 99);
  it then passed 8 repeats and the full rerun. No play area code changed. Treat it as an occasional timing failure.
- `npm run build` against live Cerebro, run last: pass.
- `git diff --check`: no whitespace errors.
- Rows visible with a full deck: 7 at 1280x720, 11 at 1440x900, 16 at 1920x1080.
- Screenshots of that build: `E:\Development\Marvel Champions\Deckbuilder-2026-12-20\proof\pr16-{chooser,no-preview,preview}-{size}.png`.
- Saved filter screenshots, from the fixture build with placeholder art: `proof/retest-filters-{2,50}-{size}.png` there.
- Ponytail review of the branch: no Must fix. Two Should fix items, both fixed since (section 3b, 4 and 5).

## 8. Limitations and owner judgment

- **Site footer:** hidden on the deckbuilder when the page fits the window, so
  the Cerebro credit and the GitHub and MC4DB links are not shown there.
- **Export text boxes** scroll inside when the list is long. The Copy buttons do not need them.
- **Analysis** shows the 8 most common traits (was 12).
- **Large hands:** more than 5 cards are drawn small, to fit.
- **Portrait offsets:** the per-hero table is empty; every hero uses the centered crop. Rip may want some adjusted.
- **Group headings** can land at the bottom of a page, with their cards on the next one.
- **Searching "spider-man"** also lists Spider-Woman, because "woman" contains "man".
- **Unchanged gaps:** no set marks, no pack label for `10…` IDs, no hero hand size.
- **Not tested:** real phones, screen readers, other browsers, the MarvelCDB import itself.
- **Next:** Codex retest of sections 3c to 3f, then Rip's visual acceptance and merge.
