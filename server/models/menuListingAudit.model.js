import mongoose from 'mongoose';

const issueSchema = new mongoose.Schema(
	{
		type: {
			type: String,
			enum: ['hours_mismatch', 'price_mismatch', 'item_missing_from_listing', 'item_missing_from_source'],
			required: true,
		},
		listingValue: { type: String, default: '' },
		sourceValue: { type: String, default: '' },
		sourceEvidence: { type: String, default: '' },
		confidence: { type: Number, min: 0, max: 1, required: true },
	},
	{ _id: false },
);

const menuListingAuditSchema = new mongoose.Schema(
	{
		monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuMonitor', required: true, index: true },
		location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
		snapshot: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuSnapshot', required: true },
		listingHash: { type: String, required: true },
		auditVersion: { type: Number, default: 1 },
		sourceUrl: { type: String, required: true },
		issues: { type: [issueSchema], default: [] },
		model: String,
		alertSentAt: Date,
		alertSkippedReason: String,
		lastCheckedAt: { type: Date, default: Date.now },
	},
	{ timestamps: true },
);

menuListingAuditSchema.index({ monitor: 1, snapshot: 1, listingHash: 1 }, { unique: true });
menuListingAuditSchema.index({ monitor: 1, createdAt: -1 });

export default mongoose.model('MenuListingAudit', menuListingAuditSchema);
