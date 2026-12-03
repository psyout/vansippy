import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Location from '../models/locations.model.js';
import MenuListingAudit from '../models/menuListingAudit.model.js';

dotenv.config();

try {
	await connectDB();
	const audits = await MenuListingAudit.aggregate([
		{ $sort: { createdAt: -1 } },
		{ $group: { _id: '$monitor', latest: { $first: '$$ROOT' } } },
		{ $replaceRoot: { newRoot: '$latest' } },
		{ $sort: { createdAt: -1 } },
	]);
	const locations = await Location.find({ _id: { $in: audits.map((audit) => audit.location) } }).select('name').lean();
	const names = new Map(locations.map((location) => [String(location._id), location.name]));
	for (const audit of audits) {
		console.log(JSON.stringify({
			businessName: names.get(String(audit.location)) || String(audit.location),
			auditId: String(audit._id),
			createdAt: audit.createdAt,
			sourceUrl: audit.sourceUrl,
			alertSentAt: audit.alertSentAt,
			issues: audit.issues,
		}));
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	await mongoose.disconnect();
}
