import dotenv from 'dotenv';
import { extractMenu } from '../services/menu-monitor/extractMenu.js';
import { prepareMenuSource } from '../services/menu-monitor/prepareSource.js';

dotenv.config();

const [url] = process.argv.slice(2);
const summaryOnly = process.argv.includes('--summary');
if (!url) {
	console.error('Usage: node scripts/inspectMenu.js <menu-url>');
	process.exit(1);
}

try {
	const prepared = await prepareMenuSource(url);
	const extracted = await extractMenu({ inputParts: prepared.inputParts, currency: 'CAD' });
	const normalizedNames = extracted.items.map((item) => item.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
	const duplicateNames = [...new Set(normalizedNames.filter((name, index) => normalizedNames.indexOf(name) !== index))];
	const suspiciousItems = extracted.items.filter(
		(item) => item.confidence < 0.75 || (!item.prices.length && !/(?:\$\s*\d+(?:\.\d+)?|\d+%)\s*off/i.test(`${item.description} ${item.sourceEvidence}`)) || item.prices.some((price) => !Number.isFinite(price.amount) || price.amount <= 0),
	);
	const output = summaryOnly
		? {
				sourceType: prepared.sourceType,
				sourceUrl: prepared.sourceUrl,
				discoveredAssets: prepared.discoveredAssets,
				model: extracted.model,
				overallConfidence: extracted.overallConfidence,
				itemCount: extracted.items.length,
				duplicateNames,
				suspiciousItemCount: suspiciousItems.length,
				suspiciousItems: suspiciousItems.slice(0, 15),
				sampleItems: extracted.items.slice(0, 15),
			}
		: {
				sourceType: prepared.sourceType,
				sourceUrl: prepared.sourceUrl,
				discoveredAssets: prepared.discoveredAssets,
				...extracted,
			};
	console.log(
		JSON.stringify(output, null, 2),
	);
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
