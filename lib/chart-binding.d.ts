/** Typed surface for `lib/chart-binding.mjs` (review L-5). */
export function addHoneycombLayoutSeries(
	chart: unknown,
	layoutId: string,
	catalog: unknown,
	hc: unknown,
	userSeriesOptions?: Record<string, unknown>
): unknown;

export function createHoneycombChartBinding(
	chart: unknown,
	catalog: unknown,
	hc: unknown,
	initialLayoutId: string,
	bindingOptions?: Record<string, unknown>
): {
	readonly layoutId: string;
	readonly series: unknown;
	readonly lastRevisionByCandleId: Map<number | string, number>;
	readonly profileHostLayoutId: string | null;
	readonly segmentPlanVersion: number;
	readonly hasColumnOverlays: boolean;
	readonly hasProfileSelector: boolean;
	applyMutationToBar(
		candleId: number | string,
		batch: { readonly revision?: number; readonly ops: readonly unknown[] },
		ctx?: { strictRevision?: boolean; mode?: 'update' | 'setData' }
	): { applied: true } | { applied: false; reason: 'stale_revision' };
	swapLayout(nextLayoutId: string): unknown;
	getRelayoutData(): unknown[];
	onLayoutSwap(listener: () => void): () => void;
	onViewportWidthCss(widthCss: number): string | null;
};

export function applyMutationToSeries(
	series: unknown,
	candleId: number | string,
	batch: { readonly revision?: number; readonly ops: readonly unknown[] },
	ctx?: {
		lastRevisionByCandleId?: Map<number | string, number>;
		strictRevision?: boolean;
		mode?: 'update' | 'setData';
	}
): { applied: true } | { applied: false; reason: 'stale_revision' };
