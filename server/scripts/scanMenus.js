import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import MenuMonitor from '../models/menuMonitor.model.js';
import { launchMenuScan } from '../services/menu-monitor/scanJob.js';

dotenv.config();

const monitorId = process.argv.includes('--monitor') ? process.argv[process.argv.indexOf('--monitor') + 1] : null;

try {
	await connectDB();
	if (monitorId && !await MenuMonitor.exists({ _id: monitorId, active: true })) throw new Error('Active monitor not found.');
	const launched = await launchMenuScan({ trigger: monitorId ? 'manual' : 'scheduled', monitorId });
	if (launched.conflict) {
		console.log('A menu scan is already running.');
	} else {
		const result = await launched.work;
		console.log(JSON.stringify({ runId: result.id, status: result.status, checked: result.checked, needsReview: result.needsReview, failed: result.failed }));
		if (result.failed || result.status === 'failed') process.exitCode = 1;
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
