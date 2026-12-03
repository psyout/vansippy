// Coordinates are GeoJSON order: [longitude, latitude]. Returns straight-line kilometres.
export const distanceKm = (from, to) => {
	if (!Array.isArray(from) || !Array.isArray(to) || from.length < 2 || to.length < 2) return null;
	const [lng1, lat1] = from;
	const [lng2, lat2] = to;
	if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return null;

	const toRad = (degrees) => (degrees * Math.PI) / 180;
	const dLat = toRad(lat2 - lat1);
	const dLng = toRad(lng2 - lng1);
	const a = Math.sin(dLat / 2) ** 2
		+ Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
};
