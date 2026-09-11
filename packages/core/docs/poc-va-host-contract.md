# POC / value-area — host coordinate contract (**HCP-030**)

This document defines **inputs and outputs at host boundaries** for point-of-control (POC) and value-area (VA) style **annotations** derived from footprint or OHLC context. It does **not** mandate any in-package algorithm (see **§Algorithms** / **HCP-031**).

---

## §NG1 (PRD)

**No exchange L2 reconstruction** inside `honeycomb-charts` helpers or renderer: volume-at-price style inputs are **already aggregated** into **`EnrichedCandle.levels`** (or host-side bins). The library never infers hidden liquidity or order-book depth.

---

## Host input / output types

```typescript
/** Single price row already aligned to the host’s tick grid. */
export interface FootprintPocHostLevelSample {
	readonly price: number;
	/** Non-negative host-computed weight (e.g. traded volume at price). */
	readonly weight: number;
}

/** One time bucket the host chooses for POC/VA (e.g. one session segment). */
export interface FootprintPocHostBarSlice {
	readonly time: number; // UTCTimestamp or aligned numeric time
	readonly levels: readonly FootprintPocHostLevelSample[];
}

/** Optional rolling parameters — algorithms may ignore fields they do not use. */
export interface FootprintPocHostParams {
	readonly valueAreaRatio?: number; // e.g. 0.7 for 70% VA
}

/** Result slots hosts paint as bands, lines, or labels (outside or inside LWC). */
export interface FootprintPocHostResult {
	readonly pocPrice: number;
	readonly vaHigh: number;
	readonly vaLow: number;
}

/**
 * Pure host or package-side function signature (future HCP-031):
 * `(bars, params) => FootprintPocHostResult | null`
 * — returns `null` when insufficient data.
 */
export type FootprintPocHostFn = (
	bars: readonly FootprintPocHostBarSlice[],
	params: FootprintPocHostParams,
) => FootprintPocHostResult | null;
```

---

## §Algorithms (**HCP-031**)

**v2.0.0:** No `src/poc-va` implementation ships in this tag. See [CHANGELOG](../CHANGELOG.md) **Deferred** for tracking. When implemented, this doc’s appendix should gain a **§Perf budget** table (max bars, max milliseconds) and unit tests for the chosen algorithm.
