import dotenv from 'dotenv';
import { prepareMenuSource } from '../services/menu-monitor/prepareSource.js';

dotenv.config();

const [url] = process.argv.slice(2);
if (!url) {
	console.error('Usage: npm run menu:probe -- <menu-url>');
	process.exit(1);
}

try {
	const prepared = await prepareMenuSource(url);
	console.log(
		JSON.stringify(
			{
				sourceType: prepared.sourceType,
				sourceUrl: prepared.sourceUrl,
				contentHash: prepared.contentHash,
				discoveredAssets: prepared.discoveredAssets,
				inputPartTypes: prepared.inputParts.map((part) => part.type),
			},
			null,
			2,
		),
	);
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
