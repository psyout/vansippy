import assert from 'node:assert/strict';
import test from 'node:test';
import MenuScanLease from '../../models/menuScanLease.model.js';
import { launchMenuScan } from '../../services/menu-monitor/scanJob.js';

test('does not start another scan while the database lease is held', async () => {
	const originalKey = process.env.OPENAI_API_KEY;
	const originalClaim = MenuScanLease.findOneAndUpdate;
	process.env.OPENAI_API_KEY = 'test-key';
	MenuScanLease.findOneAndUpdate = async () => { throw Object.assign(new Error('duplicate key'), { code: 11000 }); };
	try {
		assert.deepEqual(await launchMenuScan({ trigger: 'manual' }), { conflict: true });
	} finally {
		MenuScanLease.findOneAndUpdate = originalClaim;
		if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
		else process.env.OPENAI_API_KEY = originalKey;
	}
});
