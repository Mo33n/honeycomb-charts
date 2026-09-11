import { numberCellTextCandidates } from './format-cell-text.js';
import type { TextMeasureCache } from './text-measure-cache.js';

/**
 * Pick the widest textual representation of `value` that fits inside `maxWidthPx` (measured, cached).
 * Returns `''` when even the shortest abbreviation overflows — callers must draw nothing rather than
 * spill glyphs into a neighbour cell (review C-3). `ctx.font` must already be set.
 */
export function fitNumberText(
	ctx: CanvasRenderingContext2D,
	cache: TextMeasureCache,
	fontKey: string,
	value: number,
	maxWidthPx: number
): string {
	if (!(maxWidthPx > 0)) {
		return '';
	}
	for (const c of numberCellTextCandidates(value)) {
		if (cache.measure(ctx, `${fontKey}|${c}`, c) <= maxWidthPx) {
			return c;
		}
	}
	return '';
}

/** Same as {@link fitNumberText} for arbitrary strings: returns the string, or `''` when it does not fit. */
export function fitText(
	ctx: CanvasRenderingContext2D,
	cache: TextMeasureCache,
	fontKey: string,
	text: string,
	maxWidthPx: number
): string {
	if (!(maxWidthPx > 0) || text.length === 0) {
		return '';
	}
	return cache.measure(ctx, `${fontKey}|${text}`, text) <= maxWidthPx ? text : '';
}
