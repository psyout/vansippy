import assert from 'node:assert/strict';
import test from 'node:test';
import { compareListingToSource, hashListing, listingForAudit } from '../../services/menu-monitor/auditListing.js';

test('converts listing maps and includes hours in the listing hash', () => {
	const location = {
		name: 'Lucky Taco',
		address: '1685 Yew St',
		hours: new Map([['Everyday', '17:00 - 19:00']]),
		food: new Map([['Carnitas Taco', '$6.00']]),
		drinks: new Map(),
		specials: new Map(),
	};
	const listing = listingForAudit(location);
	assert.deepEqual(listing.happyHourTimes, { Everyday: '17:00 - 19:00' });
	assert.deepEqual(listing.food, { 'Carnitas Taco': '$6.00' });
	assert.notEqual(hashListing(listing), hashListing({ ...listing, happyHourTimes: { Everyday: '17:00 - 18:00' } }));
});

test('keeps supported source evidence and rejects invented source evidence', async () => {
	const originalFetch = globalThis.fetch;
	const originalKey = process.env.OPENAI_API_KEY;
	process.env.OPENAI_API_KEY = 'test-key';
	globalThis.fetch = async () => ({
		ok: true,
		json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({ issues: [
			{ type: 'hours_mismatch', listing_value: '5–7 pm', source_value: '5–6 pm', source_evidence: 'Daily from 5pm - 6pm', confidence: 0.99 },
			{ type: 'price_mismatch', listing_value: '$6', source_value: '$6.50', source_evidence: 'Carnitas Taco $6.50', confidence: 0.99 },
			{ type: 'price_mismatch', listing_value: '$6', source_value: '$8', source_evidence: 'Invented item $8', confidence: 0.99 },
			{ type: 'item_missing_from_source', listing_value: 'Chips $5', source_value: '', source_evidence: '', confidence: 0.99 },
		] }) }] }] }),
	});
	try {
		const result = await compareListingToSource({
			listing: { name: 'Lucky Taco', happyHourTimes: { Everyday: '17:00 - 19:00' }, food: { 'Carnitas Taco': '$6.00' }, drinks: {}, specials: {} },
			snapshot: { sourceUrl: 'https://example.com/happy-hour', happyHourHours: 'Daily from 5pm - 6pm', items: [{ kind: 'food', name: 'Carnitas Taco', prices: [{ label: '', amount: 6.5, currency: 'CAD' }], sourceEvidence: 'Carnitas Taco $6.50' }] },
		});
		assert.deepEqual(result.issues.map((issue) => issue.type), ['hours_mismatch', 'price_mismatch']);
	} finally {
		globalThis.fetch = originalFetch;
		if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
		else process.env.OPENAI_API_KEY = originalKey;
	}
});
