/**
 * Per-bar derived data shared by all renderers (ADR-007).
 *
 * Renderers must not re-sort levels or re-scan metrics on every paint. `BarDerivedCache` memoizes
 * the derivation per **candle object identity** (WeakMap), so a bar is re-derived exactly when the
 * host hands the series a new object for that time (setData / update), and memory is reclaimed
 * automatically when the series drops the bar — no explicit pruning by `time` is required.
 */
import type { EnrichedCandle, FootprintLevelRow } from '../schema/types.js';

function isSortedAscUnique(levels: readonly FootprintLevelRow[]): boolean {
	for (let i = 1; i < levels.length; i++) {
		if (!(levels[i]!.price > levels[i - 1]!.price)) {
			return false;
		}
	}
	return true;
}

export class BarDerived {
	/** Levels sorted ascending by price. Shares the input array when it is already sorted. */
	public readonly levelsAsc: readonly FootprintLevelRow[];
	private readonly _maxAbs = new Map<string, number>();
	private readonly _sum = new Map<string, number>();
	private readonly _poc = new Map<string, number>();
	private readonly _sumAllAbs = new Map<string, number>();

	public constructor(public readonly candle: EnrichedCandle<unknown>) {
		this.levelsAsc = isSortedAscUnique(candle.levels)
			? candle.levels
			: [...candle.levels].sort((a, b) => a.price - b.price);
	}

	/** `max(|v|)` of `metricId` across rows; `0` when the metric is absent everywhere. */
	public maxAbs(metricId: string): number {
		const hit = this._maxAbs.get(metricId);
		if (hit !== undefined) {
			return hit;
		}
		let m = 0;
		for (const l of this.levelsAsc) {
			const v = l.values[metricId];
			if (v !== undefined) {
				const a = Math.abs(v);
				if (a > m) {
					m = a;
				}
			}
		}
		this._maxAbs.set(metricId, m);
		return m;
	}

	/** Signed sum of `metricId` across rows (missing rows contribute nothing). */
	public sum(metricId: string): number {
		const hit = this._sum.get(metricId);
		if (hit !== undefined) {
			return hit;
		}
		let s = 0;
		for (const l of this.levelsAsc) {
			const v = l.values[metricId];
			if (v !== undefined) {
				s += v;
			}
		}
		this._sum.set(metricId, s);
		return s;
	}

	/** Sum of `|v|` across rows. */
	public sumAbs(metricId: string): number {
		const hit = this._sumAllAbs.get(metricId);
		if (hit !== undefined) {
			return hit;
		}
		let s = 0;
		for (const l of this.levelsAsc) {
			const v = l.values[metricId];
			if (v !== undefined) {
				s += Math.abs(v);
			}
		}
		this._sumAllAbs.set(metricId, s);
		return s;
	}

	/** Index (into `levelsAsc`) of the row with the largest `metricId` value, or `-1` when none present. */
	public pocIndex(metricId: string): number {
		const hit = this._poc.get(metricId);
		if (hit !== undefined) {
			return hit;
		}
		let best = -1;
		let bestV = -Infinity;
		for (let i = 0; i < this.levelsAsc.length; i++) {
			const v = this.levelsAsc[i]!.values[metricId];
			if (v !== undefined && v > bestV) {
				bestV = v;
				best = i;
			}
		}
		this._poc.set(metricId, best);
		return best;
	}

	/** Whether any row carries `metricId`. */
	public hasMetric(metricId: string): boolean {
		for (const l of this.levelsAsc) {
			if (l.values[metricId] !== undefined) {
				return true;
			}
		}
		return false;
	}
}

export class BarDerivedCache {
	private readonly _byCandle = new WeakMap<EnrichedCandle<unknown>, BarDerived>();

	public get(candle: EnrichedCandle<unknown>): BarDerived {
		let d = this._byCandle.get(candle);
		if (d === undefined) {
			d = new BarDerived(candle);
			this._byCandle.set(candle, d);
		}
		return d;
	}
}
