import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BarDerived, BarDerivedCache } from '../src/render/bar-derived.js';
import type { EnrichedCandle } from '../src/schema/types.js';

function candle(): EnrichedCandle<number> {
	return {
		time: 1,
		open: 1,
		high: 3,
		low: 0,
		close: 2,
		levels: [
			{ price: 2, values: { vol: 4, delta: -1 } },
			{ price: 1, values: { vol: 10, delta: 3 } },
		],
	};
}

describe('BarDerived', () => {
	it('sorts levels ascending and memoizes maxAbs/sum/poc', () => {
		const d = new BarDerived(candle());
		assert.deepEqual(d.levelsAsc.map(l => l.price), [1, 2]);
		assert.equal(d.maxAbs('vol'), 10);
		assert.equal(d.maxAbs('vol'), 10);
		assert.equal(d.sum('delta'), 2);
		assert.equal(d.pocIndex('vol'), 0);
		assert.equal(d.hasMetric('ask'), false);
	});

	it('caches by candle object identity', () => {
		const cache = new BarDerivedCache();
		const a = candle();
		assert.equal(cache.get(a), cache.get(a));
		assert.notEqual(cache.get(a), cache.get({ ...a }));
	});
});
