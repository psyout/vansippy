import express from 'express';
import mongoose from 'mongoose';
import Location from '../models/locations.model.js';
import MenuMonitor from '../models/menuMonitor.model.js';
import MenuListingAudit from '../models/menuListingAudit.model.js';
import MenuSourceDiscovery from '../models/menuSourceDiscovery.model.js';
import { requireAuth, requireAdmin } from '../middleware/requireAuth.js';
import { assertPublicHttpUrl } from '../services/menu-monitor/fetchSource.js';
import { hashListing, listingForAudit } from '../services/menu-monitor/auditListing.js';
import MenuScanRun from '../models/menuScanRun.model.js';
import MenuScanLease from '../models/menuScanLease.model.js';
import { launchMenuScan } from '../services/menu-monitor/scanJob.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get('/', async (req, res, next) => {
	try {
		const [monitors, locations, discoveries, runs, scanLease] = await Promise.all([
			MenuMonitor.find().populate('location', 'name address hours food drinks updatedAt isHidden').sort({ createdAt: -1 }).lean(),
			Location.find({ isHidden: { $ne: true } }).select('name website').sort({ name: 1 }).lean(),
			MenuSourceDiscovery.find().lean(),
			MenuScanRun.find().sort({ startedAt: -1 }).limit(8).lean(),
			MenuScanLease.findById('menu-scan').lean(),
		]);
		const scanIsActive = Boolean(scanLease && new Date(scanLease.expiresAt).getTime() > Date.now());
		const monitoredLocations = new Set(monitors.filter((monitor) => monitor.active && !monitor.location?.isHidden).map((monitor) => String(monitor.location?._id || monitor.location)));
		const discoveryByLocation = new Map(discoveries.map((discovery) => [String(discovery.location), discovery]));
		const ids = monitors.map((monitor) => monitor._id);
		const audits = ids.length ? await MenuListingAudit.aggregate([
			{ $match: { monitor: { $in: ids } } },
			// Existing audit rows are reused when the same source snapshot and
			// listing are checked again, so createdAt doesn't indicate freshness.
			{ $sort: { lastCheckedAt: -1, createdAt: -1 } },
			{ $group: { _id: '$monitor', latest: { $first: '$$ROOT' } } },
		]) : [];
		const latestByMonitor = new Map(audits.map(({ _id, latest }) => [String(_id), latest]));
		res.json({ success: true, data: {
			runs: runs.map((run) => ({
				id: String(run._id), trigger: run.trigger, status: run.status === 'running' && !scanIsActive ? 'interrupted' : run.status,
				startedAt: run.startedAt, finishedAt: run.finishedAt,
				currentBusiness: run.currentBusiness, total: run.total, checked: run.checked,
				needsReview: run.needsReview, failed: run.failed, sourcesFound: run.sourcesFound,
				error: run.error, events: run.events,
			})),
			totalLocations: locations.length,
			unmonitored: locations.filter((location) => !monitoredLocations.has(String(location._id))).map((location) => {
				const discovery = discoveryByLocation.get(String(location._id));
				return {
					id: String(location._id),
					name: location.name,
					website: location.website || '',
					status: discovery?.website === location.website ? discovery.status : 'awaiting_discovery',
					reason: discovery?.website === location.website ? discovery.reason : '',
					lastAttemptAt: discovery?.website === location.website ? discovery.lastAttemptAt : null,
				};
			}),
			monitors: monitors.filter((monitor) => monitor.location && !monitor.location.isHidden).map((monitor) => {
				const latest = latestByMonitor.get(String(monitor._id));
				const hashChanged = Boolean(latest && monitor.location && latest.listingHash !== hashListing(listingForAudit(monitor.location)));
				const lastAuditCheck = latest?.lastCheckedAt || latest?.createdAt;
				const editedAfterAuditCheck = Boolean(latest && monitor.location?.updatedAt && lastAuditCheck && new Date(monitor.location.updatedAt) > new Date(lastAuditCheck));
				const stale = Boolean(latest && (!monitor.location || monitor.lastError || (hashChanged && (latest.auditVersion >= 2 || editedAfterAuditCheck))));
				return {
				id: String(monitor._id),
				locationId: String(monitor.location?._id || monitor.location),
				businessName: monitor.location?.name || 'Deleted business',
				address: monitor.location?.address || '',
				label: monitor.label,
				url: monitor.url,
				active: monitor.active,
				lastScannedAt: monitor.lastScannedAt,
				lastSuccessfulAt: monitor.lastSuccessfulAt,
				lastError: monitor.lastError,
				lastErrorAlertAt: monitor.lastErrorAlertAt,
				latestAudit: latest ? {
					createdAt: latest.createdAt,
					lastCheckedAt: latest.lastCheckedAt,
					alertSentAt: latest.alertSentAt,
					alertSkippedReason: latest.alertSkippedReason,
					stale,
					issues: stale ? [] : latest.issues.filter((issue) => issue.type !== 'item_missing_from_source'),
				} : null,
			};
			}),
		} });
	} catch (error) { next(error); }
});

router.post('/scan', async (req, res, next) => {
	try {
		const monitorId = req.body?.monitorId || null;
		if (monitorId && (!mongoose.Types.ObjectId.isValid(monitorId) || !await MenuMonitor.exists({ _id: monitorId, active: true }))) {
			return res.status(404).json({ success: false, message: 'Active monitor not found.' });
		}
		const launched = await launchMenuScan({ trigger: 'manual', monitorId });
		if (launched.conflict) return res.status(409).json({ success: false, message: 'A menu check is already running.' });
		launched.work.catch((error) => console.error('Manual menu scan failed:', error));
		return res.status(202).json({ success: true, data: { runId: launched.run.id } });
	} catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
	try {
		const { locationId, url, label = 'Happy Hour' } = req.body || {};
		if (!mongoose.Types.ObjectId.isValid(locationId) || typeof url !== 'string' || url.length > 2000) {
			return res.status(400).json({ success: false, message: 'Select a business and enter a valid menu URL.' });
		}
		if (!await Location.exists({ _id: locationId, isHidden: { $ne: true } })) return res.status(404).json({ success: false, message: 'Published business not found.' });
		const normalizedUrl = (await assertPublicHttpUrl(url.trim())).href;
		const monitor = await MenuMonitor.findOneAndUpdate(
			{ location: locationId, url: normalizedUrl },
			{ $set: { active: true, label: String(label).trim().slice(0, 100) || 'Happy Hour' } },
			{ new: true, upsert: true, runValidators: true },
		);
		return res.status(201).json({ success: true, data: { id: monitor.id } });
	} catch (error) {
		if (error.message.startsWith('Invalid menu URL') || error.message.startsWith('Menu URL') || error.code === 'ENOTFOUND') {
			return res.status(400).json({ success: false, message: 'Enter a public restaurant menu URL that can be reached.' });
		}
		next(error);
	}
});

router.patch('/:id', async (req, res, next) => {
	try {
		if (!mongoose.Types.ObjectId.isValid(req.params.id) || typeof req.body?.active !== 'boolean') {
			return res.status(400).json({ success: false, message: 'Invalid monitor update.' });
		}
		const existing = await MenuMonitor.findById(req.params.id).populate('location', 'isHidden');
		if (req.body.active && existing?.location?.isHidden) return res.status(409).json({ success: false, message: 'Show this business before resuming its menu checks.' });
		const monitor = await MenuMonitor.findByIdAndUpdate(req.params.id, { active: req.body.active }, { new: true });
		if (!monitor) return res.status(404).json({ success: false, message: 'Monitor not found.' });
		return res.json({ success: true, data: { id: monitor.id, active: monitor.active } });
	} catch (error) { next(error); }
});

export default router;
