import { randomUUID } from 'node:crypto';
import MenuMonitor from '../../models/menuMonitor.model.js';
import MenuScanLease from '../../models/menuScanLease.model.js';
import MenuScanRun from '../../models/menuScanRun.model.js';
import { discoverMenuSources } from './discoverSources.js';
import { runMonitor } from './runMonitor.js';

const LEASE_MS = 20 * 60 * 1000;
const RENEW_MS = 5 * 60 * 1000;

const claim = async (owner) => {
	const now = new Date();
	try {
		return await MenuScanLease.findOneAndUpdate(
			{ _id: 'menu-scan', $or: [{ expiresAt: { $lt: now } }, { expiresAt: { $exists: false } }] },
			{ $set: { owner, expiresAt: new Date(now.getTime() + LEASE_MS) } },
			{ upsert: true, new: true },
		);
	} catch (error) {
		if (error.code === 11000) return null;
		throw error;
	}
};

const addEvent = async (run, event, updates = {}) => {
	run.events.push({ ...event, at: new Date() });
	if (run.events.length > 80) run.events.splice(0, run.events.length - 80);
	Object.assign(run, updates);
	await run.save();
};

const performScan = async (run, monitorId) => {
	if (!monitorId) {
		run.currentBusiness = 'Finding happy-hour menu sources';
		await run.save();
		const discoveries = await discoverMenuSources({ limit: 8 });
		for (const result of discoveries) {
			if (result.status === 'enrolled') run.sourcesFound += 1;
			await addEvent(run, {
				name: result.businessName,
				status: result.status === 'enrolled' ? 'source_found' : 'source_needed',
				detail: result.status === 'enrolled' ? 'Happy-hour menu source found' : result.reason,
			});
			console.log(JSON.stringify({ task: 'source_discovery', ...result }));
		}
	}
	const query = { active: true };
	if (monitorId) query._id = monitorId;
	const monitors = (await MenuMonitor.find(query).populate('location')).filter((monitor) => monitor.location && !monitor.location.isHidden);
	run.total = monitors.length;
	await run.save();
	for (const monitor of monitors) {
		const name = monitor.location?.name || 'Deleted business';
		run.currentBusiness = name;
		await run.save();
		try {
			const result = await runMonitor(monitor);
			run.checked += 1;
			if (result.listingIssues) run.needsReview += 1;
			await addEvent(run, {
				name,
				status: result.listingIssues ? 'needs_review' : 'matched',
				detail: result.listingAlertError
					? `${result.listingIssues} suggested update${result.listingIssues === 1 ? '' : 's'}; email failed: ${result.listingAlertError}`
					: result.listingIssues ? `${result.listingIssues} suggested update${result.listingIssues === 1 ? '' : 's'}` : 'No listing changes found',
			});
			console.log(JSON.stringify(result));
		} catch (error) {
			run.failed += 1;
			await addEvent(run, { name, status: 'failed', detail: error.message.slice(0, 300) });
			console.error(JSON.stringify({ monitorId: monitor.id, status: 'failed', error: error.message }));
		}
	}
	run.currentBusiness = '';
	run.status = run.failed ? 'completed_with_errors' : 'completed';
	run.finishedAt = new Date();
	await run.save();
	return run;
};

export const launchMenuScan = async ({ trigger, monitorId = null }) => {
	if (!process.env.OPENAI_API_KEY) throw Object.assign(new Error('Menu scanning is not configured.'), { status: 503 });
	const owner = randomUUID();
	const lease = await claim(owner);
	if (!lease) return { conflict: true };
	let run;
	try {
		await MenuScanRun.updateMany({ status: 'running' }, { $set: { status: 'interrupted', finishedAt: new Date(), currentBusiness: '' } });
		run = await MenuScanRun.create({ trigger, status: 'running' });
	} catch (error) {
		await MenuScanLease.deleteOne({ _id: 'menu-scan', owner });
		throw error;
	}
	const heartbeat = setInterval(() => {
		MenuScanLease.updateOne({ _id: 'menu-scan', owner }, { $set: { expiresAt: new Date(Date.now() + LEASE_MS) } })
			.catch((error) => console.error('Menu scan lease renewal failed:', error));
	}, RENEW_MS);
	const work = performScan(run, monitorId).catch(async (error) => {
		run.status = 'failed';
		run.error = error.message.slice(0, 500);
		run.currentBusiness = '';
		run.finishedAt = new Date();
		await run.save();
		console.error('Menu scan failed:', error);
		return run;
	}).finally(async () => {
		clearInterval(heartbeat);
		await MenuScanLease.deleteOne({ _id: 'menu-scan', owner });
	});
	return { run, work };
};
