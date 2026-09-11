export interface FormatNumberCellOptions {
	readonly maxChars: number;
}

function trimFixed(v: number, digits: number): string {
	const s = v.toFixed(digits);
	return digits > 0 ? s.replace(/\.?0+$/, '') : s;
}

function abbreviateMagnitude(n: number, digits: number): string {
	const sign = n < 0 ? '-' : '';
	const v = Math.abs(n);
	if (v >= 1e12) {
		return `${sign}${trimFixed(v / 1e12, digits)}T`;
	}
	if (v >= 1e9) {
		return `${sign}${trimFixed(v / 1e9, digits)}B`;
	}
	if (v >= 1e6) {
		return `${sign}${trimFixed(v / 1e6, digits)}M`;
	}
	if (v >= 1e3) {
		return `${sign}${trimFixed(v / 1e3, digits)}K`;
	}
	return `${sign}${trimFixed(v, digits)}`;
}

/**
 * Ordered, shortest-last candidate strings for a numeric cell. Consumers pick the first that fits
 * (by character budget — {@link formatNumberCellText} — or by measured pixel width — `fitNumberText`).
 */
export function numberCellTextCandidates(value: number): readonly string[] {
	const raw = Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000);
	const out = [raw];
	const push = (s: string): void => {
		if (out[out.length - 1] !== s) {
			out.push(s);
		}
	};
	if (!Number.isInteger(value)) {
		push(trimFixed(value, 1));
		push(trimFixed(value, 0));
	}
	push(abbreviateMagnitude(value, 1));
	push(abbreviateMagnitude(value, 0));
	return out;
}

/** PRD C9 — abbreviate / ellipsis when text overflows a character budget. */
export function formatNumberCellText(value: number, options: FormatNumberCellOptions): string {
	const candidates = numberCellTextCandidates(value);
	for (const c of candidates) {
		if (c.length <= options.maxChars) {
			return c;
		}
	}
	if (options.maxChars <= 1) {
		return '…';
	}
	const shortest = candidates[candidates.length - 1]!;
	return `${shortest.slice(0, Math.max(0, options.maxChars - 1))}…`;
}
