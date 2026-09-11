/**
 * Level-of-detail tiers shared by both renderers (ADR-007, review C-3).
 *
 * - `candle`  — only the OHLC candle is drawn (bar slot too narrow for any cell content).
 * - `compact` — cell fills / bars / heatmaps drawn, **no text**.
 * - `full`    — everything, with text fitted and clipped to its cell.
 */
export type LodTier = 'candle' | 'compact' | 'full';

export interface LodTierPolicy {
	/** Bar slots at or below this CSS width draw only the candle. */
	readonly candleMaxPxPerBar: number;
	/** Bar slots at or below this CSS width (but above `candleMaxPxPerBar`) omit text. */
	readonly compactMaxPxPerBar: number;
	/** Rows shorter than this (CSS px) omit text regardless of bar width. */
	readonly compactMaxRowPx: number;
}

export const defaultLodTierPolicy: LodTierPolicy = {
	candleMaxPxPerBar: 8,
	compactMaxPxPerBar: 24,
	compactMaxRowPx: 7,
};

export function resolveLodTierPolicy(partial: Partial<LodTierPolicy> | undefined): LodTierPolicy {
	if (partial === undefined) {
		return defaultLodTierPolicy;
	}
	return {
		candleMaxPxPerBar: partial.candleMaxPxPerBar ?? defaultLodTierPolicy.candleMaxPxPerBar,
		compactMaxPxPerBar: partial.compactMaxPxPerBar ?? defaultLodTierPolicy.compactMaxPxPerBar,
		compactMaxRowPx: partial.compactMaxRowPx ?? defaultLodTierPolicy.compactMaxRowPx,
	};
}

/**
 * @param slotCssPx     bar slot width in CSS px (bar spacing × conflation factor)
 * @param rowCssPx      typical row height in CSS px for the bar, or `null` when unknown / no rows
 */
export function resolveLodTier(slotCssPx: number, rowCssPx: number | null, policy: LodTierPolicy): LodTier {
	if (slotCssPx <= policy.candleMaxPxPerBar) {
		return 'candle';
	}
	if (slotCssPx <= policy.compactMaxPxPerBar) {
		return 'compact';
	}
	if (rowCssPx !== null && rowCssPx < policy.compactMaxRowPx) {
		return 'compact';
	}
	return 'full';
}
