/**
 * Bounded per-frame application of {@link applyMutationToSeries} (CT-P1-12).
 * @module honeycomb/lib/mutation-scheduler
 */
import { applyMutationToSeries } from './chart-binding.mjs';

/**
 * @param {{
 *   maxOpsPerFrame?: number;
 *   requestAnimationFrame?: (cb: () => void) => unknown;
 * }} [options]
 */
function defaultRaf(cb) {
	if (typeof globalThis.requestAnimationFrame === 'function') {
		return globalThis.requestAnimationFrame(cb);
	}
	return /** @type {ReturnType<typeof setTimeout>} */ (setTimeout(cb, 0));
}

/**
 * Queues per-bar mutation batches and drains up to **`maxOpsPerFrame`** per animation frame (browser)
 * or timer fallback (Node). Same-candle pushes coalesce into one job before apply.
 *
 * @param {{ get: () => unknown }} seriesHandle invoked each flush (supports `swapLayout`)
 * @param {Map<number | string, number>} lastRevisionByCandleId shared map (e.g. chart binding’s map)
 * @param {{
 *   maxOpsPerFrame?: number;
 *   requestAnimationFrame?: (cb: () => void) => unknown;
 *   onError?: (err: unknown, job: { candleId: number | string }) => void;
 * }} [options]
 */
export function createMutationApplyScheduler(seriesHandle, lastRevisionByCandleId, options = {}) {
	const maxOpsPerFrame = options.maxOpsPerFrame ?? 64;
	const raf = options.requestAnimationFrame ?? defaultRaf;
	const onError =
		options.onError ??
		((err) => {
			console.warn('[Honeycomb] applyMutationToSeries failed', err);
		});
	/** @type {Array<{ candleId: number | string; batch: { revision?: number; ops: unknown[] }; ctx?: { strictRevision?: boolean; mode?: 'update' | 'setData' } }>} */
	const queue = [];
	let flushScheduled = false;
	let destroyed = false;
	const stats = { applied: 0, failed: 0, coalesced: 0, pushed: 0 };

	function flush() {
		if (destroyed) {
			return;
		}
		flushScheduled = false;
		const series = seriesHandle.get();
		if (!series) {
			if (queue.length > 0) {
				flushScheduled = true;
				raf(flush);
			}
			return;
		}
		let used = 0;
		while (queue.length > 0 && used < maxOpsPerFrame) {
			const job = queue.shift();
			if (!job) {
				break;
			}
			try {
				applyMutationToSeries(series, job.candleId, job.batch, {
					...job.ctx,
					lastRevisionByCandleId,
				});
				stats.applied += 1;
			} catch (err) {
				stats.failed += 1;
				onError(err, { candleId: job.candleId });
			}
			used += 1;
		}
		if (queue.length > 0) {
			flushScheduled = true;
			raf(flush);
		}
	}

	function schedule() {
		if (flushScheduled || destroyed) {
			return;
		}
		flushScheduled = true;
		raf(flush);
	}

	return {
		/**
		 * @param {number | string} candleId
		 * @param {{ revision?: number; ops: readonly unknown[] }} batch
		 * @param {{ strictRevision?: boolean; mode?: 'update' | 'setData' }} [ctx]
		 */
		push(candleId, batch, ctx) {
			if (destroyed) {
				return;
			}
			stats.pushed += 1;
			const last = queue[queue.length - 1];
			const canCoalesce =
				last !== undefined &&
				last.candleId === candleId &&
				last.batch.revision === undefined &&
				batch.revision === undefined &&
				(last.ctx?.mode ?? 'update') === (ctx?.mode ?? 'update') &&
				Boolean(last.ctx?.strictRevision) === Boolean(ctx?.strictRevision);
			if (canCoalesce) {
				last.batch.ops.push(...batch.ops);
				stats.coalesced += 1;
				schedule();
				return;
			}
			queue.push({ candleId, batch: { revision: batch.revision, ops: batch.ops.slice() }, ctx });
			schedule();
		},
		/** @returns {number} queued jobs not yet flushed */
		pendingCount() {
			return queue.length;
		},
		/** Drops queued work (does not undo applied mutations). Does not cancel a pending rAF. */
		clear() {
			queue.length = 0;
		},
		/** @returns {{ applied: number; failed: number; coalesced: number; pushed: number }} */
		stats() {
			return { ...stats };
		},
		/** Cancels pending flushes and rejects new pushes. */
		destroy() {
			destroyed = true;
			queue.length = 0;
			flushScheduled = false;
		},
	};
}

/**
 * Clears a mutation scheduler whenever the chart binding swaps layouts.
 *
 * @param {ReturnType<typeof createMutationApplyScheduler>} scheduler
 * @param {{ onLayoutSwap?: (listener: () => void) => () => void }} binding
 * @returns {() => void} unsubscribe
 */
export function bindMutationSchedulerToLayoutSwap(scheduler, binding) {
	if (typeof binding.onLayoutSwap !== 'function') {
		return () => {};
	}
	return binding.onLayoutSwap(() => scheduler.clear());
}
