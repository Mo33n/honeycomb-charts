import type { CustomData } from 'lightweight-charts';

/**
 * One price row inside an enriched candle. `values` is sparse: missing `metricId`
 * keys render as empty unless the column defines a {@link FootprintColumnDef.placeholder}.
 * A missing metric is **never** treated as `0` by the renderers (ADR-008).
 */
export interface FootprintLevelRow {
	readonly price: number;
	/** Sparse metric values keyed by stable `metricId` (RFC §5.2). */
	readonly values: Readonly<Record<string, number>>;
	readonly flags?: readonly string[];
}

/**
 * Server- or client-enriched OHLC bar with optional footprint levels.
 *
 * Time axis (PRD / RFC §5.2):
 * - compress (default): omit logical points for removed buckets; the time scale collapses like a standard series.
 * - retainGap: supply CustomSeriesWhitespaceData-shaped points (no OHLC) or whitespace rows so the clock keeps continuity; pair with filteredBarTimeAxis: 'retainGap'.
 *
 * Invariants enforced by {@link sanitizeEnrichedCandle} / {@link normalizeEnrichedCandle}:
 * `high >= max(open, close)`, `low <= min(open, close)`, level prices finite and unique, values finite.
 */
export interface EnrichedCandle<HorzScaleItem = unknown> extends CustomData<HorzScaleItem> {
	readonly open: number;
	readonly high: number;
	readonly low: number;
	readonly close: number;
	readonly levels: readonly FootprintLevelRow[];
	/** Last-writer-wins corrections when the same `time` is updated with a higher revision. */
	readonly revision?: number;
	/**
	 * Instrument tick size (price distance between adjacent footprint rows) for this bar.
	 * When set, each row occupies `[price - priceStep/2, price + priceStep/2]` and sparse rows leave
	 * visible gaps (ADR-008). When omitted, renderers fall back to neighbour-midpoint geometry.
	 */
	readonly priceStep?: number;
}

/** Machine-readable data-quality issue reported by the ingest boundary (never only `console.warn`). */
export interface FootprintDataIssue {
	readonly code:
		| 'NON_FINITE_VALUE'
		| 'NON_FINITE_REVISION'
		| 'OHLC_RANGE_REPAIRED'
		| 'DUPLICATE_PRICE_MERGED'
		| 'PRICE_OUTSIDE_RANGE'
		| 'LEVELS_MERGED_TO_STEP'
		| 'LEVELS_CLAMPED'
		| 'PRICE_OFF_STEP';
	readonly message: string;
	readonly price?: number;
	readonly metricId?: string;
}
