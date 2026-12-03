import mongoose from 'mongoose';

const menuChangeSchema = new mongoose.Schema(
	{
		monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuMonitor', required: true, index: true },
		location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
		snapshot: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuSnapshot', required: true, index: true },
		type: {
			type: String,
			enum: ['item_added', 'item_removed', 'name_changed', 'price_changed', 'description_changed'],
			required: true,
		},
		status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
		oldItem: { type: mongoose.Schema.Types.Mixed, default: null },
		newItem: { type: mongoose.Schema.Types.Mixed, default: null },
		confidence: { type: Number, min: 0, max: 1, default: 0 },
	},
	{ timestamps: true },
);

menuChangeSchema.index({ monitor: 1, snapshot: 1, type: 1 });

export default mongoose.model('MenuChange', menuChangeSchema);
