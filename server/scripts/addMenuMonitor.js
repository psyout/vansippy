import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Location from '../models/locations.model.js';
import MenuMonitor from '../models/menuMonitor.model.js';

dotenv.config();

const [locationId, url, label = 'Menu'] = process.argv.slice(2);
if (!locationId || !url) {
	console.error('Usage: npm run menu:add -- <location-id> <menu-url> [label]');
	process.exit(1);
}

try {
	await connectDB();
	const location = await Location.findById(locationId);
	if (!location) throw new Error(`Location not found: ${locationId}`);

	const monitor = await MenuMonitor.findOneAndUpdate(
		{ location: location._id, url },
		{ $set: { label, active: true }, $setOnInsert: { sourceType: 'auto', currency: 'CAD' } },
		{ new: true, upsert: true, runValidators: true },
	);

	console.log(`Monitor ready: ${location.name} / ${monitor.label} / ${monitor.url}`);
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
