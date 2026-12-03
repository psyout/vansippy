export const normalizeName = (value = '') =>
	value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

const bigrams = (value) => {
	const normalized = ` ${normalizeName(value)} `;
	const result = [];
	for (let index = 0; index < normalized.length - 1; index += 1) result.push(normalized.slice(index, index + 2));
	return result;
};

export const nameSimilarity = (left, right) => {
	const a = bigrams(left);
	const b = bigrams(right);
	if (!a.length && !b.length) return 1;
	const counts = new Map();
	for (const value of a) counts.set(value, (counts.get(value) || 0) + 1);
	let overlap = 0;
	for (const value of b) {
		const count = counts.get(value) || 0;
		if (count > 0) {
			overlap += 1;
			counts.set(value, count - 1);
		}
	}
	return (2 * overlap) / (a.length + b.length || 1);
};

const priceSignature = (item) =>
	(item.prices || [])
		.map((price) => `${normalizeName(price.label)}:${Number(price.amount).toFixed(2)}:${price.currency || ''}`)
		.sort()
		.join('|');

const itemKey = (item) => `${normalizeName(item.section)}|${item.kind}|${normalizeName(item.name)}`;

const confidenceFor = (oldItem, newItem, matchScore = 1) => Math.min(oldItem?.confidence ?? 1, newItem?.confidence ?? 1, matchScore);

export const compareMenus = (oldItems = [], newItems = []) => {
	const changes = [];
	const unmatchedOld = new Set(oldItems.map((_, index) => index));
	const matches = [];
	const oldByKey = new Map(oldItems.map((item, index) => [itemKey(item), index]));

	newItems.forEach((newItem, newIndex) => {
		const exactIndex = oldByKey.get(itemKey(newItem));
		if (exactIndex !== undefined && unmatchedOld.has(exactIndex)) {
			matches.push({ oldIndex: exactIndex, newIndex, score: 1 });
			unmatchedOld.delete(exactIndex);
			return;
		}

		let best = null;
		for (const oldIndex of unmatchedOld) {
			const oldItem = oldItems[oldIndex];
			if (oldItem.kind !== newItem.kind) continue;
			const score = nameSimilarity(oldItem.name, newItem.name);
			if (score >= 0.82 && (!best || score > best.score)) best = { oldIndex, newIndex, score };
		}

		if (best) {
			matches.push(best);
			unmatchedOld.delete(best.oldIndex);
		} else {
			changes.push({ type: 'item_added', oldItem: null, newItem, confidence: newItem.confidence });
		}
	});

	for (const oldIndex of unmatchedOld) {
		const oldItem = oldItems[oldIndex];
		changes.push({ type: 'item_removed', oldItem, newItem: null, confidence: oldItem.confidence });
	}

	for (const match of matches) {
		const oldItem = oldItems[match.oldIndex];
		const newItem = newItems[match.newIndex];
		const confidence = confidenceFor(oldItem, newItem, match.score);

		if (normalizeName(oldItem.name) !== normalizeName(newItem.name)) {
			changes.push({ type: 'name_changed', oldItem, newItem, confidence });
		}
		if (priceSignature(oldItem) !== priceSignature(newItem)) {
			changes.push({ type: 'price_changed', oldItem, newItem, confidence });
		}
		if (normalizeName(oldItem.description) !== normalizeName(newItem.description)) {
			changes.push({ type: 'description_changed', oldItem, newItem, confidence });
		}
	}

	return changes;
};
