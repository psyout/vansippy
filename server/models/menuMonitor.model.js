import mongoose from 'mongoose';

const menuMonitorSchema = new mongoose.Schema(
	{
		location: {
			type: mongoose.Schema.Types.ObjectId,
			ref: 'Location',
			required: true,
			index: true,
		},
		label: { type: String, default: 'Menu', trim: true },
		url: { type: String, required: true, trim: true },
		active: { type: Boolean, default: true, index: true },
		sourceType: {
			type: String,
			enum: ['auto', 'html', 'pdf', 'image'],
			default: 'auto',
		},
		currency: { type: String, default: 'CAD', uppercase: true, trim: true },
		lastScannedAt: Date,
		lastSuccessfulAt: Date,
		lastContentHash: String,
		lastError: String,
		lastErrorAlertAt: Date,
	},
	{ timestamps: true },
);

menuMonitorSchema.index({ location: 1, url: 1 }, { unique: true });

export default mongoose.model('MenuMonitor', menuMonitorSchema);
