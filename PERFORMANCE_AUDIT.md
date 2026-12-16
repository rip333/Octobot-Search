# Performance audit - 2026-12-15

Read-only audit for the `TODO.md` slice "measured performance audit". No application code changed for it.

## Conditions

- Local `next start` of a live-Cerebro production build. Base commit `f92582f` plus the uncommitted P1.1-P1.7
  work. Next 16.4.0, Node 22.17, Lighthouse 12.8.2, installed Chrome.
- Lighthouse mobile: 412 x 823, simulated 150 ms round trip, 1.6 Mbps, 4x CPU slowdown. Three runs per page,
  each with an empty browser cache. ISR pages were requested once beforehand.
- Interactions: the same network and CPU limits applied through Chrome, three runs for each search.
- Cerebro was healthy. Local results say nothing about hosted CDN hits, HTTP/2, region, or real users' INP.

## Page loads

| Page | Score (3 runs) | LCP median (range) | CLS | TBT | TTFB | Transfer | Images | Script |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Home | 96, 97, 87 | 2.8 s (2.6-4.1) | 0 | 37 ms | 5 ms | 565 KB, 57 requests | 248 KB | 159 KB |
| Core Set, 209 cards | 75, 75, 79 | 9.1 s (5.9-12.6) | 0 | 51 ms | 6 ms | 9.3 MB, 58 requests | 9.0 MB | 163 KB |
| Search, 54 results | 71, 70, 70 | 8.9 s (7.9-11.4) | 0.138 | 27 ms | 2 ms | 8.1 MB, 55 requests | 7.9 MB | 165 KB |
| Card detail | 84, 84, 84 | 4.6 s (4.6-4.6) | 0 | 12 ms | 1 ms | 610 KB, 23 requests | 427 KB | 134 KB |

## Interactions

| Action | Result |
| --- | --- |
| Search with exact matches, Enter to first result | 1.07 s median (1 request) |
| Search needing the partial-match fallback | 3.54 s median (2 requests) |
| Sort 209 cards | 0.10 s until the URL updated |
| Open filters / apply one filter | 0.06 s / 0.07 s; slowest input event 40 ms |
| Scroll the Core Set for 3 s | worst frame 10 ms, no long tasks |
| Open a card while list images were still loading | 7.2 s (one run) |
| Card image on reload | 0 bytes transferred; served from the browser cache |

## Findings, ranked

0. **Fixed 2026-12-16** (503 requests down to 1). **The home page requested hundreds of pages in advance.** Set and pack links on `index.tsx`. Next fetches data
   for every link that scrolls into view. Measured on a fresh desktop visit: 72 data requests on load and 503
   after scrolling to the bottom. Each collection not yet cached costs one Cerebro query. Lighthouse
   does not scroll, so its figures above miss this. Fix: turn off prefetching on those links. Very low cost;
   the first click on an uncached collection then waits for its data.
1. **Card images are far larger than shown.** `CardImage.tsx`, all lists. Files are 715 x 1035 and 350-460 KB;
   a phone shows them 185 px wide. They are 97% of transfer on list pages and set LCP. Lighthouse estimates
   7.2 MB avoidable on the Core Set page. Fix: smaller stored variants. Cost: this changes the image policy
   and probably needs a storage host, so it is an owner decision.
2. **Opening a card can wait behind list images.** One run, so treat the size as indicative. Hypothesis: the
   page-data request queues behind image downloads. Local HTTP/1.1 allows six connections; hosted HTTP/2 may
   behave better. Verify on a hosted preview before changing anything. Finding 1 would also reduce it.
3. **Search results push the footer down.** `search.tsx`, CLS 0.138 against a "good" limit of 0.1. Lighthouse
   attributes it to the footer. Fix: reserve height while loading. Low cost.
4. **Phones download a logo they do not show.** `Header.tsx`, home. The 225 KB desktop logo is marked
   `priority` and hidden by CSS on small screens. It is 40% of the home page's transfer. Low cost.
5. **The search fallback is slow because it is sequential.** This is deliberate, to limit upstream traffic.
   No change recommended.

**Recommended next slice:** findings 3 and 4, both small. Measure again first, because the redesign changed these pages: search CLS under 0.1 and about 220 KB less on the home page.

## Generic checklist, classified

- **Already implemented:** local font, lazy list images, reserved image dimensions, ISR, browser caching of
  card art, cancelled searches, bounded timeouts.
- **Applicable:** findings 3 and 4.
- **Conditional on an owner decision:** smaller image variants or a different image format.
- **Not supported by the evidence:** pagination, virtualization, code splitting, React Compiler, and a
  web worker. Main-thread work is already small.
- **Inapplicable:** database, row-level security, AI streaming, and background jobs.
