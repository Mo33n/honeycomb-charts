import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { timesEqual } from '../src/schema/time-equal.js';

describe('timesEqual', () => {
	it('matches numbers and BusinessDay copies', () => {
		assert.equal(timesEqual(1, 1), true);
		assert.equal(timesEqual(1, 2), false);
		assert.equal(timesEqual({ year: 2024, month: 1, day: 2 }, { year: 2024, month: 1, day: 2 }), true);
		assert.equal(timesEqual({ year: 2024, month: 1, day: 2 }, { year: 2024, month: 1, day: 3 }), false);
	});
});
