import type { BitmapCoordinatesRenderingScope } from 'fancy-canvas';
import type { CanvasRenderingTarget2D } from 'fancy-canvas';
import type {
	Coordinate,
	CustomSeriesHitTestResult,
	ICustomSeriesPaneRenderer,
	PaneRendererCustomData,
	PriceToCoordinateConverter,
	Time,
} from 'lightweight-charts';

import { buildRowVerticalBands, type RowVerticalBand } from '../layout/row-geometry.js';
import { computeFootprintColumnCssSlots, type FootprintColumnCssSlot } from '../layout/footprint-column-css-slots.js';
import { optimalCandlestickWidth } from '../layout/optimal-column-width.js';
import type { GenericCellOverlay } from '../generic-footprint/model.js';
import type { HoneycombSeriesOptions, FootprintColumnDef } from '../options/footprint-series-options.js';
import { buildFootprintObjectId } from '../interaction/hit-id-codec.js';
import type { EnrichedCandle } from '../schema/types.js';
import { maxAbsBarMetricsVisibleWindow } from './bar-metric-scale.js';
import { BarDerivedCache, type BarDerived } from './bar-derived.js';
import { HitIndex, type HitCellEntry } from './hit-index.js';
import { resolveLodTier, resolveLodTierPolicy, type LodTier } from './lod-tier.js';
import { fitNumberText, fitText } from './text-fit.js';
import { TextMeasureCache } from './text-measure-cache.js';
import { resolveColumnStyleForCell } from '../rules/column-color-rules.js';
import { shouldDrawFootprintNumberGlyph } from './lod-number-glyph.js';

/**
 * Immediate-mode renderer for {@link HoneycombSeries} (ADR-007).
 *
 * LWC clears the pane canvas before every paint, so this renderer redraws every visible bar on every
 * `draw()`. Per-bar derived data (sorted levels, per-metric maxima) is memoised by candle identity in
 * {@link BarDerivedCache}; nothing else is cached across paints.
 */

/** @internal HC2-020 unit tests — override `Date.now()` for deterministic flash decay. */
let footprintCorrectionFlashClockMs: number | null = null;

export function setFootprintCorrectionFlashClockForTests(ms: number | null): void {
	footprintCorrectionFlashClockMs = ms;
}

function footprintCorrectionFlashNowMs(): number {
	return footprintCorrectionFlashClockMs ?? Date.now();
}

function footprintMotionFlashAllowed(): boolean {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		return true;
	}
	return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const CORRECTION_FLASH_DURATION_MS = 300;
const NORMALIZE_EPS = 1e-9;

/** @deprecated Hit cells now live in {@link HitIndex}; kept for public API compatibility. */
export interface FootprintHitCell {
	readonly x1: number;
	readonly y1: number;
	readonly x2: number;
	readonly y2: number;
	readonly cx: number;
	readonly cy: number;
	readonly objectId: string;
}

function isEnrichedCandle(d: unknown): d is EnrichedCandle<Time> {
	if (typeof d !== 'object' || d === null) {
		return false;
	}
	const open = (d as { open?: unknown }).open;
	return typeof open === 'number';
}

function alignBarWidth(barWidth: number, horizontalPixelRatio: number): number {
	let w = barWidth;
	if (w >= 2) {
		const wickWidth = Math.floor(horizontalPixelRatio);
		if ((wickWidth % 2) !== (w % 2)) {
			w--;
		}
	}
	return w;
}

function clampFont(px: number, minPx: number, maxPx: number): number {
	return Math.max(minPx, Math.min(maxPx, px));
}

function barAlignX(
	t: number,
	innerLeftB: number,
	innerRightB: number,
	barWidthB: number,
	mode: HoneycombSeriesOptions['barAlignMode']
): number {
	if (mode === 'leftOnly') {
		return innerLeftB;
	}
	if (mode === 'rightOnly') {
		return innerRightB - barWidthB;
	}
	if (mode === 'centered') {
		const center = (innerLeftB + innerRightB) * 0.5;
		return center - barWidthB * 0.5;
	}
	if (mode === 'positiveRightNegativeLeft') {
		return t >= 0 ? innerRightB - barWidthB : innerLeftB;
	}
	return t >= 0 ? innerLeftB : innerRightB - barWidthB;
}

/** Per-column-definition precomputation, memoised by column object identity. */
interface PreparedColumn {
	/** `cellOverlays` sorted by zOrder (stable), empty when none. */
	readonly overlays: readonly GenericCellOverlay[];
	readonly topOverlayId: string;
}

const preparedColumns = new WeakMap<FootprintColumnDef, PreparedColumn>();

function prepareColumn(col: FootprintColumnDef): PreparedColumn {
	let p = preparedColumns.get(col);
	if (p === undefined) {
		const ovs = col.cellOverlays;
		const overlays = ovs === undefined || ovs.length === 0
			? []
			: [...ovs].sort((a, b) => (a.zOrder ?? 0) - (b.zOrder ?? 0));
		p = { overlays, topOverlayId: overlays.length === 0 ? '__cell__' : overlays[overlays.length - 1]!.id };
		preparedColumns.set(col, p);
	}
	return p;
}

function drawCellBandOverlays(
	ctx: CanvasRenderingContext2D,
	overlays: readonly GenericCellOverlay[],
	x1b: number,
	y1b: number,
	wB: number,
	hB: number
): void {
	for (const ov of overlays) {
		if (ov.kind !== 'cellBand') {
			continue;
		}
		const alpha = ov.opacity ?? 1;
		if (alpha <= 0) {
			continue;
		}
		const prevAlpha = ctx.globalAlpha;
		ctx.globalAlpha = alpha;
		ctx.fillStyle = ov.fill;
		ctx.fillRect(x1b, y1b, wB, hB);
		ctx.globalAlpha = prevAlpha;
	}
}

function columnDefForSlot(options: HoneycombSeriesOptions, slot: FootprintColumnCssSlot): FootprintColumnDef {
	const cols = slot.segment === 'L' ? options.left.columns : options.right.columns;
	const col = cols[slot.columnIndex];
	if (col === undefined) {
		throw new RangeError('Invalid FootprintColumnCssSlot index');
	}
	return col;
}

interface FootprintBarPaintContext {
	readonly scope: BitmapCoordinatesRenderingScope;
	readonly bar: NonNullable<PaneRendererCustomData<Time, EnrichedCandle<Time>>['bars'][number]>;
	readonly d: EnrichedCandle<Time>;
	readonly derived: BarDerived;
	readonly options: HoneycombSeriesOptions;
	readonly slotCss: number;
	readonly slotBitmap: number;
	readonly windowMax: ReadonlyMap<string, number> | null;
	readonly priceToCoord: PriceToCoordinateConverter;
	readonly priceStep: number | undefined;
}

export class FootprintRenderer implements ICustomSeriesPaneRenderer {
	private _data: PaneRendererCustomData<Time, EnrichedCandle<Time>> | null = null;
	private _options: HoneycombSeriesOptions | null = null;
	private readonly _hits = new HitIndex();
	private readonly _textMeasure = new TextMeasureCache();
	private readonly _derived = new BarDerivedCache();
	private readonly _lastRevisionForFlash = new Map<unknown, number>();
	private readonly _flashStartMsByTime = new Map<unknown, number>();
	/** Evaluated once per `update()` — `matchMedia` is not free and must not run per bar. */
	private _flashAllowed = true;

	/** Drop all per-series transient state (series teardown). */
	public clearPerBarLayoutCache(): void {
		this._lastRevisionForFlash.clear();
		this._flashStartMsByTime.clear();
		this._hits.clear();
	}

	/** @internal HC1-012 unit tests — `TextMeasureCache` miss counter (actual `ctx.measureText` calls). */
	public resetTextMeasureDiagnosticsForTests(): void {
		this._textMeasure.resetMeasureMissCountForTests();
	}

	/** @internal HC1-012 unit tests */
	public getTextMeasureMissCountForTests(): number {
		return this._textMeasure.getMeasureMissCountForTests();
	}

	/** @internal HC2-020 — overlay strength in **[0, 1]** for a bar `time` (UTC / `BusinessDay` key). */
	public getCorrectionFlashOverlayAlphaForTests(time: unknown): number {
		const options = this._options;
		if (options === null) {
			return 0;
		}
		return this._correctionFlashAlphaForTime(time, options);
	}

	/** Whether any correction flash is still decaying (hosts may use this to schedule repaints). */
	public hasActiveCorrectionFlash(): boolean {
		if (this._flashStartMsByTime.size === 0) {
			return false;
		}
		const now = footprintCorrectionFlashNowMs();
		for (const start of this._flashStartMsByTime.values()) {
			if (now - start < CORRECTION_FLASH_DURATION_MS) {
				return true;
			}
		}
		return false;
	}

	public update(data: PaneRendererCustomData<Time, EnrichedCandle<Time>>, options: HoneycombSeriesOptions): void {
		this._data = data;
		this._options = options;
		this._flashAllowed = options.correctionFlash === 'subtle' ? footprintMotionFlashAllowed() : false;
		this._advanceCorrectionFlashOnRevisions();
	}

	public draw(
		target: CanvasRenderingTarget2D,
		priceConverter: PriceToCoordinateConverter,
		isHovered: boolean,
		hitTestData?: unknown
	): void {
		void isHovered;
		void hitTestData;
		target.useBitmapCoordinateSpace(scope => this._drawImpl(scope, priceConverter));
	}

	public hitTest(
		x: Coordinate,
		y: Coordinate,
		priceConverter: PriceToCoordinateConverter
	): CustomSeriesHitTestResult | null {
		void priceConverter;
		const hit = this._hits.hitTest(x, y);
		if (hit === null) {
			return null;
		}
		return { distance: hit.distance, objectId: hit.objectId, type: 'custom' };
	}

	private _resolveWindowMax(
		data: PaneRendererCustomData<Time, EnrichedCandle<Time>>,
		options: HoneycombSeriesOptions,
		from: number,
		to: number
	): ReadonlyMap<string, number> | null {
		if (options.barMetricScope !== 'perVisibleWindow') {
			return null;
		}
		const barMetricIds = new Set<string>();
		for (const side of [options.left, options.right]) {
			for (const col of side.columns) {
				if (col.visible && col.kind === 'bar') {
					barMetricIds.add(col.metricId);
				}
			}
		}
		if (barMetricIds.size === 0) {
			return null;
		}
		const levelLists: EnrichedCandle<Time>['levels'][] = [];
		for (let j = from; j < to; j++) {
			const dd = data.bars[j]?.originalData;
			if (isEnrichedCandle(dd)) {
				levelLists.push(dd.levels);
			}
		}
		return maxAbsBarMetricsVisibleWindow(levelLists, barMetricIds);
	}

	private _renderOneVisibleBar(paint: FootprintBarPaintContext): void {
		const { scope, bar, d, derived, options, slotCss, slotBitmap, windowMax, priceToCoord, priceStep } = paint;
		const { horizontalPixelRatio: hpr, verticalPixelRatio: vpr, context: ctx } = scope;
		const centerCssX = bar.x;

		const columnSlots = computeFootprintColumnCssSlots(
			centerCssX,
			slotCss,
			options.layoutDirection,
			options.left,
			options.right
		);

		const bands = buildRowVerticalBands(d, derived.levelsAsc, priceToCoord, priceStep);

		let rowCssPx: number | null = null;
		if (bands.length > 0) {
			const first = bands[0]!;
			const last = bands[bands.length - 1]!;
			const span = Math.max(first.bottomPx, last.bottomPx) - Math.min(first.topPx, last.topPx);
			rowCssPx = span / bands.length;
		}
		const tier: LodTier = resolveLodTier(slotCss, rowCssPx, resolveLodTierPolicy(options.lodTiers));

		if (options.candleZOrder === 'behind' || tier === 'candle') {
			this._drawCandleChrome(scope, centerCssX, slotBitmap, d, options, priceToCoord);
		}
		if (tier === 'candle') {
			this._drawCorrectionFlashOverlay(scope, d, options, columnSlots, bands);
			return;
		}

		const hitBar = this._hits.beginBar(centerCssX - slotCss * 0.5, centerCssX + slotCss * 0.5);
		const fontFamily = options.fontFamily;

		for (const slot of columnSlots) {
			const col = columnDefForSlot(options, slot);
			const prepared = prepareColumn(col);
			const colLeft = slot.colLeftCss;
			const colRight = slot.colRightCss;
			const x1b = Math.round(colLeft * hpr);
			const x2b = Math.round(colRight * hpr);
			const colWB = Math.max(1, x2b - x1b);
			const pad = 1;
			const innerLeft = colLeft + pad;
			const innerRight = colRight - pad;
			const innerW = Math.max(0, innerRight - innerLeft);
			const innerLeftB = innerLeft * hpr;
			const innerRightB = innerRight * hpr;
			const innerWB = Math.max(0, innerRightB - innerLeftB);
			const rows: HitCellEntry[] = [];

			// Per-bar histogram denominator for bar-kind columns (hoisted: O(L) per bar, not O(L²)).
			const barDenom = col.kind === 'bar'
				? Math.max(
					NORMALIZE_EPS,
					options.barMetricScope === 'perBar' ? derived.maxAbs(col.metricId) : (windowMax?.get(col.metricId) ?? 0)
				)
				: 0;

			for (const band of bands) {
				const cellTop = band.topPx;
				const cellBottom = band.bottomPx;
				const cellH = cellBottom - cellTop;
				if (cellH < options.minCellHeightPx * 0.25) {
					continue;
				}
				const y1b = Math.round(cellTop * vpr);
				const y2b = Math.round(cellBottom * vpr);
				const cellHB = Math.max(1, y2b - y1b);

				ctx.fillStyle = 'rgba(128,128,128,0.08)';
				ctx.fillRect(x1b, y1b, colWB, cellHB);

				if (prepared.overlays.length > 0) {
					drawCellBandOverlays(ctx, prepared.overlays, x1b, y1b, colWB, cellHB);
				}

				const cellStyle = resolveColumnStyleForCell(col, band.row.values);
				const value = band.row.values[col.metricId];

				if (col.kind === 'number') {
					const hist = cellStyle.numberHistogram;
					if (hist !== undefined) {
						const src = band.row.values[hist.sourceMetricId];
						const denom = derived.maxAbs(hist.sourceMetricId);
						if (src !== undefined && denom > 0) {
							const frac = Math.min(1, Math.abs(src) / denom);
							const bw = Math.floor(innerWB * frac);
							const bh = Math.max(1, Math.floor((cellH * 0.5) * vpr));
							const by = (cellTop + cellH * 0.5) * vpr - bh * 0.5;
							const bx = hist.direction === 'left' ? innerLeftB : innerRightB - bw;
							ctx.fillStyle = hist.color;
							ctx.fillRect(bx, by, bw, bh);
						}
					}
					if (tier === 'full') {
						const widthBoundPx = innerW / 3.3;
						const fontPx = clampFont(
							Math.floor(Math.min(cellH * 0.75, widthBoundPx)),
							options.minFontPx,
							options.maxFontPx
						);
						const hasGlyphWidthBudget = !options.lodOmitNumberGlyphs || innerW >= fontPx * 1.6;
						const drawGlyph =
							hasGlyphWidthBudget &&
							shouldDrawFootprintNumberGlyph(cellH, options.minFontPx, options.maxFontPx, options.lodOmitNumberGlyphs);
						if (drawGlyph) {
							const fontB = fontPx * vpr;
							ctx.font = `${fontB}px ${fontFamily}`;
							const fontKey = `${fontB}|${fontFamily}`;
							const text = value === undefined
								? fitText(ctx, this._textMeasure, fontKey, col.placeholder ?? '', innerWB)
								: fitNumberText(ctx, this._textMeasure, fontKey, value, innerWB);
							if (text !== '') {
								ctx.fillStyle = cellStyle.textColor ?? '#d1d4dc';
								ctx.fillText(text, innerLeftB, (cellTop + cellH * 0.72) * vpr);
							}
						}
					}
				} else if (value !== undefined) {
					const t = Math.max(-1, Math.min(1, value / barDenom));
					const bw = Math.floor(innerWB * Math.abs(t));
					if (bw > 0) {
						const bh = Math.max(1, Math.floor((cellH * 0.35) * vpr));
						const bx = barAlignX(t, innerLeftB, innerRightB, bw, options.barAlignMode);
						const by = (cellTop + cellH * 0.5) * vpr - bh * 0.5;
						ctx.fillStyle = t >= 0
							? (cellStyle.barPositiveColor ?? '#26a69a')
							: (cellStyle.barNegativeColor ?? '#ef5350');
						ctx.fillRect(bx, by, bw, bh);
					}
				}

				const outline = cellStyle.cellOutline;
				if (outline !== undefined) {
					const lw = Math.max(1, outline.widthPx * Math.min(hpr, vpr));
					const inset = lw * 0.5;
					ctx.strokeStyle = outline.color;
					ctx.lineWidth = lw;
					ctx.strokeRect(x1b + inset, y1b + inset, Math.max(0, colWB - lw), Math.max(0, cellHB - lw));
				}

				rows.push({
					y1: cellTop,
					y2: cellBottom,
					objectId: buildFootprintObjectId({
						logicalBarIndex: bar.time,
						price: band.row.price,
						metricId: col.metricId,
						segment: slot.segment,
						overlayId: prepared.topOverlayId,
					}),
				});
			}
			hitBar.addColumn(colLeft, colRight, rows);
		}

		if (options.candleZOrder === 'outlineFront') {
			this._drawCandleChrome(scope, centerCssX, slotBitmap, d, options, priceToCoord);
		}

		this._drawCorrectionFlashOverlay(scope, d, options, columnSlots, bands);
	}

	private _correctionFlashAlphaForTime(time: unknown, options: HoneycombSeriesOptions): number {
		if (options.correctionFlash !== 'subtle') {
			return 0;
		}
		const start = this._flashStartMsByTime.get(time);
		if (start === undefined) {
			return 0;
		}
		const elapsed = footprintCorrectionFlashNowMs() - start;
		if (elapsed >= CORRECTION_FLASH_DURATION_MS) {
			return 0;
		}
		return 1 - elapsed / CORRECTION_FLASH_DURATION_MS;
	}

	private _pruneExpiredFlash(now: number): void {
		for (const [t, start] of this._flashStartMsByTime) {
			if (now - start >= CORRECTION_FLASH_DURATION_MS) {
				this._flashStartMsByTime.delete(t);
			}
		}
	}

	/**
	 * Track revisions for **all** bars (not only visible ones) so a correction on an off-screen bar is
	 * not mistaken for a first sighting when scrolled into view. The map is bounded: once it grows past
	 * the current data set it is rebuilt from the bars actually present (handles `setData` shrink).
	 */
	private _advanceCorrectionFlashOnRevisions(): void {
		const data = this._data;
		const options = this._options;
		if (data === null || options === null) {
			return;
		}
		const now = footprintCorrectionFlashNowMs();
		this._pruneExpiredFlash(now);
		const bars = data.bars;
		if (this._lastRevisionForFlash.size > bars.length * 2 + 256) {
			const live = new Set<unknown>();
			for (const b of bars) {
				const d = b.originalData;
				if (isEnrichedCandle(d)) {
					live.add(d.time);
				}
			}
			for (const t of this._lastRevisionForFlash.keys()) {
				if (!live.has(t)) {
					this._lastRevisionForFlash.delete(t);
				}
			}
		}
		const flashOn = options.correctionFlash === 'subtle' && this._flashAllowed;
		for (const bar of bars) {
			const d = bar.originalData;
			if (!isEnrichedCandle(d)) {
				continue;
			}
			const rev = d.revision;
			if (typeof rev !== 'number' || !Number.isFinite(rev)) {
				continue;
			}
			const t = d.time;
			const prev = this._lastRevisionForFlash.get(t);
			if (prev === rev) {
				continue;
			}
			if (flashOn && prev !== undefined && rev > prev) {
				this._flashStartMsByTime.set(t, now);
			}
			this._lastRevisionForFlash.set(t, rev);
		}
	}

	private _drawCorrectionFlashOverlay(
		scope: BitmapCoordinatesRenderingScope,
		d: EnrichedCandle<Time>,
		options: HoneycombSeriesOptions,
		columnSlots: readonly FootprintColumnCssSlot[],
		bands: readonly RowVerticalBand[]
	): void {
		const alpha = this._correctionFlashAlphaForTime(d.time, options);
		if (alpha <= 0 || bands.length === 0 || columnSlots.length === 0) {
			return;
		}
		let x1 = Infinity;
		let x2 = -Infinity;
		let y1 = Infinity;
		let y2 = -Infinity;
		for (const s of columnSlots) {
			x1 = Math.min(x1, s.colLeftCss);
			x2 = Math.max(x2, s.colRightCss);
		}
		for (const b of bands) {
			y1 = Math.min(y1, b.topPx);
			y2 = Math.max(y2, b.bottomPx);
		}
		if (!(x1 < x2) || !(y1 < y2)) {
			return;
		}
		const { horizontalPixelRatio, verticalPixelRatio, context: ctx } = scope;
		const x1b = Math.round(x1 * horizontalPixelRatio);
		const x2b = Math.round(x2 * horizontalPixelRatio);
		const y1b = Math.round(y1 * verticalPixelRatio);
		const y2b = Math.round(y2 * verticalPixelRatio);
		ctx.fillStyle = `rgba(255, 204, 128, ${0.14 * alpha})`;
		ctx.fillRect(x1b, y1b, Math.max(1, x2b - x1b), Math.max(1, y2b - y1b));
	}

	private _drawImpl(scope: BitmapCoordinatesRenderingScope, priceToCoord: PriceToCoordinateConverter): void {
		const data = this._data;
		const options = this._options;
		this._hits.clear();
		if (data === null || options === null || data.visibleRange === null) {
			return;
		}

		const { horizontalPixelRatio } = scope;
		const { from, to } = data.visibleRange;

		const windowMax = this._resolveWindowMax(data, options, from, to);

		const effectiveBarSpacing = data.barSpacing * Math.max(1, data.conflationFactor);
		const slotBitmap = alignBarWidth(optimalCandlestickWidth(effectiveBarSpacing, horizontalPixelRatio), horizontalPixelRatio);
		const slotCss = slotBitmap / horizontalPixelRatio;
		const seriesTick = options.tickSize !== undefined && options.tickSize > 0 ? options.tickSize : undefined;

		for (let i = from; i < to; i++) {
			const bar = data.bars[i];
			if (bar === undefined) {
				continue;
			}
			const d = bar.originalData;
			if (!isEnrichedCandle(d)) {
				continue;
			}
			const priceStep = d.priceStep !== undefined && d.priceStep > 0 ? d.priceStep : seriesTick;
			this._renderOneVisibleBar({
				scope,
				bar,
				d,
				derived: this._derived.get(d),
				options,
				slotCss,
				slotBitmap,
				windowMax,
				priceToCoord,
				priceStep,
			});
		}
	}

	private _drawCandleChrome(
		scope: BitmapCoordinatesRenderingScope,
		centerCssX: number,
		slotBitmap: number,
		d: EnrichedCandle<Time>,
		options: HoneycombSeriesOptions,
		priceToCoord: PriceToCoordinateConverter
	): void {
		if (!options.bodyVisible && !options.wicksVisible) {
			return;
		}
		const { horizontalPixelRatio, verticalPixelRatio, context: ctx } = scope;
		const yO = priceToCoord(d.open);
		const yH = priceToCoord(d.high);
		const yL = priceToCoord(d.low);
		const yC = priceToCoord(d.close);
		if (yO === null || yH === null || yL === null || yC === null) {
			return;
		}
		const xMid = Math.round(centerCssX * horizontalPixelRatio);
		const xLeft = Math.round((centerCssX - slotBitmap / horizontalPixelRatio * 0.35) * horizontalPixelRatio);
		const xRight = Math.round((centerCssX + slotBitmap / horizontalPixelRatio * 0.35) * horizontalPixelRatio);
		const top = Math.round(Math.min(yH, yL) * verticalPixelRatio);
		const bottom = Math.round(Math.max(yH, yL) * verticalPixelRatio);
		const bodyTop = Math.round(Math.min(yO, yC) * verticalPixelRatio);
		const bodyBot = Math.round(Math.max(yO, yC) * verticalPixelRatio);
		const bull = d.close >= d.open;
		const wickColor = bull
			? (options.candleStyle.bullWickColor ?? options.candleStyle.wickColor)
			: (options.candleStyle.bearWickColor ?? options.candleStyle.wickColor);

		ctx.strokeStyle = wickColor;
		ctx.lineWidth = Math.max(1, Math.floor(horizontalPixelRatio));
		if (options.wicksVisible) {
			if (options.bodyVisible) {
				if (top < bodyTop) {
					ctx.beginPath();
					ctx.moveTo(xMid, top);
					ctx.lineTo(xMid, bodyTop);
					ctx.stroke();
				}
				if (bodyBot < bottom) {
					ctx.beginPath();
					ctx.moveTo(xMid, bodyBot);
					ctx.lineTo(xMid, bottom);
					ctx.stroke();
				}
			} else {
				ctx.beginPath();
				ctx.moveTo(xMid, top);
				ctx.lineTo(xMid, bottom);
				ctx.stroke();
			}
		}
		if (options.bodyVisible) {
			ctx.fillStyle = bull ? options.candleStyle.bullBodyFill : options.candleStyle.bearBodyFill;
			ctx.strokeStyle = bull
				? options.candleStyle.bullBodyBorder
				: options.candleStyle.bearBodyBorder;
			ctx.fillRect(xLeft, bodyTop, xRight - xLeft, Math.max(1, bodyBot - bodyTop));
			ctx.strokeRect(xLeft, bodyTop, xRight - xLeft, Math.max(1, bodyBot - bodyTop));
		}
	}
}
