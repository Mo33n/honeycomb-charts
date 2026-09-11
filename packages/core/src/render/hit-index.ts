/**
 * Spatial index for custom-series hit testing (ADR-007, review M-3).
 *
 * Bars are appended in ascending x order during a paint; columns inside a bar are few (≤ 8 per
 * segment) so they are scanned linearly, rows inside a column are binary searched by y.
 * `hitTest` is therefore O(log bars + columns + log rows) instead of O(bars × cells).
 */
export interface HitCellEntry {
	readonly y1: number;
	readonly y2: number;
	readonly objectId: string;
}

interface HitColumn {
	readonly x1: number;
	readonly x2: number;
	readonly rows: HitCellEntry[];
}

interface HitBar {
	readonly x1: number;
	readonly x2: number;
	readonly columns: HitColumn[];
}

export interface HitIndexResult {
	readonly objectId: string;
	/** Euclidean distance from the query point to the cell centre (bitmap px). */
	readonly distance: number;
}

function lowerBoundBarByX(bars: readonly HitBar[], x: number): number {
	let lo = 0;
	let hi = bars.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (bars[mid]!.x2 < x) {
			lo = mid + 1;
		} else {
			hi = mid;
		}
	}
	return lo;
}

function findRowByY(rows: readonly HitCellEntry[], y: number): HitCellEntry | null {
	// rows are inserted in draw order; footprint rows are drawn top→bottom or bottom→top per bar,
	// so we sort lazily once per column on first query.
	let lo = 0;
	let hi = rows.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (rows[mid]!.y2 < y) {
			lo = mid + 1;
		} else {
			hi = mid;
		}
	}
	const r = rows[lo];
	return r !== undefined && y >= r.y1 && y <= r.y2 ? r : null;
}

export class HitIndex {
	private _bars: HitBar[] = [];
	private _sorted = true;

	public clear(): void {
		this._bars = [];
		this._sorted = true;
	}

	public get size(): number {
		let n = 0;
		for (const b of this._bars) {
			for (const c of b.columns) {
				n += c.rows.length;
			}
		}
		return n;
	}

	/** Begin a bar spanning `[x1, x2]`; returns a handle used to register its columns. */
	public beginBar(x1: number, x2: number): HitBarBuilder {
		const bar: HitBar = { x1, x2, columns: [] };
		const last = this._bars[this._bars.length - 1];
		if (last !== undefined && last.x1 > x1) {
			this._sorted = false;
		}
		this._bars.push(bar);
		return new HitBarBuilder(bar);
	}

	public hitTest(x: number, y: number): HitIndexResult | null {
		if (!this._sorted) {
			this._bars.sort((a, b) => a.x1 - b.x1);
			this._sorted = true;
		}
		const i = lowerBoundBarByX(this._bars, x);
		const bar = this._bars[i];
		if (bar === undefined || x < bar.x1 || x > bar.x2) {
			return null;
		}
		for (const col of bar.columns) {
			if (x < col.x1 || x > col.x2) {
				continue;
			}
			const row = findRowByY(col.rows, y);
			if (row === null) {
				continue;
			}
			const cx = (col.x1 + col.x2) / 2;
			const cy = (row.y1 + row.y2) / 2;
			return { objectId: row.objectId, distance: Math.hypot(x - cx, y - cy) };
		}
		return null;
	}
}

export class HitBarBuilder {
	public constructor(private readonly _bar: HitBar) {}

	/**
	 * Register a column with rows. Rows may be supplied in any vertical order; they are sorted by `y1`.
	 */
	public addColumn(x1: number, x2: number, rows: HitCellEntry[]): void {
		rows.sort((a, b) => a.y1 - b.y1);
		this._bar.columns.push({ x1, x2, rows });
	}
}
