/**
 * Pure tick → footprint-level aggregator (ADR-008 / review Phase 5).
 *
 * Maps aggressor side onto bid/ask/vol/delta. Does not invent a 0 for a missing side.
 */
import type { EnrichedCandle, FootprintLevelRow } from '../schema/types.js';
import { isBuyOrAskSide, isSellOrBidSide, isValidFootprintTick, type FootprintTickLike } from './footprint-tick.js';

export interface FootprintAggregatorOptions {
	/** Snap prices to this step before bucketing. When omitted, each distinct price is its own row. */
	readonly priceStep?: number;
	/** Anchor for step rounding (default 0). */
	readonly priceAnchor?: number;
}

export interface AggregateTicksResult {
	readonly levels: readonly FootprintLevelRow[];
	readonly droppedTicks: number;
}

function snapPrice(price: number, step: number | undefined, anchor: number): number {
	if (step === undefined || !(step > 0)) {
		return price;
	}
	return anchor + Math.round((price - anchor) / step) * step;
}

function add(values: Record<string, number>, key: string, delta: number): void {
	values[key] = (values[key] ?? 0) + delta;
}

/**
 * Fold a tape of ticks into sparse footprint rows: `bid`, `ask`, `vol`, `delta` (= ask − bid).
 * Invalid ticks are skipped (counted in `droppedTicks`).
 */
export function aggregateTicksToLevels(
	ticks: readonly FootprintTickLike[],
	options?: FootprintAggregatorOptions
): AggregateTicksResult {
	const step = options?.priceStep !== undefined && options.priceStep > 0 ? options.priceStep : undefined;
	const anchor = options?.priceAnchor ?? 0;
	const byPrice = new Map<number, Record<string, number>>();
	let droppedTicks = 0;

	for (const tick of ticks) {
		if (!isValidFootprintTick(tick)) {
			droppedTicks += 1;
			continue;
		}
		const size = tick.size ?? 1;
		if (size === 0) {
			continue;
		}
		const price = snapPrice(tick.price, step, anchor);
		let values = byPrice.get(price);
		if (values === undefined) {
			values = {};
			byPrice.set(price, values);
		}
		add(values, 'vol', size);
		if (isBuyOrAskSide(tick.side)) {
			add(values, 'ask', size);
			add(values, 'delta', size);
		} else if (isSellOrBidSide(tick.side)) {
			add(values, 'bid', size);
			add(values, 'delta', -size);
		}
	}

	const levels: FootprintLevelRow[] = [...byPrice.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([price, values]) => ({ price, values }));

	return { levels, droppedTicks };
}

export interface AggregateBarInput<HorzScaleItem> {
	readonly time: HorzScaleItem;
	readonly open: number;
	readonly high: number;
	readonly low: number;
	readonly close: number;
	readonly ticks: readonly FootprintTickLike[];
	readonly revision?: number;
	readonly priceStep?: number;
}

/** Build a sanitized-shape candle from OHLC + ticks. Does not run {@link sanitizeEnrichedCandle}. */
export function aggregateTicksToCandle<HorzScaleItem>(
	input: AggregateBarInput<HorzScaleItem>
): EnrichedCandle<HorzScaleItem> {
	const { levels } = aggregateTicksToLevels(input.ticks, { priceStep: input.priceStep });
	return {
		time: input.time,
		open: input.open,
		high: input.high,
		low: input.low,
		close: input.close,
		levels,
		...(input.revision !== undefined ? { revision: input.revision } : {}),
		...(input.priceStep !== undefined ? { priceStep: input.priceStep } : {}),
	};
}
