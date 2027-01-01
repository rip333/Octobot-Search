# Octobot Search - Assistant Guide

Octobot Search is a Next.js/TypeScript browser for Marvel Champions card data from Cerebro and Merlin.
The repository also contains Python, PowerShell, batch, and Photoshop automation for data and print work.

## Executive memory and role split

When Codex is asked to brainstorm, plan, prioritize, recall decisions, manage project state, reconcile
documentation, steward `TODO.md`, review `REPORT.md`, or prepare an implementation handoff, use
`.agents/skills/octobot-search-executive-memory/SKILL.md` and the vault at
`obsidian/Octobot-Search/`.

- The owner decides product direction, priority, and subjective acceptance.
- Codex owns executive memory, planning, evidence reconciliation, and implementation handoffs.
- Claude Code or another implementation agent normally executes one bounded `TODO.md` slice, verifies
  it, updates implementation documentation, and replaces root `REPORT.md` after completion.

Codex may implement directly when explicitly asked. Isolated implementation work does not require vault
updates unless the user also asks for planning, capture, or reconciliation.

## Shared development process

Before delegating to subagents, reviewing a branch or choosing a vault, read the **Development process**
section of `E:\Development\Marvel Champions\AGENTS.md`. It covers vault usage, model orchestration and
ponytail reviews. This repository's rules win on implementation detail.

## Read before changing code

1. Read the active section of `TODO.md`, this file, `CONTEXT.md`, and `RUNNING.md`.
2. Read `REPORT.md` when present as the previous implementation agent's claims, not current truth.
3. Inspect `git status --short` and preserve unrelated dirty and untracked changes.
4. Read the closest code, tests, and documentation for the behavior being changed.
5. Keep the change inside one named slice and its explicit stop boundary.

## Product and architecture invariants

1. Production deploys to Cloudflare Workers (`wrangler.jsonc`, `worker/`), by the `deploy` job in `.github/workflows/main.yml` after `verify` passes on `main` (by hand: `npm run deploy:vinext`). Do not add
   GitHub Pages or a static-export deployment path. Bot rules live in `worker/botGuard.ts`.
2. Official search uses official Cerebro cards only. Creator Drive Libraries remain disabled unless the
   owner explicitly restores them through a security-reviewed feature.
3. Keep all external HTTP under `src/api/`. Centralize timeouts, bounded responses, retries, parsing,
   safe diagnostics, and typed result handling there.
4. Build Cerebro expressions only through `src/api/cerebroQuery.ts`. Validate route parameters with
   `src/api/routeParams.ts` before making an upstream call.
5. Never cache a transient upstream failure as successful empty content. Preserve the last good ISR
   result where the current architecture supports it.
6. Keep raw upstream models narrow: represent consumed fields and validate external responses before
   rendering or caching them.
7. Do not mutate React props. Keep filtering, sorting, normalization, and tokenization pure when
   practical.
8. Preserve accessible semantics, keyboard behavior, focus visibility, responsive layouts, and stable
   card/printing identity.
9. Do not log full user search URLs or secrets. Use safe endpoint labels and request identifiers.
10. Treat live Cerebro and Merlin behavior as external evidence that can change; record the date and
    boundary of any observation.

## Regression and verification rules

- Every corrected bug gets a regression test that can fail without the fix and guards the bug class.
- Prefer focused Vitest tests against public behavior, then run the complete repository checks.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` before declaring a completed
  application slice. Also run `npm audit --omit=dev --audit-level=info` for dependency/security work.
- `npm run build` reads live Cerebro data. Report an upstream/network failure honestly; do not infer a
  pass from the other checks.
- Do not deploy, change Cloudflare or Vercel settings, publish, stage, commit, or push unless the user asks.
- Report exact command results. A checked TODO item or an implementation-agent report is not independent
  verification.

## Documentation ownership

- `TODO.md`: executable implementation contract and completion gates.
- `REPORT.md`: implementation agent's replace-in-place report for the latest completed slice. Codex
  reads but never edits it.
- `obsidian/Octobot-Search/`: rationale, decisions, priorities, verified state, history, and open
  questions.
- `CONTEXT.md`: current technical map and cross-module contracts.
- `OPERATIONS.md`: production references, deployment flow, safe read-only retrieval, metric
  definitions, and the access still missing. Reference only; it is not a second backlog.
- `AUDIT_REPORT.md`: dated findings from a documentation audit. Proposals in it are not decisions.
- Closest `README.md` or source-adjacent documentation: detailed implementation behavior and operations.
- `RUNNING.md`: authoritative commands and verification caveats.

Do not duplicate a full checklist or technical schema into the vault. Link to the owning source.

## Operations and telemetry boundary

1. `OPERATIONS.md` records credential and project **names** and where they are held. Never read,
   print, copy, or request a secret value there or anywhere else. `gcp-key.json` in the repository
   root is untracked local credential material: do not open it.
2. Analytics installed in code is not the same as a metric retrievable in production. Today the whole
   instrumentation is `<Analytics />` and `<SpeedInsights />` in `src/pages/_app.tsx`; there is no
   `track()` call and no search-outcome event. Do not report a metric no code emits.
3. Search runs in the browser, so its `console.error` output never reaches server logs. Only
   `getStaticProps`, ISR regeneration, and `/api/browse/unofficial` produce server-side log lines.
4. Production identity is recorded in `OPERATIONS.md` (owner supplied 2026-09-11).
   Verify production claims independently; knowing the URL does not establish analytics access.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
