import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { aggregateTicksToLevels } from '../src/pipeline/footprint-aggregator.js';

describe('aggregateTicksToLevels', () => {
	it('splits bid/ask and computes vol/delta', () => {
		const { levels, droppedTicks } = aggregateTicksToLevels([
			{ time: 1, price: 100, size: 2, side: 'buy' },
			{ time: 1, price: 100, size: 1, side: 'sell' },
			{ time: 1, price: 101, size: 3, side: 'ask' },
		]);
		assert.equal(droppedTicks, 0);
		assert.equal(levels.length, 2);
		assert.deepEqual(levels[0]!.values, { vol: 3, ask: 2, delta: 1, bid: 1 });
		assert.deepEqual(levels[1]!.values, { vol: 3, ask: 3, delta: 3 });
	});

	it('drops invalid ticks and snaps to priceStep', () => {
		const { levels, droppedTicks } = aggregateTicksToLevels(
			[
				{ time: 1, price: 100.4, size: 1, side: 'bid' },
				{ time: Number.NaN, price: 1, size: 1 },
			],
			{ priceStep: 1 }
		);
		assert.equal(droppedTicks, 1);
		assert.equal(levels.length, 1);
		assert.equal(levels[0]!.price, 100);
		assert.equal(levels[0]!.values['bid'], 1);
	});
});
