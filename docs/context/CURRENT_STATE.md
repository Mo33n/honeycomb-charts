# Current State — Honeycomb

**Updated:** 2026-09-12 · **Owner:** Marcus Chen / Sterling

## What changed

Production-grade remediation of the 2026-09-11 deep review (C-1..C-5, H-1..H-5, M/L items).

- **Immediate-mode render:** `FootprintRenderer` no longer skip-caches paints (LWC clears the pane every frame). `BarDerivedCache` (WeakMap by candle identity), LOD tiers, measured text-fit, `HitIndex`.
- **Schema (ADR-008):** `priceStep` / `tickSize`, issues channel, OHLC repair, overflow **merge** (not drop), missing metric stays missing.
- **Generic renderer:** derived cache, tick grid, theme heatmap/ratio/divider, LOD, clipping, O(log n) hit test.
- **Binding:** compile-once, `applyOptions` swap when available, `series.update(bar, historical)`, coalescing scheduler with `stats`/`onError`.
- **Viewport:** skip `clientWidth === 0`, cancel initial double-rAF on detach, keep zoom baseline across swap.
- **Aggregator:** side-aware ticks → bid/ask/vol/delta.

## Decisions

- [ADR-006](../decisions/ADR-006-immediate-mode-renderer.md) — no skip-draw cache
- [ADR-007](../decisions/ADR-007-shared-render-core.md) — BarDerived + LOD + HitIndex
- [ADR-008](../decisions/ADR-008-price-step-and-issues.md) — tick geometry + ingest issues

## Open questions

- Graphics PNG baselines will drift (text-fit + LOD + tick bands). Re-record with `UPDATE_GRAPHICS=1` after visual sign-off.
- Full `BarStore` on the binding (avoid `series.data()` alloc) is optional follow-up; mutations use `update(bar, true)` now.

## Next recommended step

Consumers: pin `github:Mo33n/honeycomb-charts#v0.1.5&path:packages/core` and reinstall. Re-record graphics baselines after visual sign-off (`UPDATE_GRAPHICS=1`).

## Active hypotheses

None. Remediation traces to review `docs/review/2026-09-11-deep-review-and-remediation-plan.md`.
