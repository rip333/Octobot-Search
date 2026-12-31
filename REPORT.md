# Slice completion report

## 1. Slice, date, and status

Deck panel as card images (2026-12-27) and the optional Villain style and release order sorting (2026-12-28), by Claude, at Rip's request.
**Implemented, checked and committed locally on branch `feat/deck-links`, together with that branch's deck-link work.
Not pushed or deployed.** Rip owns visual acceptance. The previous report (image view) is in git history.

## 2. Requested outcome

The hero kit, identity card and nemesis set easily visible in the right panel while building. Card images only there,
no list rows, stacked to show multiple copies.

Then: a Marathon-inspired style for the whole site, turned on by a simple switch in the footer.

## 3. What changed

- The Deck tab shows chosen cards in groups on its left and the hero's cards on its right: identity (both sides), kit,
  extra deck if any, nemesis set, obligation. The Hero kit tab is gone.
- `CardStack.tsx` draws one image per copy, up to four, with a count. Click adds, right-click or the − button removes.
  The − button always shows on touch screens. The hero's cards cannot be changed.
- The mouse or keyboard shows the full card beside the panel, over the pool.
- The fitted layout is two equal columns. The two halves of the deck panel scroll separately, replacing its pages.
  This extends the exception to DB-18's no-scrolling rule.
- Player side schemes, in the pool and the deck, are the size of the other cards turned sideways. They were twice the area.
- Tags and card details now open only from the pool's List view.

### Villain style

- The footer toggle picks **Hero** (the standard look) or **Villain** (black and lime, inspired by Marathon). The code still calls it `marathon`.
- `src/marathon.css` gives the existing color and corner tokens other values; `StyleSwitch` in the footer turns it on.
  On by default. A choice of Hero is remembered in `octobot-style` and restored before the first paint.
- The fitted deckbuilder used to hide its footer. It now keeps the switch, at the top right.
- Fixed colors and corners in the deckbuilder, play area, filters and browse pages became tokens with the same values.
- Fonts, both SIL OFL 1.1, from the Fontsource npm packages, licenses beside them in `src/fonts`: DM Mono for buttons,
  pills and tool links, Unbounded for headings. Rip approved Bounded; no official source for it was found, so its parent
  Unbounded stands in. Manrope stays for reading text.
- `/rip` keeps its own design. Card art, aspect colors, card backs and counters are the same in both styles.
- The chosen hero's second name was hard to read on its highlight in both styles; fixed.

### Release order

- "Oldest release" and "Newest release" in the deckbuilder pool and on search, set, pack and category pages. Products follow
  the number that opens an official card ID; cards inside a product keep their printed order.
- "Oldest release" replaces the label "Card ID", which was the same order. Links with `sort=id` still work.
- The Kree Fanatic promo (number 00) has no place in that order, so it comes last both ways. Community cards have no
  release data and keep their own number order.

### Villain artwork

- OCT-ART-01: the racing livery from `Octobot-Livery-2026-12-28` sits in the footer, beside the Hero and Villain switch. Rip
  moved it there from the top of the homepage. The play area, `/rip` and the deckbuilder on a wide window leave it out.
- "Octobot" is written small under the homepage octopus, whose art has no name in it. Every other logo already has one.
- Rip's octopus GIF is the homepage logo, saved as an animated WebP, with a still for reduced motion. And Rip's octopus and OCTOBOT image replaces the wordmark on phones and every
  other page. Both are cropped inside their frames so they read at 168 pixels wide. `/rip` keeps the original wordmark.
- Hero never fetches any of it. The small icons are the originals in both styles. Rip's visual acceptance is open.

### Browse and set pages

- The "Jump to group" links are out of sight, still there for screen readers, and show over the page while the keyboard is on one.
- Search, set, pack and category pages show four cards across on a wide window, not three. Phones keep two.
- "Previous: ..." and "Next: ..." are written out and come above the page's name.
- Villain style's label font now reaches fields, labels, counts, the footer, card facts and the Analysis and Export panels.
  Sentences, rules and flavor text stay in Manrope.

- The deckbuilder's "Saved filters" and "Shortcuts" panels opened partly off the screen when their row wrapped. Fixed.
- "Recently viewed" is off the homepage. The component, its tests and the list itself stay for a later feature.
- Rip reported that set links stall after a deployment until opened in a new tab. Not reproduced: cached, uncached and
  outdated pages all opened, on the live site and across a simulated deployment. As a guard, a click that has not opened its
  page in two seconds now loads the address in full (`src/utils/slowNavigation.ts`).

### Card pages

- One font per job: the heading font for the card's name only, Manrope for what the card says (second name, rules, flavor),
  and the label font for its facts and controls. No line mixes two, and flavor text is no longer slanted.
- Rules come first. Classification, type, set, pack, traits and pack number are one list of names and values.

### Motion

- Cards rise into search and set pages and lift under the mouse. Deck stacks fan, new copies slide out, and buttons press in.
- Villain style moves in hard steps, draws its lime line across the page and wipes page titles in.
- All of it is CSS and is off for anyone whose device asks for reduced motion. Cards in the play area do not move by themselves.

### Code cleanup

- No change in behavior is intended. `PlayArea.tsx` went from 878 to 788 lines and `Deckbuilder.tsx` from 525 to 365; `CONTEXT.md` lists the new parts.
- The filter panel, the "Find a set" box, the pile order and the hidden-text style each exist once. Unused code is gone, `src/deck/storage.ts` included.
- New unit tests cover the play area's keys and the filter panel.

### Card page icons and trait links (2026-12-29, Claude, uncommitted on `feat/card-motion`)

- `{i}` (per player) drew a paintbrush and `{y}` (amplify) drew a plain "y": the icon font keeps those pictures at `v` and `f`.
  `CardRulesText.tsx` now translates the two letters.
- Traits on official cards link to `/search` with the trait as the search text and as the filter. Unofficial cards keep plain
  text, as search is official only. All 234 official traits were checked against live Cerebro on 2026-12-29: no card is missed.
- Checks: typecheck, lint, 886 unit tests, 126 Chrome tests and the live build passed. Rip's visual acceptance is open.

## 4. Checks

Typecheck, lint, 882 unit tests, 123 Chrome tests and the live production build pass. The deck panel was looked at by hand
at 1280x720, 1440x900 and 1920x1080, the Villain style on every page type at 1160 to 1280 wide and on a 375 pixel phone.
One touch test, dragging a counter onto the play area, fails about 1 run in 80 even with motion off.
The ponytail-review of the branch found nothing that must be fixed. Not done: 404/500 pages by eye, any browser other than Chrome.

## 5. Open

- Under 1200 pixels wide the hero's cards come below the chosen ones.
- The third, fold-out side of Ant-Man, Wasp and Angel is not shown with their identity.
