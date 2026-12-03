import mongoose from 'mongoose';

const schema = new mongoose.Schema({
	location: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', required: true, unique: true },
	website: { type: String, default: '' },
	status: { type: String, enum: ['enrolled', 'needs_source', 'failed'], required: true },
	sourceUrl: String,
	reason: String,
	lastAttemptAt: { type: Date, default: Date.now },
}, { timestamps: true });

export default mongoose.model('MenuSourceDiscovery', schema);
