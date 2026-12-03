import MenuChange from '../../models/menuChange.model.js';
import MenuSnapshot from '../../models/menuSnapshot.model.js';
import { compareMenus } from './compareMenus.js';
import { extractMenu } from './extractMenu.js';
import { prepareMenuSource } from './prepareSource.js';
import { sendChangeAlert } from './sendAlert.js';

export const runMonitor = async (monitor) => {
	const location = monitor.location?.name ? monitor.location : await monitor.populate('location').then((value) => value.location);
	if (!location) throw new Error(`Location not found for monitor ${monitor.id}`);

	try {
		const prepared = await prepareMenuSource(monitor.url);
		if (monitor.lastContentHash === prepared.contentHash) {
			monitor.lastScannedAt = new Date();
			monitor.lastSuccessfulAt = new Date();
			monitor.lastError = undefined;
			await monitor.save();
			return { monitorId: monitor.id, businessName: location.name, status: 'unchanged', changes: 0 };
		}

		const extracted = await extractMenu({ inputParts: prepared.inputParts, currency: monitor.currency });
		const previous = await MenuSnapshot.findOne({ monitor: monitor._id }).sort({ createdAt: -1 });
		const snapshot = await MenuSnapshot.create({
			monitor: monitor._id,
			location: location._id,
			sourceUrl: prepared.sourceUrl,
			sourceType: prepared.sourceType,
			contentHash: prepared.contentHash,
			discoveredAssets: prepared.discoveredAssets,
			items: extracted.items,
			extractionModel: extracted.model,
			extractionConfidence: extracted.overallConfidence,
		});

		const changes = previous ? compareMenus(previous.items.map((item) => item.toObject()), extracted.items) : [];
		if (changes.length) {
			await MenuChange.insertMany(
				changes.map((change) => ({
					monitor: monitor._id,
					location: location._id,
					snapshot: snapshot._id,
					...change,
				})),
			);
			await sendChangeAlert({ businessName: location.name, sourceUrl: prepared.sourceUrl, changes });
		}

		monitor.lastScannedAt = new Date();
		monitor.lastSuccessfulAt = new Date();
		monitor.lastContentHash = prepared.contentHash;
		monitor.lastError = undefined;
		await monitor.save();

		return {
			monitorId: monitor.id,
			businessName: location.name,
			status: previous ? 'completed' : 'baseline_created',
			sourceType: prepared.sourceType,
			items: extracted.items.length,
			changes: changes.length,
			confidence: extracted.overallConfidence,
		};
	} catch (error) {
		monitor.lastScannedAt = new Date();
		monitor.lastError = error.message.slice(0, 2000);
		await monitor.save();
		throw error;
	}
};
