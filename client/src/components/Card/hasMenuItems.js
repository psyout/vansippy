export default function hasMenuItems(menu) {
	if (menu instanceof Map) return menu.size > 0;
	return menu !== null && typeof menu === 'object' && !Array.isArray(menu) && Object.keys(menu).length > 0;
}
