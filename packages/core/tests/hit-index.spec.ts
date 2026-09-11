import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HitIndex } from '../src/render/hit-index.js';

describe('HitIndex', () => {
	it('hits the cell whose bounds contain the query', () => {
		const idx = new HitIndex();
		const bar = idx.beginBar(0, 20);
		bar.addColumn(0, 10, [{ y1: 0, y2: 10, objectId: 'a' }, { y1: 10, y2: 20, objectId: 'b' }]);
		bar.addColumn(10, 20, [{ y1: 0, y2: 20, objectId: 'c' }]);
		assert.equal(idx.hitTest(5, 5)?.objectId, 'a');
		assert.equal(idx.hitTest(5, 15)?.objectId, 'b');
		assert.equal(idx.hitTest(15, 8)?.objectId, 'c');
		assert.equal(idx.hitTest(50, 5), null);
	});
});
