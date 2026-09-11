import type { EnrichedCandle, FootprintDataIssue, FootprintLevelRow } from './types.js';
import { pricesEqual } from './price-level-match.js';

/** PM / RFC cap: supported tier ≤256 rows per bar. Overflow is **merged** to a coarser step, not dropped (ADR-008). */
export const MAX_LEVELS_PER_BAR = 256;

export interface SanitizeFootprintOptions {
	readonly maxLevels?: number;
	/** Overrides `raw.priceStep`. Used for row geometry and for overflow merging. */
	readonly priceStep?: number;
	/**
	 * When more than `maxLevels` rows arrive, merge adjacent rows into a coarser step (default **true**).
	 * When false (or when no step is known), rows nearest the OHLC mid are kept and the rest dropped.
	 */
	readonly mergeOverflow?: boolean;
}

export interface SanitizeFootprintResult<HorzScaleItem> {
	readonly candle: EnrichedCandle<HorzScaleItem>;
	/** Rows dropped by the nearest-mid clamp (0 when overflow was merged). */
	readonly droppedLevels: number;
	/** Rows folded into coarser rows by overflow merge or duplicate-price merge. */
	readonly mergedLevels: number;
	/** Structured issues (machine readable). */
	readonly issues: readonly FootprintDataIssue[];
	/** `issues.map(i => i.message)` — kept for backwards compatibility. */
	readonly warnings: readonly string[];
}

function isFiniteNumber(n: unknown): n is number {
	return typeof n === 'number' && Number.isFinite(n);
}

function sumValues(a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): Record<string, number> {
	const out: Record<string, number> = { ...a };
	for (const [k, v] of Object.entries(b)) {
		out[k] = (out[k] ?? 0) + v;
	}
	return out;
}

function mergeFlags(a: readonly string[] | undefined, b: readonly string[] | undefined): readonly string[] | undefined {
	if (a === undefined) {
		return b;
	}
	if (b === undefined) {
		return a;
	}
	return [...new Set([...a, ...b])];
}

function sanitizeLevel(row: FootprintLevelRow, index: number, issues: FootprintDataIssue[]): FootprintLevelRow {
	if (typeof row !== 'object' || row === null) {
		throw new TypeError(`FootprintLevelRow at index ${index} must be an object`);
	}
	if (!isFiniteNumber(row.price)) {
		throw new TypeError(`FootprintLevelRow.price at index ${index} must be a finite number`);
	}
	if (typeof row.values !== 'object' || row.values === null) {
		throw new TypeError(`FootprintLevelRow.values at price ${row.price} must be an object`);
	}
	const nextValues: Record<string, number> = {};
	for (const [k, v] of Object.entries(row.values)) {
		if (!isFiniteNumber(v)) {
			issues.push({
				code: 'NON_FINITE_VALUE',
				message: `Dropped non-finite value for metric "${k}" at price ${row.price}`,
				price: row.price,
				metricId: k,
			});
			continue;
		}
		nextValues[k] = v;
	}
	return {
		price: row.price,
		values: nextValues,
		...(row.flags !== undefined ? { flags: row.flags } : {}),
	};
}

/** Smallest positive gap between adjacent sorted prices, or `undefined` when fewer than two distinct prices. */
export function inferPriceStep(sortedAscPrices: readonly number[]): number | undefined {
	let step = Infinity;
	for (let i = 1; i < sortedAscPrices.length; i++) {
		const d = sortedAscPrices[i]! - sortedAscPrices[i - 1]!;
		if (d > 0 && d < step) {
			step = d;
		}
	}
	return Number.isFinite(step) ? step : undefined;
}

/** Fold sorted rows into buckets of `step` anchored at the first row's price; values are summed. */
export function mergeLevelsToStep(sortedAsc: readonly FootprintLevelRow[], step: number): FootprintLevelRow[] {
	if (sortedAsc.length === 0 || !(step > 0)) {
		return [...sortedAsc];
	}
	const anchor = sortedAsc[0]!.price;
	const out: FootprintLevelRow[] = [];
	let bucketKey = Number.NaN;
	for (const row of sortedAsc) {
		const key = Math.round((row.price - anchor) / step);
		if (key === bucketKey) {
			const prev = out[out.length - 1]!;
			out[out.length - 1] = {
				price: prev.price,
				values: sumValues(prev.values, row.values),
				...(mergeFlags(prev.flags, row.flags) !== undefined ? { flags: mergeFlags(prev.flags, row.flags)! } : {}),
			};
			continue;
		}
		bucketKey = key;
		out.push({
			price: anchor + key * step,
			values: { ...row.values },
			...(row.flags !== undefined ? { flags: row.flags } : {}),
		});
	}
	return out;
}

/**
 * Validates, repairs and normalizes an enriched candle for the renderer (PRD C6 / RFC §5.2, ADR-008).
 *
 * - Throws `TypeError` on non-recoverable shape errors (non-finite OHLC, non-array `levels`, non-object `values`).
 * - Repairs `high`/`low` to cover `open`/`close` (issue `OHLC_RANGE_REPAIRED`).
 * - Sorts rows ascending by price and merges duplicate prices by summing values.
 * - Merges overflow (> `maxLevels`) to a coarser step when a step is known; otherwise clamps nearest OHLC mid.
 * - Never rewrites a missing metric to `0`.
 */
export function sanitizeEnrichedCandle<HorzScaleItem>(
	raw: EnrichedCandle<HorzScaleItem>,
	options?: SanitizeFootprintOptions
): SanitizeFootprintResult<HorzScaleItem> {
	if (typeof raw !== 'object' || raw === null) {
		throw new TypeError('EnrichedCandle must be an object');
	}
	const maxLevels = Math.max(1, Math.floor(options?.maxLevels ?? MAX_LEVELS_PER_BAR));
	const mergeOverflow = options?.mergeOverflow ?? true;
	const issues: FootprintDataIssue[] = [];

	if (!isFiniteNumber(raw.open) || !isFiniteNumber(raw.high) || !isFiniteNumber(raw.low) || !isFiniteNumber(raw.close)) {
		throw new TypeError('EnrichedCandle OHLC fields must be finite numbers');
	}
	if ((raw as { time?: unknown }).time === undefined || (raw as { time?: unknown }).time === null) {
		throw new TypeError('EnrichedCandle.time is required');
	}
	if (!Array.isArray(raw.levels)) {
		throw new TypeError('EnrichedCandle.levels must be an array');
	}

	const bodyHigh = Math.max(raw.open, raw.close);
	const bodyLow = Math.min(raw.open, raw.close);
	const high = Math.max(raw.high, raw.low, bodyHigh);
	const low = Math.min(raw.low, raw.high, bodyLow);
	if (high !== raw.high || low !== raw.low) {
		issues.push({
			code: 'OHLC_RANGE_REPAIRED',
			message: `Repaired OHLC range: high ${raw.high}→${high}, low ${raw.low}→${low}`,
		});
	}

	const explicitStepRaw = options?.priceStep ?? raw.priceStep;
	const explicitStep = isFiniteNumber(explicitStepRaw) && explicitStepRaw > 0 ? explicitStepRaw : undefined;

	let levels = raw.levels.map((l, i) => sanitizeLevel(l, i, issues));
	levels.sort((a, b) => a.price - b.price);

	// Duplicate prices → merged (summed values).
	let mergedLevels = 0;
	if (levels.length > 1) {
		const dedup: FootprintLevelRow[] = [levels[0]!];
		for (let i = 1; i < levels.length; i++) {
			const row = levels[i]!;
			const prev = dedup[dedup.length - 1]!;
			if (pricesEqual(prev.price, row.price)) {
				mergedLevels += 1;
				issues.push({
					code: 'DUPLICATE_PRICE_MERGED',
					message: `Merged duplicate level at price ${row.price}`,
					price: row.price,
				});
				const flags = mergeFlags(prev.flags, row.flags);
				dedup[dedup.length - 1] = {
					price: prev.price,
					values: sumValues(prev.values, row.values),
					...(flags !== undefined ? { flags } : {}),
				};
				continue;
			}
			dedup.push(row);
		}
		levels = dedup;
	}

	if (explicitStep !== undefined) {
		const tol = explicitStep * 1e-6;
		for (const row of levels) {
			const rem = Math.abs(((row.price - low) / explicitStep) % 1);
			if (rem > tol && Math.abs(rem - 1) > tol) {
				issues.push({
					code: 'PRICE_OFF_STEP',
					message: `Level price ${row.price} is not aligned to priceStep ${explicitStep}`,
					price: row.price,
				});
			}
		}
	}

	for (const row of levels) {
		if (row.price < low || row.price > high) {
			issues.push({
				code: 'PRICE_OUTSIDE_RANGE',
				message: `Level price ${row.price} lies outside bar range [${low}, ${high}]`,
				price: row.price,
			});
		}
	}

	let droppedLevels = 0;
	let resultStep = explicitStep;
	if (levels.length > maxLevels) {
		const baseStep = explicitStep ?? inferPriceStep(levels.map(l => l.price));
		if (mergeOverflow && baseStep !== undefined) {
			const factor = Math.ceil(levels.length / maxLevels);
			const coarse = baseStep * factor;
			const before = levels.length;
			levels = mergeLevelsToStep(levels, coarse);
			mergedLevels += before - levels.length;
			resultStep = coarse;
			issues.push({
				code: 'LEVELS_MERGED_TO_STEP',
				message: `Merged ${before} levels into ${levels.length} rows at priceStep ${coarse}`,
			});
		}
		if (levels.length > maxLevels) {
			const before = levels.length;
			const mid = (high + low) / 2;
			const kept = [...levels]
				.sort((a, b) => Math.abs(a.price - mid) - Math.abs(b.price - mid))
				.slice(0, maxLevels)
				.sort((a, b) => a.price - b.price);
			droppedLevels = before - kept.length;
			levels = kept;
			issues.push({
				code: 'LEVELS_CLAMPED',
				message: `Clamped levels from ${before} to ${maxLevels} (kept rows nearest OHLC mid)`,
			});
		}
	}

	let revision: number | undefined;
	if (raw.revision !== undefined) {
		if (isFiniteNumber(raw.revision)) {
			revision = raw.revision;
		} else {
			issues.push({ code: 'NON_FINITE_REVISION', message: 'Ignored non-finite revision' });
		}
	}

	const candle: EnrichedCandle<HorzScaleItem> = {
		...raw,
		open: raw.open,
		high,
		low,
		close: raw.close,
		levels,
		...(revision !== undefined ? { revision } : {}),
		...(resultStep !== undefined ? { priceStep: resultStep } : {}),
	};
	if (revision === undefined && 'revision' in candle) {
		delete (candle as { revision?: number }).revision;
	}
	if (resultStep === undefined && 'priceStep' in candle) {
		delete (candle as { priceStep?: number }).priceStep;
	}

	return { candle, droppedLevels, mergedLevels, issues, warnings: issues.map(i => i.message) };
}

/** Alias with the ingest-boundary name used in ADR-008. */
export const normalizeEnrichedCandle = sanitizeEnrichedCandle;
