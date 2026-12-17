# Encounter builder plan

**Status:** E1 and E2 are implemented and verified. Merged to `main` and live, 2026-12-16 (PR 10).

Pick one villain set and any number of modular sets by clicking pills like the homepage's. The result is
one link. Paste it into the play area's **Add cards** box and the whole encounter lands on the table.

## Owner direction, 2026-12-16

- The page looks like the homepage, but clicking a pill selects it instead of opening it.
- One villain set, any number of modular sets.
- The result is a single string or link that the play area importer reads.

## What was checked on 2026-12-16

| Finding | Effect on the plan |
| --- | --- |
| The importer already reads `/cards/si/<id>` links and sorts villains, main schemes and the deck into piles. | The new link reuses that code once per set. |
| One Cerebro query for Rhino, Standard, Bomb Scare and Expert returned all 28 cards: 30 KB, 286 ms. | One request per encounter, not one per set. |
| Cerebro lists 74 villain sets and 153 modular sets. Standard and Expert sets are typed as modular. | Show Standard and Expert sets as their own group. |
| Each villain set carries `Requires`, `Recommends` and `Modulars` (how many to choose). `parseSet` drops them. | Keep them, to fill in required sets and mark the suggested ones. |
| Required sets are used differently. Infinity Gauntlet and Experimental Weapons form their own decks, Dark Beast sets three aside, and Venom's Symbiotic Strength has no separate step. | Keep required sets in separate piles. Merging two piles is one drag; separating shuffled cards is not. |
| Dark Protégé is a "Special Set", but two villains require it. | Required sets can be of any type. |
| Two villain sets are named "Unus" and differ only by required set. | Add the required set's name to duplicate labels. |

## The link

```text
/encounter?sets=<villain>,<modular>,<modular>&aside=<required>,<required>
```

- `sets` holds Cerebro set IDs, villain first. These become the villain, scheme and encounter deck piles.
- `aside` holds the villain's required sets. Each becomes its own pile. It is absent when there are none.
- Opening the link shows the same selection in the builder, so one link serves sharing, bookmarks and the
  importer. There is no separate code format.
- The address bar is the only copy of the selection, as `Results` does for filters. Nothing is stored.
- The builder works out `aside` from the villain. It ignores the value in an opened link.
- A link holds at most 40 sets, which keeps the request address short. The builder says so at the limit.

## The page, `/encounter`

From top to bottom:

1. Header and tool links, with **Encounter builder** added between Deckbuilder and Play area.
2. A summary bar that stays in view: the villain, the chosen sets as removable pills, the required sets, and
   "1 of 2 modular sets". Its buttons are **Copy link**, **Play this encounter** and **Clear**.
3. The homepage's find box.
4. Three pill groups: **Villain**, **Modular sets**, **Standard and Expert**.

How pills behave:

- They are real buttons with `aria-pressed`. A selected pill has a filled accent color and a check mark, so
  color is not the only sign.
- Clicking another villain replaces the first. Clicking the selected villain clears it. Modular choices stay.
- Required sets are selected with the villain and locked, marked "Required".
- Recommended sets are marked and listed first, with a **Use recommended** button. They are never selected
  without a click.
- The modular count is guidance only. It excludes required, Standard and Expert sets, and never blocks.
- Copy and Play need a villain. They stay visible but disabled until one is chosen.

## Build steps

### E1 - The link and the import

- `src/play/encounterLink.ts`: format and parse the link. Accept only valid set IDs, drop repeats, apply the limit.
- `parseImportLink`: recognize `/encounter` as a new `encounter` kind.
- `src/api/collectionQuery.ts`: one query for several official sets, built through `cerebroQuery.ts`.
- `loadImport`: fetch once, then run `cardsFromPage` per set so each set keeps its own printing and copy count.
  Combine `sets` through `buildPiles`, and put each `aside` set in its own piles.
- If a set returns no cards, stop and say so. Do not deal an incomplete encounter.

**Done when:** a hand-written link for Loki imports with one encounter deck and a separate Infinity Gauntlet pile.

### E2 - The builder page

- `CardSet` and `parseSet`: optional required, recommended and modular-count fields, omitted when empty.
- `src/utils/encounter.ts`: pure selection rules (choose a villain, toggle, locked sets, labels, count).
- `src/pages/encounter.tsx` and `src/components/encounter/`: reuse `PillGroup`, `nameMatcher` and the
  homepage's find-box styles. Set names come from `useCatalog`, so the page adds no Cerebro query.
- Treat an empty villain list as unavailable, because a partly failed homepage build supplies one.
- **Play this encounter** encodes the link inside `/play?add=`, because the link contains `&`.
- Update `CONTEXT.md` and the Add cards hint text.

**Done when:** an encounter can be picked, copied, pasted into the play area and reopened in the builder with
the same selection, using a mouse, a keyboard or a phone-sized screen.

## Tests

- Link: round trip, repeats, invalid IDs, over the limit, other sites.
- Import: printed copies across several sets, one encounter deck, separate required piles, one missing set.
- Selection: replacing a villain, a chosen modular that the next villain requires, both Unus sets.
- Browser check: build an encounter, press Play, see the cards. Offline fixtures, as in `e2e/table.e2e.ts`.
- Then the full `AGENTS.md` sequence: typecheck, lint, test, build.

## Limits of this version

- One villain set means the Wrecking Crew scenario cannot be one link. Its four villains are separate sets, and
  Cerebro lists no link between them. The existing set links still work for it.
- All villain stages are imported, as today. The player removes the ones they do not need.
- The builder does not perform scenario setup text.
- Left out: community sets, campaign and leader sets, random encounters, and saved encounters.
