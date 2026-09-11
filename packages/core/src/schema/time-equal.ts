/**
 * Time-axis equality for LWC `UTCTimestamp` (number) and `BusinessDay` `{year,month,day}`.
 * Strict `===` misses BusinessDay object identity across `setData` / `update` copies.
 */
export function timesEqual(a: unknown, b: unknown): boolean {
	if (a === b) {
		return true;
	}
	if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
		const A = a as { year?: unknown; month?: unknown; day?: unknown };
		const B = b as { year?: unknown; month?: unknown; day?: unknown };
		if (typeof A.year === 'number' && typeof B.year === 'number') {
			return A.year === B.year && A.month === B.month && A.day === B.day;
		}
	}
	return false;
}
