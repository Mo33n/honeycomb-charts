import type { EnrichedCandle, FootprintLevelRow } from '../schema/types.js';

export interface RowVerticalBand {
	readonly topPx: number;
	readonly bottomPx: number;
	readonly row: FootprintLevelRow;
}

export type PriceToY = (price: number) => number | null;

function isSortedAsc(levels: readonly FootprintLevelRow[]): boolean {
	for (let i = 1; i < levels.length; i++) {
		if (levels[i]!.price < levels[i - 1]!.price) {
			return false;
		}
	}
	return true;
}

/**
 * Maps each footprint row to a vertical band.
 *
 * - With a known `priceStep` (bar `priceStep` or series `tickSize`), each row occupies
 *   `[price - step/2, price + step/2]`, so sparse rows leave visible gaps and no row is stretched
 *   to cover neighbours (ADR-008).
 * - Without a step, bands span the midpoints between adjacent sorted prices, extended to the bar's
 *   `[low, high]` range (legacy geometry).
 *
 * `levels` may be pre-sorted (no copy is made in that case). Pure geometry; conflation is the host's
 * concern (RFC §5.5).
 */
export function buildRowVerticalBands(
	candle: EnrichedCandle<unknown>,
	levels: readonly FootprintLevelRow[],
	priceToY: PriceToY,
	priceStep?: number
): readonly RowVerticalBand[] {
	if (levels.length === 0) {
		return [];
	}

	const low = candle.low;
	const high = candle.high;
	const sorted = isSortedAsc(levels) ? levels : [...levels].sort((a, b) => a.price - b.price);
	const bands: RowVerticalBand[] = [];
	const step = priceStep !== undefined && Number.isFinite(priceStep) && priceStep > 0 ? priceStep : undefined;

	for (let i = 0; i < sorted.length; i++) {
		const row = sorted[i]!;
		let pTop: number;
		let pBot: number;
		if (step !== undefined) {
			const half = step / 2;
			// Clamp to the bar range padded by half a step so edge rows keep full height.
			pTop = Math.min(row.price + half, Math.max(high, row.price) + half);
			pBot = Math.max(row.price - half, Math.min(low, row.price) - half);
		} else {
			const upperPriceRaw = i < sorted.length - 1
				? (row.price + sorted[i + 1]!.price) * 0.5
				: Math.max(row.price, high);
			const lowerPriceRaw = i > 0
				? (sorted[i - 1]!.price + row.price) * 0.5
				: Math.min(row.price, low);
			const upperPrice = Math.min(Math.max(upperPriceRaw, low), high);
			const lowerPrice = Math.min(Math.max(lowerPriceRaw, low), high);
			pTop = Math.max(upperPrice, lowerPrice);
			pBot = Math.min(upperPrice, lowerPrice);
		}

		const y1 = priceToY(pTop);
		const y2 = priceToY(pBot);
		if (y1 === null || y2 === null) {
			continue;
		}
		bands.push({
			topPx: Math.min(y1, y2),
			bottomPx: Math.max(y1, y2),
			row,
		});
	}

	return bands;
}
