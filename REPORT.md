# Slice completion report

## 1. Slice, date, and status

Deckbuilder image view, 2026-12-23, by Claude, at Rip's request.
**Implemented and checked locally on branch `feat/deckbuilder-image-view`, from main at 2d1c5a1. Not committed,
pushed or deployed.** Rip owns visual acceptance. The previous report (PR 16) is in git history.

## 2. Requested outcome

A toggled view of the card pool that shows full card images with no name or description beside them. Click adds,
right-click removes. Based on the search results grid.

## 3. What changed

- **Images / List** toggle in the Cards header. Images is the default (Rip, 2026-12-23); the browser remembers a choice.
- `CardTile.tsx` reuses the search page's `CardImage`. A badge shows copies and limit once a card is in the deck.
- A click stops at the copy limit and never lowers a count already over it. Right-click never opens the browser menu
  on a card.
- Two, three or four columns by available width. Landscape schemes span two columns.
- The images scroll inside the pool, 60 a page. This is an exception to DB-18's no-scrolling rule, for this view only.
- Filters, sorting, undo and the number and +/- keys work as in the list. Tags and details stay in the list view.

## 4. Checks

Typecheck, lint, 812 unit tests, 101 Chrome tests and the live production build pass. Also tried by hand in the
development server at 1440x900 and 375x812.

## 5. Open

Touch devices have no right-click; copies can be removed there from the Deck tab or the list view.
