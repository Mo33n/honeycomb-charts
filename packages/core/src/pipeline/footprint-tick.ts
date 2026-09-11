export type FootprintTradeSide = 'buy' | 'sell' | 'bid' | 'ask';

export interface FootprintTickLike {
	readonly time: number;
	readonly price: number;
	readonly size?: number;
	/**
	 * Aggressor / book side. `buy`/`ask` accumulate ask volume; `sell`/`bid` accumulate bid volume.
	 * When omitted, the tick is treated as unsigned volume only (no bid/ask/delta).
	 */
	readonly side?: FootprintTradeSide;
}

export type FootprintBarKeyFn = (tick: FootprintTickLike) => number;

export function isBuyOrAskSide(side: FootprintTradeSide | undefined): boolean {
	return side === 'buy' || side === 'ask';
}

export function isSellOrBidSide(side: FootprintTradeSide | undefined): boolean {
	return side === 'sell' || side === 'bid';
}

/** Finite time + price; size when present must be finite and ≥ 0. */
export function isValidFootprintTick(tick: unknown): tick is FootprintTickLike {
	if (typeof tick !== 'object' || tick === null) {
		return false;
	}
	const t = tick as FootprintTickLike;
	if (!Number.isFinite(t.time) || !Number.isFinite(t.price)) {
		return false;
	}
	if (t.size !== undefined && (!Number.isFinite(t.size) || t.size < 0)) {
		return false;
	}
	if (t.side !== undefined && t.side !== 'buy' && t.side !== 'sell' && t.side !== 'bid' && t.side !== 'ask') {
		return false;
	}
	return true;
}
