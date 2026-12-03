const AUTH_TOKEN_KEY = 'vansippy_admin_token';

export const saveAuthToken = (token) => {
	if (token) sessionStorage.setItem(AUTH_TOKEN_KEY, token);
};

export const clearAuthToken = () => {
	sessionStorage.removeItem(AUTH_TOKEN_KEY);
};

export const getAuthHeaders = (headers = {}) => {
	const token = sessionStorage.getItem(AUTH_TOKEN_KEY);
	return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
};

export const authenticatedFetch = (url, options = {}) =>
	fetch(url, {
		...options,
		credentials: 'include',
		headers: getAuthHeaders(options.headers),
	});
