export function createMutationApplyScheduler(
	seriesHandle: { get: () => unknown },
	lastRevisionByCandleId: Map<number | string, number>,
	options?: {
		maxOpsPerFrame?: number;
		requestAnimationFrame?: (cb: () => void) => unknown;
		onError?: (err: unknown, job: { candleId: number | string }) => void;
	}
): {
	push(
		candleId: number | string,
		batch: { revision?: number; ops: readonly unknown[] },
		ctx?: { strictRevision?: boolean; mode?: 'update' | 'setData' }
	): void;
	pendingCount(): number;
	clear(): void;
	stats(): { applied: number; failed: number; coalesced: number; pushed: number };
	destroy(): void;
};

export function bindMutationSchedulerToLayoutSwap(
	scheduler: ReturnType<typeof createMutationApplyScheduler>,
	binding: { onLayoutSwap?: (listener: () => void) => () => void }
): () => void;
