const menuEntries = (menu) => menu instanceof Map
	? Array.from(menu.entries())
	: menu !== null && typeof menu === 'object' && !Array.isArray(menu)
		? Object.entries(menu)
		: [];

const hasValue = (value) => {
	if (typeof value === 'string') return value.trim().length > 0;
	if (typeof value === 'number') return Number.isFinite(value);
	if (typeof value === 'boolean') return value;
	if (Array.isArray(value)) return value.some(hasValue);
	if (value && typeof value === 'object') return Object.values(value).some(hasValue);
	return false;
};

export default function hasMenuItems(menu) {
	return menuEntries(menu).some(([name, value]) => {
		const normalizedName = String(name).trim().toLowerCase();
		return normalizedName !== 'not available' && normalizedName.length > 0 && hasValue(value);
	});
}
