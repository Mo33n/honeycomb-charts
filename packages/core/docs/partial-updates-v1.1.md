# Partial footprint level updates (v1.1 — RFC §5.9)

This document is normative for **`honeycomb-charts` v1.1** partial row updates. MVP continues to support full-bar `setData` / `update`; partial updates are **additive**.

## Sequence (host → series)

```mermaid
sequenceDiagram
	participant Host
	participant API as applyFootprintLevelPatch
	participant Series as ISeriesApi Custom
	Host->>API: time, price, values patch (+ optional revision)
	API->>Series: data()
	Series-->>API: current bars
	API->>API: merge row + sanitizeEnrichedCandle
	API->>Series: update(merged candle)
```

## §Primary API

The **only** supported public entry point for merging sparse metrics into one `(time, price)` row is:

| Export | Module |
|--------|--------|
| **`applyFootprintLevelPatch`** | `honeycomb-charts` (`src/pipeline/apply-level-patch.ts`) |
| **`ApplyFootprintLevelPatchInput`** | type of the second argument |
| **`FootprintPatchSeriesApi`** | minimal `series` surface (`data` \| `update` \| `options`) |

Hosts pass the **`ISeriesApi<'Custom', …>`** instance returned by `chart.addCustomSeries(new HoneycombSeries(), …)` (it satisfies `FootprintPatchSeriesApi`).

**Threading:** call `applyFootprintLevelPatch` only from the same synchronous context that owns the chart (typically the browser main thread). Do not interleave concurrent calls from workers against the same `series`.

## §Interleaving with `setData`

- The library **does not** queue patches vs `setData`.
- **`setData` replaces** the in-memory series array; any patch that relied on bar indices from **before** `setData` must be recomputed after `setData` resolves.
- **Recommended contract:** finish `setData`, then apply patches, or use patches **only** on bars you know still exist (`series.data()` lookup by `time`).

## §Adapter (Path B — `IFootprintDataAdapter`)

Today, `FootprintDataAdapter.flushAggregated` delivers **ticks**; the host sink typically builds a **full** `EnrichedCandle` and calls `series.update` (see `examples/path-b`).

| Path | Partial update |
|------|------------------|
| **A** (server-enriched) | Host may call **`applyFootprintLevelPatch`** when only one price row changed. |
| **B** (adapter/ticks) | Host sink may call **`applyFootprintLevelPatch`** instead of rebuilding the entire `levels` array when the delta is one row (optional optimization). |

The adapter interface is **unchanged** in v1.1; mapping patch vs full bar is a **host composition** choice.

## Merge rules (normative)

1. **Visible metrics only:** patch keys must appear in a **visible** column (`metricId`) on **left** or **right** segment; other keys are **ignored** (no throw).
2. **Non-finite numbers** in the patch are skipped (same spirit as `sanitizeEnrichedCandle`).
3. **`revision`:** optional. If provided, it must be **≥** the bar’s existing `revision` when one exists; otherwise a **`RangeError`** is thrown. If omitted, the existing `revision` is preserved. **Equal** revision (`new === existing`) is allowed and still applies value merges (idempotent host retries).
4. **New price row:** if no row exists for `price`, a row is **appended** when at least one patch key survives filtering and the bar is below **`MAX_LEVELS_PER_BAR`**; otherwise **`RangeError`**.
5. **Whitespace** logical bars cannot be patched — **`TypeError`**.

## See also

- `tests/apply-level-patch.spec.ts` — unit coverage.
- [RFC-footprint-charts-implementation.md](../../../RFC-footprint-charts-implementation.md) §5.9.
