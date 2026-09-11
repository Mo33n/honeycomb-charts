import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { defaultLodTierPolicy, resolveLodTier } from '../src/render/lod-tier.js';

describe('resolveLodTier', () => {
	it('returns candle / compact / full by slot width', () => {
		assert.equal(resolveLodTier(4, 20, defaultLodTierPolicy), 'candle');
		assert.equal(resolveLodTier(16, 20, defaultLodTierPolicy), 'compact');
		assert.equal(resolveLodTier(40, 20, defaultLodTierPolicy), 'full');
	});

	it('drops to compact when rows are too short', () => {
		assert.equal(resolveLodTier(40, 4, defaultLodTierPolicy), 'compact');
	});
});
