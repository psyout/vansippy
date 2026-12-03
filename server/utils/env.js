export const normalizeEnvValue = (value) => {
	const normalized = value?.trim();
	if (!normalized) return '';

	const first = normalized[0];
	const last = normalized[normalized.length - 1];
	if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
		return normalized.slice(1, -1).trim();
	}

	return normalized;
};
