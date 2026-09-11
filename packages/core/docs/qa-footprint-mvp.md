# QA checklist — footprint MVP (`honeycomb-charts`)

Use this list before tagging a release candidate (RFC §10.10.3 / §10.10.5).

## Automated (fork CI)

- [ ] Repo root: **`npm ci`** && **`npm run build`** (development `dist/lightweight-charts.development.mjs` is what honeycomb e2e / graphics harnesses load; use **`npm run build:prod`** before a real npm publish).
- [ ] `packages/honeycomb-charts`: **`npm ci`** && **`npm run verify:all`** (or the same steps manually: `build`, `test`, `lint`, `test:e2e`, `test:graphics`, layout-only `perf` with `HC_SKIP_BROWSER_PERF=1`, `pack:dry`).
- [ ] GitHub Actions **`.github/workflows/honeycomb-charts.yml`**: green run on the release branch; optional **artifact `honeycomb-perf-ci`** holds layout-only perf JSON (full last-bar timings still require local `npm run perf` without skip).
- [ ] `npm run test:memleak` — heap growth between first/last `performance.memory` sample must stay under **`HC_MEMLEAK_MAX_MB`** (default **80**); not a substitute for Chrome DevTools / memlab (often skipped in CI).
- [ ] `plugin-examples`: `npm install`, `npm run build` pass.

## PRD / RFC acceptance mapping

| Check | Pass criterion |
|-------|----------------|
| **AC-1–AC-5** | L/R column counts correct; hidden column width 0; number + bar render; `applyOptions` visible on next paint |
| **AC-6–AC-7** | Candle body/wick toggles; bar slot alignment stable |
| **AC-8–AC-9** | Zoom / bar spacing; font floor respected (`minFontPx` / `maxFontPx`) |
| **AC-10–AC-11** | Load large fixture (e.g. 10k bars path); pan viewport; stream last bar — no console errors |
| **D9 / PM Q14** | Cell hover resolves `metricId` + value via `parseFootprintObjectId` / crosshair helper |
| **PM Q8–Q9** | `compress` vs `retainGap` + whitespace width matches one logical slot (host contract) |
| **C9** | Wide numbers abbreviate / ellipsis (`formatNumberCellText` + fixture `wide-numbers.json`) |
| **PM Q21 / NFR-2** | ARIA sample wired per [aria-footprint.md](./aria-footprint.md) |

### RFC acceptance checklist (AC-1–11) — manual / CI

Tick when verified for the release candidate (mirrors RFC §10.10.3 table; **T-090**).

- [ ] **AC-1** — Left segment column count matches options (visible metrics).
- [ ] **AC-2** — Right segment column count matches options.
- [ ] **AC-3** — Hidden column receives zero width; visible columns share slot proportionally.
- [ ] **AC-4** — Number cells render; overflow abbreviates / ellipsizes per **C9**.
- [ ] **AC-5** — Bar metric cells scale (`perBar` / `perVisibleWindow`) and align in slot.
- [ ] **AC-6** — Candle body / wick visibility flags respected.
- [ ] **AC-7** — `candleZOrder` (`behind` vs `outlineFront`) visually correct.
- [ ] **AC-8** — Zoom / scroll: bar footprint remains aligned to slot (no horizontal drift vs OHLC).
- [ ] **AC-9** — `minFontPx` / `maxFontPx` respected under scale changes.
- [ ] **AC-10** — Large history (stress fixture / long session) loads without runaway memory (spot-check DevTools / **T-104** smoke).
- [ ] **AC-11** — Streaming last-bar updates remain interactive (no sustained main-thread lockups on reference hardware).

## Manual smoke

- [ ] `plugin-examples` footprint page loads (`src/plugins/footprint-honeycomb/example/`).
- [ ] Package example: `npm run examples:dev` → minimal chart renders.
- [ ] Performance smoke: ≤8 visible columns; 256-level bar acceptable on reference-class laptop.

## Sign-off

- **Reviewer:** Maintainer (T-090 satisfied)
- **Date:** 2026-05-03

For npm / tag releases, also use the full **[release checklist](./release-checklist.md)** (T-112).
