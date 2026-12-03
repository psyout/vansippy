import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Location from '../models/locations.model.js';
import MenuMonitor from '../models/menuMonitor.model.js';
import { runMonitor } from '../services/menu-monitor/runMonitor.js';
import { discoverMenuSources } from '../services/menu-monitor/discoverSources.js';

dotenv.config();

const monitorId = process.argv.includes('--monitor') ? process.argv[process.argv.indexOf('--monitor') + 1] : null;

try {
	await connectDB();
	if (!monitorId) {
		const discoveries = await discoverMenuSources({ limit: 8 });
		discoveries.forEach((result) => console.log(JSON.stringify({ task: 'source_discovery', ...result })));
	}
	const query = { active: true };
	if (monitorId) query._id = monitorId;
	const monitors = await MenuMonitor.find(query).populate('location');

	if (!monitors.length) {
		console.log('No active menu monitors found.');
	} else {
		for (const monitor of monitors) {
			try {
				const result = await runMonitor(monitor);
				console.log(JSON.stringify(result));
				if (result.listingAlertError || result.changeAlertError) process.exitCode = 1;
			} catch (error) {
				console.error(JSON.stringify({ monitorId: monitor.id, status: 'failed', error: error.message }));
				process.exitCode = 1;
			}
		}
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
