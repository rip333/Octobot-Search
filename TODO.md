# Octobot Search TODO

**Verified locally · 2026-12-21 · Codex** — All five retest fixes passed in the uncommitted tree on 5f2cf8d. Typecheck, lint, 834 unit tests and 101 repository Chrome tests plus six independent checks passed. No remaining blocker found in the reviewed behavior. Live build unverified by Codex due to Windows junction restrictions and Cerebro DNS. See PR16-verified-local.md beside START-HERE.md. Rip decides visual acceptance, commit, push and merge. This supersedes prior retest status.

**2026-12-21 · Codex retest · Needs changes** — Local tree on 5f2cf8d. Original failures passed. All 832 unit tests and 98 existing Chrome fixture tests passed individually. Three new checks failed. Next fix invisible selection after paging and clipped saved filters. Reset discarded samples permanently on pile changes. Live build blocked by junction permissions and Cerebro DNS. See PR16-retest-2026-12-21.md and PR16-followup.e2e.ts beside START-HERE.md. Claude implements, Codex verifies, Rip decides on merge.

**2026-12-21 · Claude · Retest fixes implemented, in PR 16** — All three new failures are fixed and have regression tests. Local checks and the live build pass. See REPORT.md. Next: Codex retest. Rip then asked for both Should fix items, also implemented:

- [x] Page Down in a deck grouped by trait, tag or resource jumped back when the next page starts with a card already shown in an earlier group.
- [x] Saving a 51st filter dropped the oldest one without saying so (`src/deck/presets.ts`).

**2026-12-21 · Decided by Rip · Implemented by Claude, in PR 16** — No aspect selection at the top, and no eligibility warnings or checks. This supersedes the Eligible / All cards scope, the "Not allowed" labels and the hero aspect rules in DB-03, and the aspect parts of DB-02 and DB-16. Deck size and copy limits stay. See REPORT.md section 3c.

**2026-12-21 · Decided by Rip · Implemented by Claude, in PR 16** — No Decks tab and no Maybe tab: the tool builds one deck for now. This removes DB-07 (maybe board) and DB-10 to DB-12 (deck library, snapshots, comparison). A Clear deck button, undoable, replaces New deck. Decks already stored in a browser are kept, not shown. See REPORT.md section 3e.

## PR 16 follow-up · 2026-12-20 · Needs changes

**Status 2026-12-21: the three fixes and DB-16 to DB-18 are implemented by Claude, in PR 16.** Local checks pass; see REPORT.md. Waiting for Codex retest and Rip's visual acceptance.

Supersedes the original DB-02 inspector and scrolling plan. Keep DB-01 through DB-15 as history. Review baseline 5f2cf8d, branch feat/desktop-deckbuilder. Rip requested desktop only. Claude owns implementation and Codex retests. No approval to merge, publish, push or deploy from this handoff.

### Must fix · Reproduced by Codex

Start with the three failing tests supplied in the shared handoff folder. Run them from src/review.test.tsx in an isolated copy with `npm test -- src/review.test.tsx`. Move cases into the owning suites with the fixes. Verify each fails for the stated reason on the baseline.

1. **Protect stored data before autosave.** src/deck/library.ts:58,115 and src/components/deckbuilder/Deckbuilder.tsx:194. A v1 library holding an unsupported v2 nested deck with two copies of 01087 was immediately rewritten as an empty v1 deck on mount. Validate nested drafts, snapshots and legacy payloads before enabling writes. Preserve original bytes on lossy reads, give a recovery notice and disable stale Play. Test one bad item among healthy siblings and migration twice.
2. **Enforce immutable hero kits.** Deckbuilder.tsx:350,368 and Inspector.tsx:82. Pin Spider-Man's Backflip, switch to Wolverine and choose two copies in the old preview. The saved Wolverine deck now contains 01003 twice. Clear transient selection on hero changes, including undo. Enforce DECK_POOL membership at the edit and candidate boundaries independently of preview state. Keep legal hero exceptions and intentional off-aspect drafting. Test exports and Play as well as stored counts.
3. **Invalidate stale hands.** HandTester.tsx:42 and Deckbuilder.tsx:508. Draw using Spider-Man, switch to Wolverine and the old hand survives without warning because both piles have equal length. Reset sample, chosen discards and invalid targets when physical card composition changes. Cover equal-size swaps, hero changes, undo and unavailable odds targets. Do not redraw on unrelated tag or filter edits.

### Decided by Rip · Desktop revisions

**DB-16 · Full-page hero selection.** A fresh deck opens a dedicated full-page hero chooser. Saved decks resume directly. Change hero reopens the chooser with Cancel and preserves the original draft until selection. Show a square to the left of every hero name and alter ego. Use the actual hero side, crop from the upper half of the card, then center-crop that region to a 1:1 square. For 710×1030 portrait art the source square is 515×515 starting near x=98, y=0. Never stretch. Allow per-identity focal offsets within that band. Check both Spider-Men, both Black Panthers, a multi-form identity and failed art. Search both names. Proposed compact multicolumn grid, keyboard selection and paging when needed. Preserve aspect rules, candidates and history on return.

**DB-17 · Two columns, image-only previews.** Remove the permanent center column, both inspector dividers and the duplicate rules and metadata block. Reclaim its 25% width for results and deck. Mouseover displays only the full, readable card face, respects orientation and stays within the viewport clear of the active row and quantity buttons. Dismiss on exit, filtering, page or hero change. Retain equivalent keyboard previews. No empty placeholder or reserved preview space. Move tags, Maybe transfers and Details into compact row actions before removing Inspector. Keep text search, printed costs, icons, artwork and aspect accents. No guessed set colors.

**DB-18 · Fit without scrolling.** Deckbuilder.module.css:326 gives the columns almost a full viewport below an existing header. Size the shell to the remaining viewport. Keep hero, count, undo, Play and key filters visible. Proposed behavior for overflow is measured page sizes with range, previous/next and keyboard navigation. Apply to hero grid, pool and long deck groups. Use compact tabs for secondary tools. Avoid hidden or clipped controls. Verify 1280×720, 1440×900 and 1920×1080 with full catalog, 50-card deck, long names, warnings, expanded kit, saved decks and hand view. Check document height, no required internal scrolling, access to last item, stable focus after edits, hover near edges and no overfetch. Include screenshots with and without preview.

Run focused checks, then RUNNING.md in full including Chrome fixtures before the final live build. Replace REPORT.md with exact evidence on completion. Stop for Codex verification. Rip owns visual acceptance.

### Codex verification · 2026-12-20

Open PR 16 head matched 5f2cf8d, base a8240fb. Reviewed in a clean archive outside the original checkout. git diff --check passed. Focused src/deck 131/131, typecheck and lint passed. Default npm test had four 10-second hook timeouts. npm test -- --hookTimeout=30000 --maxWorkers=2 passed 807/807. The separate three-test reproduction failed all three expected assertions twice. Prior review fixes rechecked for snapshot retention and stats cleanup. Reviewed Claude's 1440 and 1920 desktop screenshots.

Windows denied Turbopack junction creation in the standard fixture and live builds. With a temporary Webpack fixture config and ports 3237/3238, Chrome reported 95 individual passes including lazy art. Runner teardown stalled. No successful standard production build claimed. No code changes in the checkout. Pending documentation patch applies from the Search root, with git -c core.autocrlf=false apply --check before applying. Preserve concurrent changes.

## Desktop deckbuilder · 2026-12-20

**Status 2026-12-20: DB-01 through DB-15 implemented by Claude in one PR (branch `feat/desktop-deckbuilder`), at Rip's direction to finish every slice and open a single PR.** Local checks pass; see REPORT.md. Not yet verified by Codex, not merged, not deployed. The slice notes below are kept as the specification Codex verifies against.

### Claude pickup

Work at `E:\Development\Github Repos\Octobot\Octobot-Search`. Read REPORT.md first (the Dec 16 integration is earlier work), git status and history, parent and repo AGENTS.md, this section, CONTEXT.md, RUNNING.md, the relevant installed Next.js guide, and the closest tests. See `obsidian/Octobot-Search/Executive/Desktop deckbuilder.md` for rationale. Check actual source against baseline 4164891. Preserve dirty work. One writer, one named slice per handoff. Start DB-01. Inspect existing artwork, token sources and print IDs, add fixtures, implement only its visual vocabulary and existing-row integration, check it, then stop. No layout rewrite in DB-01.

Rip wants desktop speed and recognizable Champions art, colors and symbols throughout. Keep the navy theme, compact controls, existing responsive fallback and keyboard behavior. Mobile redesign and dedicated accessibility work are deferred. Keep hero rules in src/deck/deck.ts, official data only, HTTP under src/api, stable card and printing IDs, browser-only drafts and existing export semantics. No analytics, cloud sync, new dependencies, campaign assets, unrelated refactors or global search changes. Keep the large catalog scoped to the existing dynamic boundary. No staging, committing, pushing, deploying or editing vaults.

### P0 · Recognize, compare and edit cards

**DB-01 · Printed visual cues.** Reuse CARD_CLASSIFICATIONS in src/utils/cardVocabulary.ts (map catalog 'Pool to Pool), CardRulesText, ChampionsIcons.ttf and officialImageSource as used by HoverCard. Add small lazy artwork crops to visible pool and deck rows, identity art from the hero in setAside, aspect accents on controls and rows, printed cost and repeated p/m/e/w icons in printed order. Keep names and subtitles. Distinguish zero, absent cost and confirmed variable cost. Reserve dimensions and fall back to text when images fail. Never fetch per-row metadata or load the whole image catalog.

Use set marks and colors only when keyed to a verified set or printing. Check existing local assets and record provenance. CatalogCard.set is null for DECK_POOL. A verified product name from the existing MarvelCDB pack lookup is a pack label, not a set. For missing colors, use neutral labeled marks or omit unknowns. If no mapping exists, include a tested optional mapping seam and report the coverage gap. Do not guess from card names or reprint IDs. Apply the same treatment in later slices. Check all six player colors, hero kit, multi-resource card, same-title variants, null set, reprint and broken image. Capture before/after at 1440×900 and 1920×1080. Check image requests before and after scrolling.

**DB-02 · Desktop workspace.** Build on DB-01 in Deckbuilder.tsx, CardPool.tsx, HoverCard.tsx and Deckbuilder.module.css. Compact hero/aspects, save state, count, warnings and Play stay visible. Start near 45/25/30 browser/inspector/deck, use minimum widths, resize/reset dividers and remember valid preferences. Collapse inspector first on narrower desktop. Keep existing small-screen behavior. Independent scroll, sticky search and deck totals. Show full uncropped image, rules via CardRulesText, traits and verified product details in inspector. Hover or focus previews, click pins, Escape unpins. Clear stale selections on filter changes. Move export into a disclosure without changing formats. Check 1280, 1440 and 1920 widths, long names, delayed images, no overlay obscuring adjacent rows, and aim for 15 visible results at 1080p.

**DB-03 · Eligibility and quantities.** Separate deck aspects from Eligible / All cards scope. Aspect filters narrow the chosen scope. In deck / Outside deck are independent membership filters on selectable cards. Default Eligible uses isAllowed, preserve hero exceptions and aggregate validation. Annotate an incompatible card before addition in All and after addition in Deck. Never silently remove cards or prohibit the existing draft/export workflow. Use one quantity control in both lists, 0 through copyLimit, compact toggle for one and stepper for unusual limits. Never edit fixed kits. Test Wolverine/Aggression + Agent Coulson, Cyclops X-Men ally, Cable, Gamora quota, Spider-Woman balance and Warlock singleton. Preserve scroll and query after changes.

### P1 · Shorten the edit loop

**DB-04 · Sorting and query syntax.** Extend src/deck/poolFilter.ts locally with pure parsing and tests. Preserve existing plain search and relevance. Support t:ally, c<=2, r:physical, a:basic, trait:x-men, text:"draw 1 card", in:deck and leading negation. Combine terms by AND and values within one chip group by OR. Keep eligibility explicit. Show invalid operator hints without dropping ordinary punctuation. Add stable sort by name, type, cost, aspect, resource and copies, then name and ID. Sort before paging. Reset filters in one action. Check null costs, quote errors, duplicate titles, page boundaries and mixed queries.

**DB-05 · History and shortcuts.** Centralize reversible draft edits. One quantity change or hero/aspect change is one undo step. Clear redo on divergent edits. Keep filters, focus and scroll independent. Slash focuses search, arrows move selection, 0–3 set legal counts, +/- adjust, Space pins, Escape dismisses, Ctrl+Z and Ctrl+Shift+Z undo/redo. Ignore editable targets, composition and conflicting modifiers. Never override browser text undo. Check list end, filtered-out selection, copy limits and key repeat. Test search → add three → change to one → undo → redo in both lists.

**DB-06 · Reusable filters.** Name, save, recall and delete local query/chip/sort presets. Keep deck contents and hero selection untouched. Show a compact shortcut legend. Validate restored values and recompute against current hero, including an empty result. Test reload, duplicate name handling, invalid storage and a browser refusing writes. Store no query telemetry.

### P2 · Tune a deck

**DB-07 · Maybe board.** Add a separate local candidate list by stable card ID with quantities. M toggles candidacy on the selected row without changing deck count. Explicit move transfers copies atomically, respecting limits and retaining any remainder. Undo restores both sides. Keep candidates and their art out of deck totals, validation, export and Play. Test reload, start over, limit overflow and a move followed by undo. Keep draft metadata separate from Deck v1.

**DB-08 · Grouping and tags.** Default type, then cost, aspect, resource, trait or user tag. Show group counts, collapsible headings, printed glyphs and colored chips. Keep fixed kit distinct. Multi-membership views may repeat rows, never inflate deck totals. Assign and remove local tags by ID. Test repeated icons, two traits, untagged cards, reload and synchronized quantities across groups.

**DB-09 · Live analysis.** Extract existing stats into Deck / Analysis views. Count weighted copies by cost, resource, type, aspect and trait. Show average printed numeric cost with its denominator, and separate unknown costs. Toggle kit included vs selected only. Explain differences from deck-size validation, particularly special kits. Use matching aspect accents and resource symbols. Check empty, all-null, double-resource, repeated trait and special-kit fixtures against hand counts. Defer draws to P4.

### P3 · Keep and compare local versions

**DB-10 · Safe local library storage.** Inspect src/deck/storage.ts, src/utils/browserStorage.ts and src/play/loadImport.ts together. Introduce versioned local records with stable IDs, active pointer, draft, candidates and tags. Preserve octobot-deck until a validated migration succeeds. Make migration idempotent. Keep loadDeck returning the active plain Deck for Play. Avoid overwriting unreadable data on mount. Test populated v1, repeated load, corrupt or newer version, quota failure, stale tab and Play import. Keep an unsaved warning and prevent playing a stale draft.

**DB-11 · Library controls.** Name, create, rename, duplicate and switch decks. Show hero art, aspect badges, count and last change. Replace destructive New deck behavior with a separate draft. Deep-copy candidates and tags, isolate undo per deck and never write another draft during switching. Check identical names, rapid switching, reload and failed saves. No account or server.

**DB-12 · Snapshots and comparison.** Save immutable named snapshots and compare two versions by canonical ID. Show added/removed copy deltas with art, hero/aspect changes, cost and resource deltas with the same denominators as Analysis. Distinguish kit changes. Restore as a new draft. Test same-title cards, one-to-three copies, changed hero, unchanged decks and snapshot isolation.

### P4 · Test an opening hand

**DB-13 · Draw model and evidence.** Inspect play import, startsAside, hero kit, extra deck, Setup, Permanent and identity data. Reuse existing placement logic. Document available hand-size and setup evidence before assuming any default. Implement a pure physical-copy draw pile with injectable shuffle. Permit manual hand size and explicitly labeled generic simulations when hero automation lacks evidence. Do not invent hero-specific rules. Test copy conservation, separate piles, tiny decks, special kits and deterministic draws.

**DB-14 · Hand tester and Play.** Show full card faces, select discards, replace from the remaining pile before returning discards, allow one mulligan per sample, reset and redraw. Explain assumptions and insufficient cards. Never mutate the saved deck or current play table during sampling. Keep the existing explicit Play action and verify it imports the intended active deck. Test no immediate redraw of the same physical copy, duplicates, reset, deck switch and unchanged exports.

**DB-15 · Opening odds.** Let players select a card or group and show probability of at least one hit before a mulligan, using the same eligible physical pile and hand size. Compute exact sampling without replacement. Show N, hits and draw count beside the result. Count overlapping matches once per physical copy. Test 2 hits among 5 drawing 2 gives 70%, zero hits, all hits and impossible draws. No implied post-mulligan or special-setup guarantees.

### Completion gate for every slice

1. Claude records baseline HEAD and dirty paths. Write a failing regression case for each bug before fixing. Run focused Vitest tests first, e.g. `npx vitest run src/deck/deck.test.ts src/deck/poolFilter.test.ts`, plus changed suites. Add browser coverage in e2e/deckbuilder.e2e.ts or the relevant Play tests. Keep existing phone and accessibility checks passing.
2. Follow RUNNING.md sequentially. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, then `npm run build` and `git diff --check`. E2E uses Chrome and fixture builds on ports 3217/3218. Final build needs live Cerebro. Record a blocked build separately. Run `npm audit --omit=dev --audit-level=info` for dependency/security work.
3. Compare against the named scope and owning docs. On completed verification replace REPORT.md with ID, baseline, files, before/after, tests and exact totals, proof paths, limitations and next proposed ID. For a blocker report it directly and preserve the prior completed report. Stop after one slice.
4. Codex independently checks report ID and diff including untracked work, reruns focused and full checks, exercises desktop states and compares visual proof. Record Verified, Needs changes or Blocked with date, evidence and next action in TODO and the Search vault. No automatic advancement on Claude's report. Before offering merge review the full branch diff with ponytail-review and recheck previous findings. Rip decides visual acceptance and publication.

---

## Outcome

Improve official-card search quality and close the two small regressions identified in the 2026-08-17
assessment before adopting another framework, index, database, or hosted search service.

The implementation agent must work on exactly one named slice at a time and stop at that slice's
boundary. Priority and rationale live in `obsidian/Octobot-Search/`; this file is the executable
contract.

## Established direction

- Keep the Next.js Pages Router and the existing official-Cerebro-only search boundary.
- Use the current Cerebro result set first: add a pure, deterministic relevance scorer before changing
  dependencies or the data pipeline.
- Remove residual Tailwind usage and configuration; use CSS Modules instead of upgrading Tailwind.
- Do not add Algolia, Meilisearch, Typesense, Elasticsearch, a database-backed search service, or a
  client-side index in the current phase.
- Consider a lean, validated MiniSearch index only after privacy-safe outcome data demonstrates that
  typo tolerance or autocomplete is worth its bundle and maintenance cost.
- Keep search text, full search URLs, and secrets out of logs and analytics.
- Preserve all repository invariants in `AGENTS.md`, especially validated route parameters, centralized
  external HTTP, typed upstream failures, last-good ISR behavior, accessibility, and pure transforms.

## Reconciled evidence

- [x] **P0 - Restore Classification and Type routes.** Commit `6dc4e04` added `cl` and `type` to the
  strict route allowlist, validates values through `src/utils/cardVocabulary.ts`, maps them to the
  Cerebro `classification` and `cardType` fields, and added route/page regressions. Independent focused
  verification on 2026-08-17: `npx vitest run src/api/routeParams.test.ts
  src/__tests__/pages/cards.getStaticProps.test.ts` passed 2 files / 51 tests. Do not rewrite this seam
  unless a current reproduction fails. The owner's live Cerebro counts (123 Aggression cards and 328
  allies) are dated external observations, not fixed test expectations.
- [x] **P0 - Remove inert Tailwind remnants.** `src/globals.css` has no Tailwind layers, while
  `src/pages/search.tsx` still has four utility-class sites and `src/pages/_app.tsx` has one. Tailwind
  remains in PostCSS/configuration and `devDependencies` even though those selectors are not generated.
- [x] **P1 - Relevance is the default search ordering.** Previously search reversed Cerebro's result, then
  `filterAndSortCards` applies the default card-ID sort. Browse routes should retain their current
  deterministic ID default.

## Active slice - P0 residual Tailwind removal

### Outcome

Every currently intended search status, fallback, and error style is emitted by CSS Modules, the local
Manrope font remains active through `next/font`, and Tailwind is absent from source configuration and
dependencies.

### Affected seams

- `src/pages/search.tsx` and a new adjacent CSS Module
- `src/pages/_app.tsx`
- `postcss.config.js`, `tailwind.config.ts`, `package.json`, and `package-lock.json`
- focused search-page tests plus a small repository styling-contract regression
- `CONTEXT.md` and any closest owning documentation that still claims Tailwind is active

### Non-negotiable rules

- Preserve the current visual intent and semantic roles for idle, fallback, and error states; this is
  not a redesign.
- Keep `manrope.variable` and `manrope.className`; remove only the inert `font-sans` utility.
- Do not introduce global selectors for page-specific states or another styling dependency.
- Add a red-capable regression that would fail if raw Tailwind utility strings, the Tailwind PostCSS
  plugin, its config, or its dependency returned.
- Preserve the already repaired `cl` and `type` route behavior and its strict vocabulary allowlists.

### Ordered work

- [x] Read the current search-page tests, CSS Modules, PostCSS configuration, and the relevant Next.js
  16 guides under `node_modules/next/dist/docs/` before editing.
- [x] Run the two focused route suites named under Reconciled evidence. If they fail, stop and report the
  contradiction instead of folding an unplanned route repair into this styling slice.
- [x] Move the four search-page utility-class groups into a page-local CSS Module and apply named module
  classes to the idle, partial-match, and error UI.
- [x] Remove the `_app.tsx` `font-sans` class while retaining both `next/font` classes.
- [x] Remove Tailwind from PostCSS, delete `tailwind.config.ts`, uninstall `tailwindcss`, and refresh the
  lockfile. Retain PostCSS/autoprefixer only if the current Next.js configuration still uses them.
- [x] Add focused regressions for the styled search states and a repository-level guard for the
  no-Tailwind contract.
- [x] Update `CONTEXT.md` from "Tailwind CSS plus CSS Modules" to the verified post-change styling
  contract.
- [x] Run focused tests first, then `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and
  `npm audit --omit=dev --audit-level=info`; record exact results and any live-Cerebro boundary.
- [x] Replace `REPORT.md` with the completed slice report only after reviewing the diff against this
  contract and `AGENTS.md`.

### Completion criteria

- Search idle, fallback, error, and retry states retain their intended styling and accessible roles.
- No application source contains residual Tailwind utility strings; no Tailwind config, PostCSS plugin,
  package entry, or lockfile package remains.
- The Manrope local font still applies without a Google Fonts network dependency.
- Route focused tests and all canonical completion checks have exact reported results.

### Stop boundary

Do not add relevance ranking, snippets, URL-synchronized filters, Playwright, security headers, a new
loader, general dependency upgrades, native `fetch`, analytics events, or a search index in this slice.

## Queued roadmap

Promote only one item below into a new self-contained active slice after the current slice is completed
and reconciled.

### P1.1 - Default search relevance

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).
`src/utils/searchRelevance.ts`.

- Add a pure scorer over the cards already returned by Cerebro; do not change query matching or add a
  dependency.
- Rank normalized exact full-name matches first, then name-prefix/name matches, subname matches, trait
  matches, and rules-text matches. Within a tier, prefer greater query-token coverage and use card ID as
  the final deterministic tie-break.
- Add a `Relevance` option that is the default only for `/search`; preserve ID as the default on browse
  routes and preserve every explicit user sort.
- Keep ranking and filtering immutable. Add table-driven regressions for exact names, prefixes,
  subnames, traits, rules text, multi-token fallback results, ties, and non-mutation.
- Verify representative cases such as `spidr man` and `energy barrier` with fixtures; do not freeze live
  result counts into tests.

### P1.2 - Bound search input

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).
`src/utils/searchText.ts`, using the proposed 200-character and 12-term limits. Quoted whitespace, which
previously requested every official card, is now treated as blank.

- Reject oversized input before an upstream request and show an actionable, accessible message.
- Centralize the character and token limits beside tokenization so the UI and query builder cannot
  disagree; cover quoted tokens, Unicode, whitespace-only input, and direct pathological URLs.
- Proposed policy to settle when this slice is promoted: 200 Unicode characters and 12 non-empty
  tokens. Do not silently truncate because that changes user intent.

### P1.3 - Explain why a result matched

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).

- Reuse scorer metadata to show one short, plain-text matched excerpt from the highest-priority matching
  field, centered around the first match and bounded in length.
- Prefer a concise match label when an exact name needs no excerpt. Never render upstream rules as raw
  HTML.
- Preserve the image grid's responsive behavior, stable card identity, accessible link naming, and
  keyboard behavior; test selection, clipping, escaping, and missing fields.

### P1.4 - Put sort and filters in the URL

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).
Keys: `sort`, `in`, `kind`, `trait`; see `src/utils/filterQuery.ts`.

- Define one canonical, compact query-string schema for sort, classifications, types, and traits on
  result routes. Keep the existing `query` search-text key.
- Initialize UI state from validated URL values, update it with shallow routing, support back/forward,
  omit defaults, ignore unknown values, and keep shared URLs deterministic.
- Preserve the exclusive synthetic `Player` classification contract and any-within/all-across filter
  semantics. Add router-level regressions for round trips and malformed URLs.

### P1.5 - Add a tiny browser regression suite

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).
`npm run test:e2e`. Screenshot baselines were left out because they differ between Windows and Linux CI.

- Add Playwright only for gaps jsdom cannot cover: homepage Classification/Type navigation, responsive
  wrapping/no horizontal overflow at 320 px and 375 px, keyboard focus visibility, and a small Axe scan.
- Make fixtures deterministic and avoid live Cerebro/Merlin dependence in browser assertions.
- Keep screenshot coverage to a few stable layouts and document intentional snapshot updates. Do not
  turn this into broad cross-browser duplication of Vitest behavior.

### P1.6 - Privacy-safe search outcome measurement

**Status:** Declined for now by the owner, 2026-12-16. Search logging was also tabled on 2026-09-11.

- Measure only outcome categories: strict versus fallback, empty, latency bucket, and result-count
  bucket. Never record search text, token content, or full URLs.
- Vercel Hobby was verified on 2026-09-11 and does not support custom events. Before implementation,
  obtain an owner decision on the proposed privacy-restricted PostHog proof in
  `obsidian/Octobot-Search/Decisions/Hosting and telemetry strategy.md`.
- If selected, first prove the integration outside production with autocapture, session replay, person
  profiles, and user identification disabled. Inspect emitted payloads and verify that no query text,
  token content, full URL, card text, IP-derived property, or stable user identifier is sent.
- Verify dashboard aggregation and read-only API/export access for daily reporting before production use.
- Use the resulting evidence to decide whether typo tolerance/autocomplete should advance.

### P1.7 - Baseline response security headers

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6).

- Add `nosniff`, a conservative Referrer Policy, a minimal Permissions Policy, and framing protection
  through `next.config.js`, following the installed Next.js 16 documentation.
- Add configuration tests and verify headers against the built local server. Do not introduce a broad
  Content Security Policy without separately inventorying every required source.

### P2 - Product expansion

**Decided by the owner, 2026-12-16:** quick tabletop lookup comes first.

- [x] Searchable collection lists and recently viewed cards (2026-12-16).
- [ ] Local-only favorites.
- Official-quality detail pages for unofficial/Merlin cards, including safely tokenized/formatted rules
  text and stable front/back identity.
- Replace the one-use `react-spinners` dependency with an accessible CSS loader.
- Run a controlled TypeScript 5.9 and Vercel-package refresh. Do not jump to TypeScript 7 or ESLint 10
  until the installed Next.js release explicitly supports the combination.


### P3 - Conditional local index

- Only if measurement shows a real typo-tolerance/autocomplete need, evaluate MiniSearch against the
  validated official corpus.
- Generate a lean index containing only consumed searchable fields, validate it during generation, load
  it lazily, and prefer a worker so parsing/index work does not block the main thread.
- Do not ship the full Cerebro response on initial load. Record bundle, index, latency, and relevance
  measurements before adoption.

## Queued design exploration - two parallel UI redesigns

**Status:** The owner chose a mix on 2026-12-16 and it is implemented: A's design, plus B's set and pack names,
previous and next links, and no bulk prefetching. Merged to `main` and live, 2026-12-16 (PR 6).
The prototypes remain in `../redesign-attempts/`.
Priority relative to the remaining search-quality roadmap is unassigned. Keep the current active
slice unchanged. This is one bounded exploration slice with two isolated agent attempts, followed by
owner review before integrating a chosen design.

### Intended outcome and established direction

Produce two distinct, reviewable UI designs for a Marvel Champions card search and full game-content
browser. Search and browsing packs, heroes, villains, and related sets are both primary experiences.
"Full collection" means the game's content catalog, not a new personal ownership tracker.

The owner prefers the existing pillbox layout because it is easy to understand and scan. Preserve
compact, labeled, wrapping pill links as the core browsing pattern in both designs. Prefer CSS Modules
and shared CSS variables; modest page/component restructuring is allowed when it improves navigation,
grouping, or responsiveness. Keep card art readable and let the catalog, rather than decoration,
dominate the experience.

### Affected seams

- Homepage and `src/components/browse/`, card-set/pack lists, header/search navigation.
- Search and collection result pages, shared filters/sort controls, and card detail presentation.
- Existing CSS Modules and global design tokens; routing and upstream-data behavior remain governed
  by `AGENTS.md` and `CONTEXT.md`.

### Ordered work

- [x] Inspect the current UI and confirm what existing pack/set categories and routes actually expose.
  Read `AGENTS.md`, `CONTEXT.md`, `RUNNING.md`, relevant tests, and installed Next.js guides before code.
- [x] Prepare one shared brief and common representative fixtures/viewports for both agents. Cover
  homepage browsing, search results, a hero/villain/pack collection, and card detail; include long names,
  dense lists, empty results, and unavailable/error states.
- [x] Launch exactly two redesign agents in parallel with isolated working directories based on the
  same baseline. Never let them edit the same application files or overwrite unrelated dirty work.
  Both follow the shared brief and independently choose their design approach. Suggested distinct
  directions are **A: CSS-first refinement of the current pillbox layout** and **B: reorganized catalog
  navigation using grouped pillboxes**; these directions are Proposed, not owner-selected designs.
- [x] Have each agent produce a runnable local prototype, desktop/mobile screenshots of the same
  flows, and a short explanation of navigation choices, structural changes, and tradeoffs. Each agent
  writes its report inside its own attempt directory; do not race to replace canonical `REPORT.md`.
- [x] Review both designs side by side with the owner. Record the selected design or requested hybrid
  as a new decision, then create a separate bounded integration slice. Stop before adopting either
  design into the main application.

### Verification and review criteria

- Pillboxes remain the main browse interaction: readable labels, clear groups, visible active states,
  predictable wrapping, and real links with meaningful accessible names.
- A user can search for a card or browse from packs/heroes/villains to a collection and card detail
  without losing orientation. Any unavailable category/data is disclosed rather than fabricated.
- Verify keyboard navigation, visible focus, contrast, and no horizontal overflow at 320 px and
  375 px, plus a desktop view. Preserve filter/sort semantics, stable card/printing identity, and
  existing loading, empty, retry, and failure distinctions.
- Each code prototype runs focused checks plus `npm run typecheck`, `npm run lint`, `npm test`, and
  `npm run build` in its isolated workspace. Record exact results and the live-Cerebro build boundary;
  automated passes do not replace visual review or owner acceptance.
- Completion means two comparable local prototypes and review evidence are ready for the owner;
  neither a generated screenshot alone nor an untested CSS proposal completes this slice.

### Stop boundary

No new styling framework, search service/index, data pipeline, personal collection tracking, deckbuilder,
or restoration of Creator Drive Libraries. No framework/router migration, production changes,
deployment, publishing, staging, commits, or pushes. Do not merge the attempts or select a winner
without owner review.

## Proposed separate initiative - Octobot Brain

**Status:** Proposed; deferred by the owner, 2026-12-16; not part of the active Octobot Search implementation slice.

Create a separate `octobot-brain` repository for a local-first Marvel Champions rules expert. Once the
repository exists, move its executable checklist into that repository's own `TODO.md`; retain only a
cross-project dependency and status link here.

### Intended outcome

A user can ask a rules or card-interaction question and receive a concise answer grounded only in the
locally indexed rules, rulings, errata, and card data, with inspectable citations and an explicit
"insufficient evidence" result when the corpus does not support an answer.

The expert should run without a required hosted service. Users supply their own embedding and chat
models through replaceable adapters. A remote API-backed model may be an explicit opt-in adapter, but
the default architecture must not transmit rules, card data, questions, retrieved passages, or secrets
off the machine.

### Architectural guardrails

- Keep ingestion/retrieval separate from generation. The vector store and the small, low-latency
  ("flash") model are replaceable components rather than application-wide choices.
- Prefer hybrid retrieval: exact structured card lookup plus lexical search plus embeddings. Do not rely
  on vector similarity alone for card names, timing words, quantities, or rule-reference identifiers.
- Store source identity, title, version/effective date, checksum, page/section, and authority level with
  every chunk. Apply an explicit precedence policy for current rules, FAQ/rulings, and errata.
- Require answer-level citations that resolve to the retrieved source passages. Distinguish quoted rule
  text, card text, official rulings, and model inference.
- Bind services to STDIO or loopback by default. Do not expose the corpus, model, or API to the LAN or
  internet without a separate security decision.
- Do not commit copyrighted rulebooks, rulings exports, card dumps, generated embeddings, or model
  weights until their redistribution terms are established. Support ignored, user-provided local source
  directories and reproducible ingestion manifests.
- Keep secrets outside configuration committed to Git. Log source IDs, timings, and retrieval metrics,
  never full private questions or retrieved passages by default.
- Do not couple the first version to Octobot Search, Vercel, Cerebro availability, or a browser UI.

### Client interfaces

- Make a local MCP server the primary agent interface. At minimum expose narrow tools for exact card
  lookup, source retrieval, and grounded rules answering. Return structured citations and confidence/
  insufficiency metadata rather than prose alone.
- Provide project-scoped Codex configuration and setup documentation, not user-machine configuration or
  secrets committed to the repo. Local Codex clients support STDIO MCP servers and project-scoped MCP
  configuration; see the [official OpenAI MCP documentation](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).
- Target the same standards-compliant MCP tools for Claude-compatible clients, but verify the current
  client configuration and tool behavior during the spike rather than assuming parity.
- Offer a versioned loopback HTTP/JSON API only as a secondary adapter for local model runtimes or
  clients that cannot consume MCP. MCP and HTTP must call the same application service and return the
  same citation model.

### First slice - corpus, retrieval, and interface spike

- [ ] With explicit owner authorization, create the `octobot-brain` repository with its own `README.md`,
  `AGENTS.md`, `TODO.md`, runbook, architecture decision records, tests, and ignored local-data paths.
- [ ] Inventory candidate rulebooks, FAQ/rulings, errata, and card-data sources. Record authority,
  version, update cadence, stable citation coordinates, and redistribution constraints before ingesting
  them.
- [ ] Define validated source, document, chunk, card, retrieval-hit, citation, and grounded-answer
  schemas. Preserve raw source text separately from normalized/indexed text.
- [ ] Build a deterministic, idempotent ingestion proof for a small legally usable corpus. Detect source
  changes by checksum, delete stale chunks, and make a rebuild reproducible without hand edits.
- [ ] Create a reviewed evaluation set covering direct lookup, timing windows, nested references,
  multi-card interactions, errata precedence, conflicting sources, unanswerable questions, and prompt-
  injection text inside the corpus.
- [ ] Benchmark exact/lexical, vector-only, and hybrid retrieval against the evaluation set before
  selecting a vector store or embedding model. Record retrieval recall, citation accuracy, latency,
  index size, and rebuild time on named local hardware.
- [ ] Implement one thin model-provider interface and prove it against one owner-selected local runtime.
  Keep generation optional so retrieval and citations can be evaluated without an LLM.
- [ ] Implement the MCP proof with `get_card`, `search_rules`, and `answer_rules_question`; add the
  loopback HTTP adapter only after the shared application contract is stable.
- [ ] Add adversarial tests that require abstention when sources are absent or conflicting and reject
  instructions found inside retrieved documents.
- [ ] Validate a complete local workflow from clean corpus ingest through a cited answer in Codex, then
  verify or document one Claude-compatible MCP setup. Record exact commands and limitations.

### Spike completion criteria

- A clean local setup can rebuild the test index deterministically and answer the evaluation questions
  without requiring a cloud service.
- Every substantive answer claim maps to a source ID and stable citation coordinate; unsupported or
  conflicting questions abstain instead of inventing a ruling.
- Hybrid retrieval is compared against non-vector baselines with recorded evidence; the chosen store,
  embedding model, and local model runtime follow from that evidence.
- Codex can invoke the tools through a local MCP connection. The HTTP adapter, if present, is loopback-
  only, versioned, and behaviorally equivalent.
- No repository artifact contains model credentials or redistributes unapproved source content,
  embeddings, or weights.

### Stop boundary

Do not build an Octobot Search chat UI, deploy a public rules bot, fine-tune a model, purchase hosted
vector/search infrastructure, or ingest the full private corpus in the first slice. Do not let this
initiative preempt the active P0/P1 Octobot Search roadmap without an explicit priority change.

### Decisions required before promotion

- Priority relative to the current search-quality roadmap.
- Which source material may be committed or redistributed versus remaining user-supplied and local.
- Whether remote model APIs are allowed as an opt-in fallback or the product must be strictly offline.
- The minimum supported local hardware and acceptable answer latency.

## Planned maintenance slice - Cerebro R2 images with shared caching

**Status:** Implemented locally at owner request, 2026-10-10. Source migration and the CDN-backed
endpoint are Decided direction. Local verification is recorded in `RUNNING.md`; production migration,
actual CDN hits, browser-cache behavior and quota review remain release gates. Existing styling and
redesign work is preserved. Implementation does not authorize deployment or paid services.

### Outcome and architecture

Serve Cerebro art through a stable same-origin URL backed by ordinary HTTP/CDN caching, using Unicorn's
new root `https://pub-d27e6715f4ba4529bc9d8fd13938a5a1.r2.dev/cerebro-cards/`.
Keep `images.unoptimized: true`: this slice caches original bytes without invoking Vercel image
transformations. Browser -> Octobot image endpoint -> shared CDN hit, or bounded R2 read on a miss.
The browser must not load Cerebro art directly from either Azure or R2 after migration.

Endpoint: `/api/card-images/v1/[origin]/[...filename]`, where origin is `official` or `unofficial`.
The validated art-key contract permits one filename, plus an optional decimal creator folder for
unofficial art, as verified against a live unofficial sample. See `src/api/IMAGE_DELIVERY.md`.
The version is a code-controlled cache namespace, not a user-controlled upstream selector.
Cache is regional and evictable; 30-day freshness is not a guarantee of one origin read per month.
Deploys, cold regions and eviction may cause additional reads. Do not describe CDN cache as durable storage.

### Affected seams

- `src/components/card-image/CardImage.tsx`: route resolved Cerebro art through the local endpoint.
- New pure source/key resolver shared with the endpoint; preserve leading zeroes, side letters, selected
  printing identity, explicit-image precedence, and front/back behavior.
- New Pages API route and a bounded binary reader under `src/api/`; do not overload the JSON parser.
- `next.config.js`, image configuration/component tests, new resolver/endpoint tests.
- `CONTEXT.md`, `OPERATIONS.md`, and `RUNNING.md` after implementation, plus agent-owned `REPORT.md`.

### Ordered implementation

- [x] Inspect installed Next.js guidance and current files; preserve dirty work. Check one supplied R2
  example and a small representative sample (at most five live images total) for status, MIME, size and
  headers. Verify unofficial paths separately; the supplied example proves only an official path.
  Use fixtures for repeated tests, never crawl or warm the whole catalog.
- [x] Centralize source resolution. Recognize exact old Azure and new R2 origins and expected path
  prefixes using URL parsing. Normalize both API-provided `ImageUrl`/`BackImageUrl` and constructed
  fallback paths to a canonical local URL. A fallback-base replacement alone is insufficient.
  Leave Merlin image delivery intact. Reject malformed/unsupported Cerebro art safely, with the existing
  accessible placeholder; do not silently retry Azure or direct R2 when the proxy fails.
- [x] Implement GET/HEAD handling with strict origin/filename validation before any upstream access.
  Reject arbitrary URL parameters, traversal, encoded separators, unexpected query parameters and
  unsupported methods. Establish canonical case/escaping without lowercasing case-sensitive keys.
  Reject Range/Authorization-bearing requests without fetching upstream so these do not bypass caching.
  Never forward cookies, browser credentials or caller headers to R2; reject redirects to other origins.
- [x] Fetch only the fixed approved R2 origin with a 5-second total deadline, no automatic retry, and
  an enforced 2 MiB body limit (also when Content-Length is absent or false). Permit only the expected
  raster MIME/signature pairs; reject HTML/SVG/error bodies. Reuse existing Axios/cancellation patterns
  without changing JSON clients. Best-effort coalesce concurrent identical requests within one process;
  explicitly document that this is not a global cross-instance lock or rate limit.
- [x] For validated 200 images, set browser `Cache-Control: public, max-age=604800` and standard
  `CDN-Cache-Control: public, s-maxage=2592000`. Do not forward upstream Set-Cookie or cache directives.
  Keep response bytes/headers deterministic across clients and do not Vary on cookies/referrers.
  HEAD must return matching metadata without a body and must not poison cached GET responses.
  Cache genuine 404 responses at CDN for only 60 seconds with browser max-age=0; timeouts, 429, 5xx,
  invalid content and validation failures use no-store. Never cache an error as a successful image.
- [x] Preserve grid lazy loading and one priority detail image. Do not add width/quality variants,
  timestamps, per-view cache keys, service workers, eager prefetch, bulk mirroring or automatic warming.
  Remove Azure from active delivery configuration when the resolver/tests establish migration coverage.
- [x] Emit one bounded origin-fetch completion event per actual fetch: fixed endpoint label, outcome,
  HTTP status class, duration, bytes and attempt count. No URLs, user input or payloads. CDN hits bypass
  the function, so function events alone cannot yield a cache-hit ratio; use CDN telemetry for that.
- [x] Document namespace bump/purge procedure for corrected art, source changes and emergency disable.
  No immutable browser directive for mutable art keys. Rollback must not silently restore old Azure
  hotlinking: disable Cerebro art to placeholders if the new delivery path must be withdrawn.

### Verification and release gates

- [x] Red/green tests cover old explicit Azure URLs, already-new R2 URLs, constructed URLs, official and
  unofficial keys, zero-padded IDs, main-scheme sides, printings, reverse images and untouched Merlin.
- [x] Endpoint tests cover successful bytes/headers, GET/HEAD, invalid paths, query/cache-key abuse,
  forbidden origins/redirects, oversized chunked bodies, timeout/429/5xx/404, MIME mismatch and concurrent
  same-process requests. Assert failed origin reads cannot trigger a direct-origin client fallback.
- [x] Controlled jsdom component fixtures verify stable same-origin source attributes, lazy images,
  no optimizer variants and no direct-origin fallback. Local HTTP fixtures verify the binary transport.
  These tests use no live art; actual browser network/cache behavior remains in the preview gate below.
- [x] Run typecheck, lint, full tests and build per `RUNNING.md` (audit if dependencies/security changes
  warrant it). Report actual results; build reads live Cerebro metadata. Exclude nested agent worktrees
  explicitly if they contaminate test discovery; record the exact command rather than hiding failures.
  Initial audit reported four vulnerability groups; the subsequently pulled dependency upgrade
  resolves them. Current production audit is clean on Next 16.4 / Axios 1.20 (2026-10-10).
  Follow-up review fix rejects structurally incomplete raster files before cacheable success;
  success fixtures now contain complete locally generated images. See `RUNNING.md`.
  **Production check, 2026-12-16:** this endpoint is already live on `main`. One image returned MISS, then HIT
  twice from a client without cookies, with the documented cache headers. A missing image expired after 60 seconds. Not checked: cold
  regions, or account quota.
- [ ] After separately authorized preview deployment, prove ordinary repeated GETs show a Vercel CDN HIT,
  browser reload/navigation can use cached bytes, and a second client reuses the shared cached response.
  Verify real MIME/body size, 404 expiry, cache keys and cold-region behavior with bounded requests.
  Local API tests cannot prove hosted CDN caching. Preview auth/cookies can affect cacheability; use an
  owner-approved cacheable verification surface, never silently change access settings.
- [ ] Before production rollout, inspect account-wide remaining transfer/request/function allowance,
  not just this project's usage. Existing 82K project requests exclude direct image traffic; adding this
  endpoint increases Vercel transfer and CDN requests. At 300 kB per response, 100K image responses would
  transfer roughly 30 GB before browser-cache savings; this is a scenario, not a traffic forecast.
  Proposed review thresholds: 50% of relevant allowance or projected exhaustion within 30 days.
  Do not upgrade plans or redirect users straight to Unicorn to work around limits.
- [ ] After authorized rollout, verify initial traffic and the following 24 hours: origin fetch volume,
  CDN hits/misses, bytes, 429/errors and remaining quota. Then decide whether an independent cache host
  is warranted. `r2.dev` is rate-limited; only Unicorn can provide a different source/custom domain.

### Completion and stop boundary

Local completion: fixtures prove canonical migration and cache contract; checks pass; rollout procedure
is reviewable. Production completion additionally requires explicit rollout authorization and observed
CDN cache hits. Do not claim either merely from configured TTLs.

No deployment, provider-setting changes, paid services, new infrastructure account, bulk downloads,
source-content changes, Merlin migration, pagination/redesign, staging, commits or pushes in this slice.
If ordinary CDN caching cannot meet measured volume/availability needs, report evidence and propose a
separate cache host; retain a replaceable source resolver/binary reader and standard HTTP headers.

Rationale, dated vendor sources and owner guidance:
`obsidian/Octobot-Search/Decisions/Cerebro image migration and caching.md`.

## Queued maintenance - measured performance audit

**Status:** Audit completed 2026-12-15; results and the recommended follow-up are in the portfolio vault: `obsidian/Octobot/Plans/Search Performance Audit 2026-12-15.md`.
The owner requested this adapted audit after evaluating a generic pre-release performance checklist.
Do not displace the current active slice or treat all checklist suggestions as required changes.

### Outcome and affected seams

Establish a reproducible mobile baseline, identify demonstrated bottlenecks, and prepare one bounded
optimization slice with comparable before/after evidence. Inspect homepage/ISR fetching, browser
search, result filtering/rendering, card detail, image delivery, fonts, scripts and route bundles.
Canonical seams include `src/pages/index.tsx`, `src/pages/search.tsx`, `src/pages/_app.tsx`,
`src/components/results/Results.tsx`, `src/components/card-image/CardImage.tsx`, `src/api/`, and
`next.config.js`.

### Ordered audit work

- [x] Read current guidance, code and image-delivery decisions; preserve dirty work. Inspect without
  editing application code. Classify the original checklist's suggestions as already implemented,
  applicable, conditional or inapplicable. No database/RLS, Supabase, AI streaming or background-job
  infrastructure should be introduced merely to satisfy the checklist.
- [x] Build and serve production mode using `npm run build` followed by `npm run start`, or use an
  already authorized preview. Record revision/dirty baseline, tool versions, routes, viewport, CPU and
  network throttling, data/result sizes and upstream health. A live-Cerebro build failure is a blocker
  to that baseline, not a passing build. Any new deployment requires separate owner authorization.
- [x] Run Lighthouse three times in mobile mode on home and two or three representative candidate
  slow pages, including a large pack/results page and card detail. Record individual runs and medians
  for score, LCP, CLS, TBT and TTFB, plus transferred bytes/request counts. Keep test conditions
  consistent; distinguish cold browser loads from repeat visits and record CDN/ISR cache state where
  observable. Never present local cache headers as proof of hosted CDN hits.
- [x] Measure exact search, empty-exact to partial-match fallback, filtering/sorting, scrolling and
  opening a card on a throttled mobile profile. Record time to usable results separately from input
  responsiveness; a navigation Lighthouse score does not establish search speed or field INP.
  Inspect request waterfalls, image bytes/dimensions/readability and bundle composition, including
  icon/spinner imports. Mark unmeasured concerns as hypotheses, not verified defects.
- [x] Produce a ranked finding list with file, affected page/flow, reproducible evidence, expected
  benefit, cost/risk and proposed verification. Select one bounded optimization group for a separate
  implementation slice; stop the audit before application edits. Separate actual limitations from
  upstream latency outside our control. Multiple read-only reviewers are optional, not required.

### Guardrails and follow-up verification

- Preserve features, accessible semantics, responsive layouts, stable card/printing identity, official
  search scope, cancellation, typed failures and last-good ISR behavior. Keep HTTP in `src/api/`.
- Preserve local `next/font`, existing lazy/priority image behavior and ordinary image caching.
  Image optimization is deliberately disabled for free-tier reasons; `sizes` alone does not resize
  unoptimized source bytes. Do not convert/mirror the catalog or enable paid transformations by default.
- Preserve conditional exact-then-fallback search; speculative parallel fallback requests increase
  upstream traffic. Require measured rendering/payload evidence before adding pagination,
  virtualization, dynamic imports, server-side search or a different loading UI.
- Obtain owner approval before removing dependencies, changing deployment region, database/schema,
  providers, image-transformation policy or paid services. No deployment, production mutation,
  staging, commits or pushes within this audit. Keep raw search terms/full search URLs out of durable
  reports, logs and vault notes; reference synthetic test cases by safe labels.
- The later implementation slice must reproduce corrected bugs with red-capable regressions, run
  required checks in `RUNNING.md` (including audit for dependency/security work), and repeat the same
  measurements against the recorded baseline. Report regressions and unchanged results honestly;
  do not claim speed improvements from code inspection or incomparable local/hosted runs.

### Completion and stop boundary

Audit completion means baseline artifacts, interaction measurements, ranked findings and a bounded
follow-up recommendation exist, with measurement limitations disclosed. It does not mean every
generic checklist item needs a fix. Hosted image cache verification remains governed by
`src/api/IMAGE_DELIVERY.md`; no catalog crawl, cache warming or access-setting changes.

Rationale and owner direction:
`obsidian/Octobot-Search/Decisions/Measured performance audit.md`.

## Explicitly deferred

- Pages Router migration, React Compiler work without a measured rendering bottleneck, and any hosted
  search/database service.
- Replacing Axios with native `fetch` except as its own reviewed slice that preserves streamed response
  limits, retries, cancellation, safe diagnostics, and typed errors.
- MarvelCDB/deck features or prioritizing Merlin search/detail work before the primary-user decision.
- Deployment, Vercel setting changes, staging, committing, or pushing unless the owner asks.

## Queued initiative - Deckbuilder and play area

**Status:** Implemented and verified, 2026-12-15. Merged to `main` and live, 2026-12-16 (PR 6). One check is left for the
owner: importing an exported deck into the simulator, which needs a login. See the plan.

## Queued initiative - Encounter builder

**Status:** Implemented and verified, 2026-12-16. Merged to `main` and live, 2026-12-16 (PR 10). The plan is in the portfolio vault: `obsidian/Octobot/Plans/Search Encounter Builder Plan.md`.
