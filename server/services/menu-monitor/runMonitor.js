import MenuChange from '../../models/menuChange.model.js';
import MenuSnapshot from '../../models/menuSnapshot.model.js';
import { compareMenus } from './compareMenus.js';
import { extractMenu } from './extractMenu.js';
import { prepareMenuSource } from './prepareSource.js';
import { sendChangeAlert, sendMonitorFailureAlert } from './sendAlert.js';
import { auditListing } from './auditListing.js';

export const runMonitor = async (monitor) => {
	const location = monitor.location?.name ? monitor.location : await monitor.populate('location').then((value) => value.location);
	if (!location) throw new Error(`Location not found for monitor ${monitor.id}`);

	try {
		const prepared = await prepareMenuSource(monitor.url);
		const previous = await MenuSnapshot.findOne({ monitor: monitor._id }).sort({ createdAt: -1 });
		const sameContent = previous?.contentHash === prepared.contentHash;
		if (sameContent && previous.happyHourHours !== undefined) {
			const listingAudit = await auditListing({ monitor, location, snapshot: previous });
			monitor.lastScannedAt = new Date();
			monitor.lastSuccessfulAt = new Date();
			monitor.lastError = undefined;
			monitor.lastErrorAlertAt = undefined;
			await monitor.save();
			return { monitorId: monitor.id, businessName: location.name, status: 'unchanged', changes: 0, listingIssues: listingAudit.issues, listingAuditId: listingAudit.auditId, listingAlert: listingAudit.alert, listingAlertError: listingAudit.alertError };
		}

		const extracted = await extractMenu({ inputParts: prepared.inputParts, currency: monitor.currency });
		const snapshot = await MenuSnapshot.create({
			monitor: monitor._id,
			location: location._id,
			sourceUrl: prepared.sourceUrl,
			sourceType: prepared.sourceType,
			contentHash: prepared.contentHash,
			discoveredAssets: prepared.discoveredAssets,
			items: extracted.items,
			happyHourHours: extracted.happyHourHours,
			extractionModel: extracted.model,
			extractionConfidence: extracted.overallConfidence,
		});

		const changes = previous && !sameContent ? compareMenus(previous.items.map((item) => item.toObject()), extracted.items) : [];
		let changeAlertError;
		if (changes.length) {
			await MenuChange.insertMany(
				changes.map((change) => ({
					monitor: monitor._id,
					location: location._id,
					snapshot: snapshot._id,
					...change,
				})),
			);
			try {
				await sendChangeAlert({ businessName: location.name, sourceUrl: prepared.sourceUrl, changes });
			} catch (error) {
				changeAlertError = error.message;
			}
		}
		const listingAudit = await auditListing({ monitor, location, snapshot });

		monitor.lastScannedAt = new Date();
		monitor.lastSuccessfulAt = new Date();
		monitor.lastContentHash = prepared.contentHash;
		monitor.lastError = undefined;
		monitor.lastErrorAlertAt = undefined;
		await monitor.save();

		return {
			monitorId: monitor.id,
			businessName: location.name,
			status: previous ? (sameContent ? 'baseline_upgraded' : 'completed') : 'baseline_created',
			sourceType: prepared.sourceType,
			items: extracted.items.length,
			changes: changes.length,
			confidence: extracted.overallConfidence,
			listingIssues: listingAudit.issues,
			listingAuditId: listingAudit.auditId,
			listingAlert: listingAudit.alert,
			listingAlertError: listingAudit.alertError,
			changeAlertError,
		};
	} catch (error) {
		monitor.lastScannedAt = new Date();
		monitor.lastError = error.message.slice(0, 2000);
		await monitor.save();
		const lastAlert = monitor.lastErrorAlertAt?.getTime() || 0;
		if (Date.now() - lastAlert >= 7 * 24 * 60 * 60 * 1000) {
			try {
				const alert = await sendMonitorFailureAlert({ businessName: location.name, sourceUrl: monitor.url, error: monitor.lastError });
				if (alert.sent) {
					monitor.lastErrorAlertAt = new Date();
					await monitor.save();
				}
			} catch (alertError) {
				console.error(`Failed to send source error alert for ${location.name}: ${alertError.message}`);
			}
		}
		throw error;
	}
};
