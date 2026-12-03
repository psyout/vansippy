import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMenus, nameSimilarity, normalizeName } from '../../services/menu-monitor/compareMenus.js';

const item = (name, amount, overrides = {}) => ({
	section: 'Happy Hour',
	kind: 'food',
	name,
	description: '',
	prices: [{ label: '', amount, currency: 'CAD', raw: `$${amount}` }],
	confidence: 0.98,
	...overrides,
});

test('normalizes punctuation and accents for stable matching', () => {
	assert.equal(normalizeName('Loula’s Café & Bar'), 'loula s cafe and bar');
});

test('recognizes small name edits as similar', () => {
	assert.ok(nameSimilarity('Mediterranean Dips & Pita', 'Mediterranean Dips and Pita') >= 0.82);
});

test('detects a price change without reporting add/remove', () => {
	const changes = compareMenus([item('House Lager', 5)], [item('House Lager', 6)]);
	assert.deepEqual(changes.map((change) => change.type), ['price_changed']);
});

test('detects additions and removals', () => {
	const changes = compareMenus([item('Old Item', 5)], [item('New Item', 8)]);
	assert.deepEqual(
		changes.map((change) => change.type).sort(),
		['item_added', 'item_removed'],
	);
});
