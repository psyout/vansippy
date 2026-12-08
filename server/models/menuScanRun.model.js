import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema({
	name: String,
	status: String,
	detail: String,
	at: { type: Date, default: Date.now },
}, { _id: false });

const schema = new mongoose.Schema({
	trigger: { type: String, enum: ['scheduled', 'manual'], required: true },
	status: { type: String, enum: ['running', 'completed', 'completed_with_errors', 'failed', 'interrupted'], required: true },
	startedAt: { type: Date, default: Date.now },
	finishedAt: Date,
	currentBusiness: String,
	total: { type: Number, default: 0 },
	checked: { type: Number, default: 0 },
	needsReview: { type: Number, default: 0 },
	failed: { type: Number, default: 0 },
	sourcesFound: { type: Number, default: 0 },
	error: String,
	events: { type: [eventSchema], default: [] },
}, { timestamps: true });

schema.index({ startedAt: -1 });

export default mongoose.model('MenuScanRun', schema);
