import type {
	CustomSeriesWhitespaceData,
	CustomSeriesPricePlotValues,
	ICustomSeriesPaneView,
	PaneRendererCustomData,
	Time,
} from 'lightweight-charts';

import { defaultHoneycombSeriesOptions, type HoneycombSeriesOptions, type FootprintRevisionEvent } from '../options/footprint-series-options.js';
import { FootprintRenderer } from '../render/footprint-renderer.js';
import type { EnrichedCandle } from '../schema/types.js';

function isEnrichedCandle(d: unknown): d is EnrichedCandle<Time> {
	if (typeof d !== 'object' || d === null) {
		return false;
	}
	const open = (d as { open?: unknown }).open;
	return typeof open === 'number';
}

export interface HoneycombSeriesCallbacks {
	readonly onRevision?: (event: FootprintRevisionEvent<unknown>) => void;
	/** Host hook to request a chart paint while a correction flash is decaying. */
	readonly requestRepaint?: () => void;
}

export class HoneycombSeries implements ICustomSeriesPaneView<Time, EnrichedCandle<Time>, HoneycombSeriesOptions> {
	private readonly _renderer = new FootprintRenderer();
	private readonly _lastRevisionByTime = new Map<unknown, number>();
	private readonly _onRevision: HoneycombSeriesCallbacks['onRevision'];
	private readonly _requestRepaint: HoneycombSeriesCallbacks['requestRepaint'];
	private _flashRaf: ReturnType<typeof setTimeout> | number | null = null;

	public constructor(callbacks?: HoneycombSeriesCallbacks) {
		this._onRevision = callbacks?.onRevision;
		this._requestRepaint = callbacks?.requestRepaint;
	}

	public priceValueBuilder(plotRow: EnrichedCandle<Time>): CustomSeriesPricePlotValues {
		return [plotRow.high, plotRow.low, plotRow.close];
	}

	public isWhitespace(data: EnrichedCandle<Time> | CustomSeriesWhitespaceData<Time>): data is CustomSeriesWhitespaceData<Time> {
		return !isEnrichedCandle(data);
	}

	public renderer(): FootprintRenderer {
		return this._renderer;
	}

	public update(data: PaneRendererCustomData<Time, EnrichedCandle<Time>>, options: HoneycombSeriesOptions): void {
		const onRevision = this._onRevision ?? options.onRevision;
		if (onRevision !== undefined) {
			if (this._lastRevisionByTime.size > data.bars.length * 2 + 256) {
				const live = new Set<unknown>();
				for (const b of data.bars) {
					const d = b.originalData;
					if (isEnrichedCandle(d)) {
						live.add(d.time);
					}
				}
				for (const t of this._lastRevisionByTime.keys()) {
					if (!live.has(t)) {
						this._lastRevisionByTime.delete(t);
					}
				}
			}
			for (const bar of data.bars) {
				const d = bar.originalData;
				if (!isEnrichedCandle(d) || d.revision === undefined) {
					continue;
				}
				const t = d.time;
				const prev = this._lastRevisionByTime.get(t);
				if (prev !== undefined && d.revision <= prev) {
					continue;
				}
				this._lastRevisionByTime.set(t, d.revision);
				onRevision({ time: t, revision: d.revision, previousRevision: prev });
			}
		}
		this._renderer.update(data, options);
		this._scheduleFlashRepaint();
	}

	public defaultOptions(): HoneycombSeriesOptions {
		return defaultHoneycombSeriesOptions;
	}

	public destroy(): void {
		this._lastRevisionByTime.clear();
		this._renderer.clearPerBarLayoutCache();
		if (this._flashRaf !== null) {
			if (typeof cancelAnimationFrame === 'function' && typeof this._flashRaf === 'number') {
				cancelAnimationFrame(this._flashRaf);
			} else {
				clearTimeout(this._flashRaf);
			}
			this._flashRaf = null;
		}
	}

	private _scheduleFlashRepaint(): void {
		if (this._requestRepaint === undefined || this._flashRaf !== null) {
			return;
		}
		if (!this._renderer.hasActiveCorrectionFlash()) {
			return;
		}
		const tick = (): void => {
			this._flashRaf = null;
			this._requestRepaint?.();
			if (this._renderer.hasActiveCorrectionFlash()) {
				this._scheduleFlashRepaint();
			}
		};
		if (typeof requestAnimationFrame === 'function') {
			this._flashRaf = requestAnimationFrame(tick);
		} else {
			this._flashRaf = setTimeout(tick, 16);
		}
	}
}
