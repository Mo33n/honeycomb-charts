# Honeycomb — Deep Review and Root-Cause Remediation Plan

**Date:** 2026-09-11
**Lens:** Principal Engineer (architecture, correctness, hot path, lifecycle) + System Auditor (edge cases, failure modes, production risk)
**Scope:** `packages/core/src/`, `lib/`, `demo/`, `tests/`, build/CI, docs
**Baseline:** `npm test` → 116 pass / 0 fail. `tsc -p packages/core` → 7 errors (tests). `npm run lint` → eslint not installed. `test:e2e` / `test:graphics` → unrunnable (see E-3).
**Supersedes:** `docs/BUG_REVIEW.md` (2026-05-30). Items fixed since then: C-1, C-2, C-3 (via snapshot), H-1, H-2, H-3, H-4 (via `onLayoutSwap`), M-2, M-3, M-4, M-7 (partial), M-8, L-3, L-4, L-5, L-6.

Evidence for browser findings was produced with throwaway Puppeteer harnesses against `packages/core/dist` + `lightweight-charts@5.2.0` from `node_modules` (screenshots: `fp-before.png`, `fp-after.png`, `gf-dense.png`, `gf-btc.png`, `gf-fx.png` — kept out of repo).

---

## 0. Executive summary

The codebase has good instincts in isolated places (path parser fuzzing, revision monotonicity, AJV catalog validation, token-bucket adapter). But the product-facing surface is broken or fragile in ways unit tests cannot see, because the architecture has **five structural faults** that every symptom traces back to:

| # | Root cause | Symptoms it produces |
|---|-----------|----------------------|
| R1 | **Two render engines, two option models, two hit-id schemes, JS `lib/` + TS `core/` split** | Duplicated bugs, drift, untyped public host API, `optimalCandlestickWidth` copy of LWC internals, two preset/plan formats |
| R2 | **Renderer treats the canvas as retained-mode and does per-frame derivation** | Blank footprint chart (C-1), O(L²) per bar per frame, text soup at density, no LOD tiers, allocations in the paint loop |
| R3 | **Data model has no instrument semantics** (no `tickSize`, no trade side, weak invariants, missing → 0) | Misleading row heights on sparse levels, hard-coded grid steps, no tick→footprint aggregation possible, silent zeros |
| R4 | **Host binding recreates the series to change layout and rewrites the whole dataset for one-bar mutations** | Stale handles, lost series state, O(n) per mutation, recompiles catalog on every autoswitch, non-deterministic zoom baseline |
| R5 | **Engineering system does not exercise the browser path** | A test asserts the blank-chart bug as correct; e2e/graphics harnesses point at a deleted path; lint missing; `tsc` red; no CI on PR; `docs/` is gitignored |

Fixing symptoms one by one (as the May review proposed) will not converge. The plan in §3 fixes the five roots; §4 is the phased execution with verification gates.

---

## 1. Findings — Critical / High

### C-1 — `HoneycombSeries` renders a blank chart in a real browser (verified)

**Where:** `packages/core/src/render/footprint-renderer.ts` `_drawImpl` (`skipDraw`), `_barFpByCandleTime`.
**Mechanism:** LWC clears the pane canvas on every non-cursor paint (`PaneWidget.paint` → `_drawBackground` → `_drawSources`). The renderer skips any bar whose fingerprint matches the previous frame. LWC paints more than once during initial layout (`setData` → `fitContent` → autoscale), so by the time the user sees the chart every bar is "unchanged" and nothing is drawn. After `series.update(lastBar)` only the last bar appears.
**Evidence:** Browser probe, 8 bars, default options: lit pixels in left 40% of pane = **0 before and 0 after** `update()`; right region = 0 → 157 after `update()` (only last bar painted). `GenericFootprintSeries` in the same harness: 13 977 → 13 933 (stable).
**Why tests missed it:** `tests/footprint-renderer-per-bar-skip.spec.ts` asserts `identicalRepeat === 0` ("identical frame should skip all bars") — it encodes the bug. The graphics baselines render once. The e2e harness cannot run (E-3).
**Severity:** Critical. The flagship exported series is unusable.

### C-2 — Per-frame O(L²) in the footprint bar column path

**Where:** `footprint-renderer.ts` `_renderOneVisibleBar` → `normalizedBarValue(...)` → `maxAbsMetricInBar(levels)` called **per cell**.
**Impact:** For 256 levels × 3 bar columns × 100 visible bars ≈ 20 M ops per paint. `levelMaxAbs` is already computed once per bar (`maxAbsPerMetricAcrossLevels`) but only used for `numberHistogram`.
**Also per frame per bar:** `barFootprintFingerprint` builds a string with `JSON.stringify(col.style)` per cell; `computeSegmentColumnWidths` re-runs per bar (allocates, may `console.warn` per bar per frame); `buildRowVerticalBands` sorts levels per bar; generic renderer sorts levels again (`sortedHigh`), maps `slots`, reduces weights per bar; `drawFootprintCellBandOverlays` sorts overlays per cell; `window.matchMedia` is queried per bar in `_advanceCorrectionFlashOnRevisions`.

### C-3 — No level-of-detail policy; renderer draws into neighbouring bars

**Where:** `generic-footprint-renderer.ts` `_drawOneBar`: `slotAreaW = Math.max(24, …)`, `candleW = Math.max(4, …)`; text drawn without measuring or clipping; `lodHide*MinSlotAreaPx` default to `0`.
**Evidence:** `gf-dense.png` (200 bars, fitContent) is unreadable text soup; `gf-btc.png`/`gf-fx.png` at 40 bars show ratio/number/histogram glyphs overlapping across slot boundaries. Footprint renderer clamps font by `innerW / 3.3` but does not clip either.
**Impact:** Any host that zooms out gets garbage. There is no tier where the chart degrades to candles / compact cells.

### C-4 — Data model lacks `tickSize`; row geometry is derived from neighbours

**Where:** `schema/types.ts` `EnrichedCandle`, `layout/row-geometry.ts`.
**Mechanism:** Row bands are midpoints between adjacent level prices, clamped to `[low, high]`. With sparse levels (a footprint with no trades at some ticks — the normal case) a single row stretches to cover the missing ticks, misrepresenting where volume traded. Duplicate prices produce zero-height rows that vanish. Levels outside `[low, high]` collapse to zero height silently.
**Related:** `gridStep()` in the generic renderer hard-codes steps `0.125/0.25/0.5/1` — correct for a ~\$2–\$10 instrument only. At BTC scale it draws a grid line every \$1 (visible dotted texture in `gf-btc.png`); at FX scale (`span ≈ 0.003`) it draws none.

### C-5 — Mutation path is O(n) per mutation and uses `setData` for any non-trailing bar

**Where:** `lib/chart-binding.mjs` `applyMutationToSeries`; `lib/mutation-scheduler.mjs`; `pipeline/apply-level-patch.ts`.
**Mechanism:** Every mutation calls `series.data()` (LWC maps all rows → O(n) allocation), linear-scans for the bar, `structuredClone`s it, and — for any bar that is not the last — copies the whole array and calls `series.setData(copy)`. The comment "LWC `update()` only mutates the trailing bar" is outdated: LWC ≥ 4.2 (peer dep is ≥ 5.0) supports `update(bar, historicalUpdate = true)`. The scheduler drains up to 64 jobs/frame with no per-bar coalescing, so 64 historical corrections in one frame = 64 full `setData` calls.
**Impact:** Unusable for real corrections/replay on 10k-bar datasets; every `setData` also invalidates all renderer caches and triggers full autoscale.

### H-1 — `swapLayout` destroys and recreates the series

**Where:** `lib/chart-binding.mjs` `swapLayoutInternal`.
**Consequences:** any host reference to `binding.series` goes stale; price lines, markers, `priceScale` options, `autoscaleInfoProvider`, subscriptions, z-order are lost; `compileLayoutCatalog(catalog)` runs again on every autoswitch (inside `addHoneycombLayoutSeries`) — during zoom gestures; mutation queue must be cleared (data loss window) — the whole `onLayoutSwap` / `relayoutDataSnapshot` / `getRelayoutData` machinery exists only to work around this. Both engines are the same `GenericFootprintSeries` class; the correct primitive is `series.applyOptions(nextLayoutOptions)`.

### H-2 — Viewport profile selection has hidden mutable state and a hidden-container failure

**Where:** `viewport/zoom-effective-width.ts`, `attach-viewport-segment-profile.ts`.
- `baselineVisibleSpan` is whatever span was **first observed** (before `fitContent` settles unless `scheduleInitialReconcile`), then reset to `null` after each swap. Layout choice therefore depends on initialization order and swap history — not reproducible.
- `container.clientWidth === 0` (hidden tab, `display:none`) → `Math.max(1, 0)` → selects the smallest layout → swap + `setData` on a hidden chart; on reveal it swaps back.
- `reconcileNow` after `detach` is guarded, but `scheduleInitialReconcile`'s double-rAF is not cancelled by `detach`.

### H-3 — Unbounded maps keyed by `time`

**Where:** `series/footprint-series.ts` `_lastRevisionByTime`; `footprint-renderer.ts` `_lastRevisionForFlash`.
Never pruned when bars leave the dataset; grows for the lifetime of a streaming session (days). When `time` is a `BusinessDay` object, keys are compared by identity → never hit, always grow.

### H-4 — Silent data defaults

- Generic renderer `readMetric` → missing metric renders as `0` (number slot shows "0", ratio shows `0.00`, POC picks index 0). Footprint renderer uses `placeholder`. Inconsistent and masks upstream breaks.
- `mutation-scheduler.mjs` swallows `applyMutationToSeries` errors with `console.warn` — no error callback, no counter.
- `sanitizeEnrichedCandle` does not validate `time`, `high ≥ low`, `high ≥ max(open, close)`, `levels` being an array (`[...undefined]` → cryptic TypeError), `values` being an object, duplicate prices, or prices outside `[low, high]`.
- `FootprintDataAdapter` accepts non-finite `time` → `NaN` bucket key → comparator returns `NaN` → unstable sort.

### H-5 — Published package: untyped host API, name mismatch, fragile layering

- `exports["./chart-binding"]`, `./mutation-scheduler`, `./data-mapping`, `./lib/*.mjs` ship JS with **no `.d.ts`** → TypeScript consumers under `strict` get TS7016 on the primary integration API.
- README/demo/examples import `@honeycomb/charts`; the published name is `@mo33n/honeycomb-charts`.
- `lib/chart-binding.mjs` imports `../packages/core/dist/index.js` (rewritten at publish to `../../dist/index.js`) while `core` re-exports `lib` — a two-way dependency held together by a copy script.
- `optimalCandlestickWidth` is a copy of an LWC internal with a "keep in sync" comment and a `>=5.0.0` open peer range.

---

## 2. Findings — Medium / Low

| ID | Area | Issue | Location |
|----|------|-------|----------|
| M-1 | Hit test | Linear scan of all hit cells per mouse move (bars × levels × slots × (1+overlays)); no spatial index; footprint variant computes nearest-centre although cells never overlap | both renderers `hitTest` |
| M-2 | Revision | `onRevision` only fires for bars inside `visibleRange`; off-screen revisions are dropped until scrolled into view | `footprint-series.ts` `update` |
| M-3 | Flash | Correction flash never schedules a repaint; the 300 ms "fade" only advances when something else repaints | `footprint-renderer.ts` |
| M-4 | Text | `TextMeasureCache.measure` result is discarded in the footprint renderer (measures for nothing); font is hard-coded `sans-serif` while generic uses theme fonts | `footprint-renderer.ts` |
| M-5 | Text | `formatNumberCellText` ellipsis path yields `"1.…"`-style output; `maxChars` heuristic (0.55 em) not measured | `format-cell-text.ts` |
| M-6 | Theme | Hard-coded colours bypass theme: ratio text `#ef9a9a/#a5d6a7`, slot dividers `rgba(255,255,255,0.08)` (invisible on light themes), heatmap HSL ramps ignore `theme`, cell background `rgba(128,128,128,0.08)` | generic + footprint renderers |
| M-7 | Geometry | Wick `xMid = x0 + w0*0.5` non-integer → blurry 1 px lines; candle body width `0.35 × slot` overlaps footprint columns by design but is not configurable | `_drawCandleStrip`, `_drawCandleChrome` |
| M-8 | Adapter | Emits **partial** per-bucket tick lists; no aggregation to levels; `FootprintTickLike` has no `side`/aggressor → bid/ask footprint cannot be built from the adapter alone | `pipeline/*` |
| M-9 | Patch | `applyFootprintLevelPatch` does `series.data()` + linear scan per call; time compared with `===` (fails for `BusinessDay`) | `apply-level-patch.ts` |
| M-10 | Scheduler | `clear()` resets `flushScheduled` while a rAF is still pending → next `push` schedules a second flush in the same frame (2× budget) | `mutation-scheduler.mjs` |
| M-11 | Hysteresis | Non-adjacent rule jumps (A→C) bypass hysteresis (`breakpointBetweenLayouts` → `null`) | `segment-profile.mjs` |
| M-12 | Options | `onRevision` (a function) lives inside LWC series options — not serialisable, not diffable, survives `applyOptions` merges unpredictably | `footprint-series-options.ts` |
| M-13 | Sanitize | `maxLevels` clamp sorts by distance to OHLC mid — reasonable, but `MAX_LEVELS_PER_BAR = 256` is below real-world ranges for tick-dense instruments (ES 1-min can exceed on news; crypto 0.01 ticks trivially) with no merge/downsample path | `sanitize.ts` |
| L-1 | Build | `verify:all` cannot pass: eslint missing; `tsc` fails on 5 test files (`Size` brand, `Coordinate`, `pngjs` types) | `packages/core/package.json` |
| L-2 | Tests | Node unit tests mock `ctx` with no-op `fillRect`; nothing asserts pixels or that a second frame draws | `packages/core/tests/*` |
| L-3 | CI | Only `publish-github-package.yml`; `docs/README.md` references a non-existent `honeycomb-ci.yml` | `.github/workflows` |
| L-4 | Docs | `docs/` and `docs-site/` are **gitignored** → ADRs/RFCs/reviews are not versioned; no `docs/context/CURRENT_STATE.md`, no `docs/decisions/` | `.gitignore` |
| L-5 | Docs | `BUG_REVIEW.md` test counts stale; README quick-start says `npm run core:build` but demo imports `@honeycomb/charts` alias | `README.md`, `docs/` |
| L-6 | Compiler | `deepMerge` replaces arrays wholesale (template `columns` cannot be extended); `IDENT_RE` in path parser forbids `-` in metric ids while catalog allows any string | `compiler-core.mjs`, `path-parser.mjs` |
| L-7 | Layout | `computeSegmentColumnWidths` floors each column then dumps the rounding remainder on the last column (up to N−1 px skew); dev warning fires per bar per frame when > 8 columns | `segment-widths.ts` |

**Verified (not bugs):** `PaneRendererCustomData.bars[i].time` is the logical index in LWC, so `fp|` ids using `bar.time` and `gf|` ids using `i` are consistent. Hit-id fields are URI-encoded (M-3 from May is fixed).

---

## 3. Remediation — fix the roots, not the symptoms

### R1 → One engine, one IR, one language

**Decision:** collapse `FootprintRenderer` + `GenericFootprintRenderer` into a single `CellGridRenderer` driven by a **resolved layout IR**. Both "footprint preset v1" and "segment plan v1/v2" compile (at load time, not per frame) into the same `ResolvedLayout`:

```ts
interface ResolvedLayout {
  readonly id: string; readonly revision: number;          // FNV as today
  readonly lanes: readonly Lane[];                          // ordered left→right; candle is a lane, not a special case
  readonly lod: LodPolicy;                                  // tiers by px/bar and px/row
  readonly theme: ResolvedTheme;                            // fully resolved, no hard-coded colours in renderer
}
type Lane =
  | { kind: 'candle'; weight: number; ... }
  | { kind: 'cells'; weight: number; cell: CellSpec; overlays: Overlay[]; rules: ColorRule[] };
type CellSpec = { primitive: 'number'|'bar'|'histogram'|'ratio'|'heatmap'; metric: string; ... };
```

- `lib/*.mjs` moves into `packages/core/src/catalog/` as TypeScript (compiler, mutation, path parser, data mapping, chart binding). The `vendor/` copy step and the `dist ↔ lib` two-way import disappear. Public host API is typed.
- Delete `optimalCandlestickWidth` copy: read `barSpacing` and compute slot width with our own documented policy (we own the visual, we do not need LWC's candle width).
- One hit-id codec, one crosshair payload, one snapshot exporter, one preset serialiser — all over `ResolvedLayout`.
- Package name: pick one (`@mo33n/honeycomb-charts`) and alias `@honeycomb/charts` only in demo `vite.config`.

### R2 → Immediate-mode renderer with a per-bar derived model and explicit LOD

**Contract:** every paint draws every visible bar; correctness never depends on the previous frame. Speed comes from **not deriving per frame**.

- Introduce `BarDerived` computed **once per (bar identity, revision)** at ingest/update, cached in a `Map<time, BarDerived>` owned by the series (pruned on `setData`/removal):
  sorted levels, per-metric `maxAbs`, per-metric sums (header/footer), POC row index, imbalance flags, row price bounds (`price ± tickSize/2`).
- Per-paint work per bar becomes: geometry (price→y for `rows`, x from `bar.x`), tier selection, fills, text. No `sort`, no `JSON.stringify`, no `Object.entries`, no `matchMedia`, no `console.warn`.
- **LOD tiers** as a pure function `tier(pxPerBar, pxPerRow, layout.lod) → 'candle' | 'compact' | 'full'`:
  `candle` (< ~12 px/bar): candles only; `compact` (< ~40 px/bar or < 9 px/row): histogram/heat fills only, no glyphs; `full`: glyphs, measured and **clipped** (`ctx.save(); ctx.rect(); ctx.clip()` per lane, once per bar, not per cell). Tier changes are what the autoswitch should key off — it becomes a special case of LOD, not a separate viewport subsystem.
- Text: measure once via `TextMeasureCache` keyed by `(font, text)`; abbreviate until it fits `innerW − 2·pad`; never draw text wider than its cell.
- Hit testing: keep `bars[from..to]` row bands in `BarDerived`; hit test = binary search on x (bars are x-sorted) then binary search on y (rows are y-sorted) → O(log n) instead of O(cells).
- Drop the per-bar skip cache and `barMetricScope === 'perBar'` conditional caching entirely. If a real hot-path need appears, use an **offscreen layer per series** (draw to `OffscreenCanvas`, blit) — that is the correct retained-mode technique, not skipping draws.

### R3 → A real market-data model and a pure aggregation core

- `EnrichedCandle` gains `priceStep?: number` (per bar or series option `tickSize`); ingest snaps level prices to the step and rejects duplicates. Row bands = `[price − step/2, price + step/2]`, clamped to the pane; sparse levels leave visible gaps, as a footprint should. Grid step derives from `tickSize` and px/row, never hard-coded.
- One ingest boundary `normalizeBar(raw, {tickSize}) → { bar, issues[] }` replacing `sanitizeEnrichedCandle` + the ad-hoc checks in `apply-level-patch`, `chart-binding`, `data-mapping`: validates OHLC invariants, `time` finite/monotonic, `levels` shape, values finite, prices within `[low, high]` (issue, not silent clamp). Issues are returned **and** counted (metric hook), never only `console.warn`'d.
- Missing metric = `undefined` everywhere; renderer draws `placeholder` (default `''`) — never `0`.
- New `FootprintAggregator` (pure, deterministic, replayable): `Trade{time, price, size, side: 'buy'|'sell'|'unknown'}` → `EnrichedCandle` per `(timeframe, tickSize)` with `bid/ask/vol/delta`, cumulative delta, POC, value area (70 %), diagonal/stacked imbalance flags. Golden-file tests from recorded tapes. `FootprintDataAdapter` becomes the scheduler around it, not a bucketing queue that hands back raw ticks.
- `MAX_LEVELS_PER_BAR` becomes a **merge** (aggregate adjacent ticks into coarser `priceStep`) rather than a drop.

### R4 → One series for its lifetime; authoritative bar store in the binding

- `swapLayout(id)` ⇒ `series.applyOptions(resolveLayoutOptions(id))`. No `removeSeries`, no snapshot, no `onLayoutSwap` listeners, no `getRelayoutData`. Catalog compiled once; layouts resolved once and memoised.
- Binding owns a `BarStore` (`Map<time, EnrichedCandle>` + sorted `time[]`): mutations look up O(log n), apply on a **structural-sharing** copy (`mergeLevelsStructural` already exists), then `series.update(bar, isHistorical)`. Never `series.data()` on the hot path; never full `setData` for a single bar.
- Mutation scheduler coalesces by `candleId` per frame (last-writer-wins within revision rules) and exposes `onError(err, job)` + counters (`applied`, `stale`, `failed`, `queueDepth`).
- Viewport/LOD selection: pure `selectTier({pxPerBar, pxPerRow, containerWidth, layoutComplexity}) → tier` with hysteresis on `pxPerBar` only; no `baselineVisibleSpan`; ignore `clientWidth === 0`; `detach` cancels every scheduled callback including the initial double-rAF.
- Prune `BarDerived`, revision and flash maps on `setData` and when bars are dropped.

### R5 → Make the browser path the test of record

- CI on PR: `tsc --noEmit` (src **and** tests), eslint (install it), unit tests, **browser pixel tests** with LWC served from `node_modules` (not a deleted fork path), perf budget (`paint ≤ 4 ms` at 200 bars × 20 rows on CI hardware), `npm pack --dry-run`, types-consumer smoke (a `tsc` project importing every public subpath under `strict`).
- Golden-image tests must render **twice** and **after `update()`**, at three zoom tiers, for two price scales (FX 0.0001, BTC 5). Delete `footprint-renderer-per-bar-skip.spec.ts`.
- Property tests: aggregator idempotency (replay tape twice → identical bars), patch idempotency (`set` twice), revision monotonicity, `normalizeBar` never throws on fuzzed JSON except for documented shape errors.
- Un-ignore `docs/`; add `docs/context/CURRENT_STATE.md`, `docs/decisions/ADR-006-single-render-engine.md`, `ADR-007-bar-store-and-applyOptions-layout-swap.md`, `ADR-008-tick-size-and-aggregator.md`; retire `docs/BUG_REVIEW.md` into `docs/review/archive/`.

---

## 4. Phased plan with verification gates

Each step is independently shippable and has a rollback (previous npm version; feature flags where noted).

| Phase | Step | Verify |
|-------|------|--------|
| **0 — Stop the bleeding (days)** | Remove `skipDraw` path and the encoding test; hoist `levelMaxAbs` into bar-kind path; replace `setData` with `update(bar, true)` in `applyMutationToSeries`; prune `_lastRevisionByTime` / flash maps on `setData`; guard `clientWidth === 0`; cancel initial double-rAF on detach | New Puppeteer test: footprint pane lit-pixel count identical across 3 paints and ≥ 90 % after last-bar `update()`; `perf:mutations` shows O(1) per historical mutation; memleak smoke stable over 10k `setData` |
| **1 — Engineering system (1 week)** | Fix `tsc` on tests; add eslint; CI workflow (typecheck, unit, browser, pack); harness serves LWC from `node_modules`; un-ignore `docs/`; write CURRENT_STATE + ADR-006/007/008 (proposed) | CI green on a clean checkout; `verify:all` passes locally |
| **2 — Data model + ingest (1–2 weeks)** | `priceStep`/`tickSize`; `normalizeBar` boundary with issues channel; missing → `undefined`; row bands from tick size; grid from tick size; `MAX_LEVELS` merge | Property tests; golden images at FX/BTC scales show correct row heights and grid density; zero `console.warn` in hot path |
| **3 — Single engine + IR (2–3 weeks)** | `ResolvedLayout` IR; compile preset v1 and segment plan v1/v2 to it; `CellGridRenderer`; `BarDerived` cache; LOD tiers; clipping; O(log n) hit test; one hit-id codec | Pixel-parity tests against curated baselines for every catalog layout; paint budget met at 200/1000 visible bars; hover latency < 1 ms at 256 rows; delete both old renderers |
| **4 — Binding rewrite (1 week)** | TS `chart-binding`: `BarStore`, `applyOptions` swap, coalescing scheduler with counters, pure tier selector; remove `vendor/` copy step; single package name | Autoswitch test: zoom in/out 50× → layout ids deterministic given identical inputs; no series recreation (assert same handle); typed-consumer smoke passes |
| **5 — Aggregator + market features (2–3 weeks)** | `FootprintAggregator` (side-aware), cumulative delta, POC/VA, imbalance flags, session boundaries (UTC + exchange session rules), replay harness on recorded tapes | Golden tapes reproduce bit-for-bit; replay twice → identical; shadow-run against a known desk footprint export for one session |
| **6 — Polish for "best in class"** | Offscreen layer per series if profiling says so; WebGL text atlas only if measured need; accessibility (`aria-live` payload already designed); theming API with light/dark presets; docs site rebuilt from typed API | Perf dashboard in CI trending; user-visible docs match shipped API |

**Explicitly not doing:** a chart engine fork, a WebGL rewrite up front, opaque candle ids (ADR-0003 §2.1 stands), JSON Pointer paths.

---

## 5. Risks of the plan

| Risk | Mitigation |
|------|-----------|
| Phase 3 is a large diff on the renderer | Ship behind `engine: 'v2'` option for one minor version; pixel-parity suite gates removal of old renderers |
| `applyOptions`-based swap changes visual timing (no re-add flash) | Desired; document in migration note |
| `tickSize` becomes required for correct geometry | Default: infer from min positive level delta per bar with an `issue` emitted; explicit option recommended |
| Moving `lib/` to TS changes import paths for existing hosts | Keep subpath exports for one minor with deprecation warnings; codemod note in CHANGELOG |

---

## 6. Doc obligations after this review

- This file (new). `docs/` must be un-ignored for it to count.
- `docs/context/CURRENT_STATE.md` — missing; create at Phase 1 with the §4 table as "next steps".
- `docs/decisions/ADR-006..008` — proposed above.
- `docs/BUG_REVIEW.md` — mark superseded, move to `docs/review/archive/`.
- `docs/README.md` — remove reference to non-existent CI workflow; link this review.
