import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { discoverMenuSources } from '../services/menu-monitor/discoverSources.js';

dotenv.config();
const limitArg = process.argv.includes('--limit') ? Number(process.argv[process.argv.indexOf('--limit') + 1]) : 8;
try {
	await connectDB();
	const results = await discoverMenuSources({ limit: Math.min(Math.max(limitArg || 8, 1), 100), force: process.argv.includes('--force') });
	results.forEach((result) => console.log(JSON.stringify(result)));
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally { await mongoose.disconnect(); }
