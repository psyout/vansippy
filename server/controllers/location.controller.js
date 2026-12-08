import mongoose from 'mongoose';
import Location from '../models/locations.model.js';
import MenuMonitor from '../models/menuMonitor.model.js';
import MenuSnapshot from '../models/menuSnapshot.model.js';
import MenuListingAudit from '../models/menuListingAudit.model.js';
import MenuSourceDiscovery from '../models/menuSourceDiscovery.model.js';

const allowedLocationFields = [
	'name',
	'address',
	'coordinates',
	'province',
	'city',
	'postal_code',
	'contact_number',
	'website',
	'full_address',
	'neighbourhoods',
	'image',
	'category',
	'hours',
	'drinks',
	'food',
	'specials',
];

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Map);

const normalizeMenuValue = (value) => {
	if (value === undefined || value === null) return value;

	if (Array.isArray(value)) {
		return value.map((item) => String(item).trim()).filter(Boolean);
	}

	if (isPlainObject(value)) {
		const normalized = { ...value };

		if (Array.isArray(value.items)) {
			normalized.items = value.items.map((item) => String(item).trim()).filter(Boolean);
		}

		if (value.price !== undefined && value.price !== null) {
			normalized.price = String(value.price).trim();
		}

		return normalized;
	}

	return String(value).trim();
};

const mapFromEntries = (value, entryToPair, { stringifyValues = false } = {}) => {
	const mapped = new Map();

	if (!value) return mapped;

	const normalizeValue = (mapValue) => (stringifyValues ? String(mapValue).trim() : normalizeMenuValue(mapValue));

	const assertValidMapKey = (key) => {
		const keyString = String(key).trim();
		if (keyString.includes('.') || keyString.startsWith('$')) {
			const err = new Error(`Invalid key '${keyString}'. Keys cannot contain '.' or start with '$'.`);
			err.status = 400;
			throw err;
		}
		return keyString;
	};

	if (value instanceof Map) {
		value.forEach((mapValue, key) => {
			if (key && mapValue !== undefined && mapValue !== null) mapped.set(assertValidMapKey(key), normalizeValue(mapValue));
		});
		return mapped;
	}

	if (Array.isArray(value)) {
		value.forEach((entry) => {
			const pair = entryToPair(entry);
			if (pair) mapped.set(pair[0], pair[1]);
		});
		return mapped;
	}

	if (isPlainObject(value)) {
		Object.entries(value).forEach(([key, mapValue]) => {
			if (key && mapValue !== undefined && mapValue !== null) mapped.set(assertValidMapKey(key), normalizeValue(mapValue));
		});
	}

	return mapped;
};

const normalizeNestedMapValue = (value) => {
	if (value === undefined || value === null) return value;

	if (Array.isArray(value)) {
		return value.map((item) => normalizeNestedMapValue(item)).filter((item) => item !== undefined && item !== null);
	}

	if (isPlainObject(value) || value instanceof Map) {
		const normalizedMap = mapFromEntries(value, (entry) => {
			if (!entry) return null;
			if (Array.isArray(entry) && entry.length >= 2) {
				return [entry[0], normalizeNestedMapValue(entry[1])];
			}
			if (isPlainObject(entry) && entry.key !== undefined) {
				return [entry.key, normalizeNestedMapValue(entry.value)];
			}
			return null;
		});

		return Object.fromEntries(normalizedMap);
	}

	return String(value).trim();
};

const normalizeSpecials = (specials) => {
	const days = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
	if (!isPlainObject(specials) && !(specials instanceof Map)) {
		const err = new Error('Specials must be an object.');
		err.status = 400;
		throw err;
	}
	for (const [day, menu] of Object.entries(specials instanceof Map ? Object.fromEntries(specials) : specials)) {
		if (day === 'notes') {
			if (typeof menu !== 'string') {
				const err = new Error('Specials notes must be text.');
				err.status = 400;
				throw err;
			}
			continue;
		}
		if (!days.has(day) || !isPlainObject(menu)) {
			const err = new Error(`Invalid specials day '${day}'. Use a weekday with food and/or drinks.`);
			err.status = 400;
			throw err;
		}
		for (const [type, items] of Object.entries(menu)) {
			if (!['drinks', 'food'].includes(type) || !isPlainObject(items)) {
				const err = new Error(`Specials ${day}.${type} must be a food or drinks object.`);
				err.status = 400;
				throw err;
			}
			for (const [name, value] of Object.entries(items)) {
				const validDetail = isPlainObject(value) &&
					Object.keys(value).every((key) => ['price', 'description', 'items'].includes(key)) &&
					(value.price === undefined || typeof value.price === 'string') &&
					(value.description === undefined || typeof value.description === 'string') &&
					(value.items === undefined || (Array.isArray(value.items) && value.items.every((item) => typeof item === 'string')));
				if (!name.trim() || (typeof value !== 'string' && !validDetail)) {
					const err = new Error(`Invalid specials item '${name}' in ${day}.${type}.`);
					err.status = 400;
					throw err;
				}
			}
		}
	}
	const normalized = normalizeNestedMapValue(specials);
	if (isPlainObject(normalized)) {
		return normalized;
	}
	return {};
};

const normalizeHours = (hours) =>
	mapFromEntries(
		hours,
		(hour) => {
			if (!hour?.days || !hour?.from || !hour?.to) return null;
			return [String(hour.days).trim(), `${String(hour.from).trim()} - ${String(hour.to).trim()}`];
		},
		{ stringifyValues: true },
	);

const normalizeMenu = (items) =>
	mapFromEntries(items, (item) => {
		if (!item?.name || item.price === undefined || item.price === null) return null;
		return [String(item.name).trim(), normalizeMenuValue(item.price)];
	});

const validateCoordinates = (coordinates) => {
	if (!Array.isArray(coordinates) || coordinates.length !== 2) {
		return 'Coordinates must be an array with exactly 2 elements [longitude, latitude]';
	}

	const [longitude, latitude] = coordinates.map(Number);

	if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
		return 'Coordinates must contain valid numeric longitude and latitude values';
	}

	if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
		return 'Coordinates are out of range. Longitude must be -180 to 180 and latitude must be -90 to 90';
	}

	return null;
};

const sanitizeLocationPayload = (payload = {}) => {
	const sanitized = {};

	allowedLocationFields.forEach((field) => {
		if (Object.prototype.hasOwnProperty.call(payload, field)) {
			sanitized[field] = payload[field];
		}
	});

	if (sanitized.coordinates) {
		sanitized.coordinates = sanitized.coordinates.map(Number);
	}

	if (Object.prototype.hasOwnProperty.call(sanitized, 'hours')) sanitized.hours = normalizeHours(sanitized.hours);
	if (Object.prototype.hasOwnProperty.call(sanitized, 'drinks')) sanitized.drinks = normalizeMenu(sanitized.drinks);
	if (Object.prototype.hasOwnProperty.call(sanitized, 'food')) sanitized.food = normalizeMenu(sanitized.food);
	if (Object.prototype.hasOwnProperty.call(sanitized, 'specials')) sanitized.specials = normalizeSpecials(sanitized.specials);

	return sanitized;
};

const validateLocationPayload = (payload, { partial = false } = {}) => {
	const errors = [];

	if (!partial) {
		if (!payload.name) errors.push('Name is required');
		if (!payload.address) errors.push('Address is required');
		if (!payload.coordinates) errors.push('Coordinates are required');
	}

	if (payload.coordinates) {
		const coordinatesError = validateCoordinates(payload.coordinates);
		if (coordinatesError) errors.push(coordinatesError);
	}

	return errors;
};

export const getLocations = async (req, res) => {
	try {
		const locations = await Location.find({ isHidden: { $ne: true } });
		res.status(200).json({ success: true, data: locations });
	} catch (error) {
		console.error('Error fetching locations:', error.message);
		res.status(500).json({ success: false, message: 'Server error' });
	}
};

export const getAdminLocations = async (req, res) => {
	try {
		const locations = await Location.find({}).sort({ name: 1 });
		res.status(200).json({ success: true, data: locations });
	} catch (error) {
		console.error('Error fetching admin locations:', error.message);
		res.status(500).json({ success: false, message: 'Server error' });
	}
};

export const getLocationById = async (req, res) => {
	const { id } = req.params;

	if (!mongoose.Types.ObjectId.isValid(id)) {
		return res.status(400).json({ success: false, message: 'Invalid ID format' });
	}

	try {
		const location = await Location.findOne({ _id: id, isHidden: { $ne: true } });

		if (!location) {
			return res.status(404).json({ success: false, message: 'Location not found' });
		}

		return res.status(200).json({ success: true, data: location });
	} catch (error) {
		console.error('Error fetching location:', error.message);
		return res.status(500).json({ success: false, message: 'Server error' });
	}
};

export const setLocationVisibility = async (req, res) => {
	const { id } = req.params;
	if (!mongoose.Types.ObjectId.isValid(id) || typeof req.body?.isHidden !== 'boolean') {
		return res.status(400).json({ success: false, message: 'Choose whether to hide this business.' });
	}
	try {
		const location = await Location.findByIdAndUpdate(id, { $set: { isHidden: req.body.isHidden } }, { new: true, timestamps: false });
		if (!location) return res.status(404).json({ success: false, message: 'Business not found' });
		if (req.body.isHidden) await MenuMonitor.updateMany({ location: id }, { $set: { active: false } });
		return res.json({ success: true, data: { id, isHidden: location.isHidden } });
	} catch (error) {
		console.error('Error changing business visibility:', error);
		return res.status(500).json({ success: false, message: 'Could not change business visibility' });
	}
};

export const addLocation = async (req, res) => {
	try {
		const location = sanitizeLocationPayload(req.body);
		const validationErrors = validateLocationPayload(location);

		if (validationErrors.length) {
			return res.status(400).json({
				success: false,
				message: 'Validation error',
				errors: validationErrors,
			});
		}

		const newLocation = new Location(location);

		await newLocation.save();
		res.status(201).json({ success: true, data: newLocation });
	} catch (error) {
		console.error('Error saving location:', error);

		if (error.status) {
			return res.status(error.status).json({ success: false, message: error.message });
		}

		if (error.name === 'ValidationError') {
			const validationErrors = Object.values(error.errors).map((err) => err.message);
			return res.status(400).json({
				success: false,
				message: 'Validation error',
				errors: validationErrors,
			});
		}

		res.status(500).json({ success: false, message: 'Server error', error: error.message });
	}
};

export const updateLocation = async (req, res) => {
	const { id } = req.params;

	if (!mongoose.Types.ObjectId.isValid(id)) {
		return res.status(400).json({ success: false, message: 'Invalid ID format' });
	}

	try {
		const updates = sanitizeLocationPayload(req.body);
		const validationErrors = validateLocationPayload(updates, { partial: true });

		if (validationErrors.length) {
			return res.status(400).json({
				success: false,
				message: 'Validation error',
				errors: validationErrors,
			});
		}

		const updatedLocation = await Location.findByIdAndUpdate(
			id,
			{ $set: updates },
			{
				new: true,
				runValidators: true,
			},
		);

		if (!updatedLocation) {
			return res.status(404).json({ success: false, message: 'Location not found' });
		}

		res.status(200).json({ success: true, data: updatedLocation });
	} catch (error) {
		console.error('Error updating location:', error);

		if (error.status) {
			return res.status(error.status).json({ success: false, message: error.message });
		}

		if (error.name === 'ValidationError') {
			const validationErrorsFromMongoose = Object.values(error.errors).map((err) => err.message);
			return res.status(400).json({
				success: false,
				message: 'Validation error',
				errors: validationErrorsFromMongoose,
			});
		}

		res.status(500).json({ success: false, message: 'Server error', error: error.message });
	}
};

export const deleteLocation = async (req, res) => {
	const { id } = req.params;

	if (!mongoose.Types.ObjectId.isValid(id)) {
		return res.status(400).json({ success: false, message: 'Invalid ID format' });
	}

	try {
		if (!await Location.exists({ _id: id })) {
			return res.status(404).json({ success: false, message: 'Location not found' });
		}
		const session = await mongoose.startSession();
		try {
			await session.withTransaction(async () => {
				const monitors = await MenuMonitor.find({ location: id }).select('_id').session(session);
				const monitorIds = monitors.map((monitor) => monitor._id);
				await MenuListingAudit.deleteMany({ $or: [{ location: id }, { monitor: { $in: monitorIds } }] }).session(session);
				await MenuSnapshot.deleteMany({ $or: [{ location: id }, { monitor: { $in: monitorIds } }] }).session(session);
				await MenuMonitor.deleteMany({ location: id }).session(session);
				await MenuSourceDiscovery.deleteMany({ location: id }).session(session);
				await Location.deleteOne({ _id: id }).session(session);
			});
		} finally {
			await session.endSession();
		}
		res.status(200).json({ success: true, message: 'Location deleted' });
	} catch (error) {
		console.error('Error deleting location:', error.message);
		res.status(500).json({ success: false, message: 'Server Error' });
	}
};
