import mongoose from 'mongoose';

const priceSchema = new mongoose.Schema(
	{
		label: { type: String, default: '' },
		amount: { type: Number, required: true },
		currency: { type: String, default: 'CAD' },
		raw: { type: String, default: '' },
	},
	{ _id: false },
);

const extractedItemSchema = new mongoose.Schema(
	{
		section: { type: String, default: '' },
		kind: { type: String, enum: ['food', 'drink', 'unknown'], default: 'unknown' },
		name: { type: String, required: true },
		description: { type: String, default: '' },
		prices: { type: [priceSchema], default: [] },
		sourceEvidence: { type: String, default: '' },
		confidence: { type: Number, min: 0, max: 1, default: 0 },
	},
	{ _id: false },
);

const menuSnapshotSchema = new mongoose.Schema(
	{
		monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuMonitor', required: true, index: true },
		location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
		sourceUrl: { type: String, required: true },
		sourceType: { type: String, enum: ['html', 'pdf', 'image'], required: true },
		contentHash: { type: String, required: true },
		discoveredAssets: { type: [String], default: [] },
		items: { type: [extractedItemSchema], default: [] },
		happyHourHours: String,
		extractionModel: String,
		extractionVersion: { type: Number, default: 1 },
		extractionConfidence: { type: Number, min: 0, max: 1, default: 0 },
	},
	{ timestamps: true },
);

menuSnapshotSchema.index({ monitor: 1, createdAt: -1 });
menuSnapshotSchema.index({ monitor: 1, contentHash: 1 });

export default mongoose.model('MenuSnapshot', menuSnapshotSchema);
