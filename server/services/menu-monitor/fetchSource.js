import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 5;

export const isPrivateIp = (address) => {
	if (net.isIPv4(address)) {
		const octets = address.split('.').map(Number);
		return (
			octets[0] === 0 ||
			octets[0] === 10 ||
			octets[0] === 127 ||
			(octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) ||
			(octets[0] === 169 && octets[1] === 254) ||
			(octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
			(octets[0] === 192 && octets[1] === 168) ||
			(octets[0] === 192 && octets[1] === 0 && [0, 2].includes(octets[2])) ||
			(octets[0] === 198 && [18, 19, 51].includes(octets[1])) ||
			(octets[0] === 203 && octets[1] === 0 && octets[2] === 113) ||
			octets[0] >= 224
		);
	}

	if (net.isIPv6(address)) {
		const normalized = address.toLowerCase();
		if (normalized.startsWith('::ffff:')) return isPrivateIp(normalized.slice(7));
		return normalized === '::1' || normalized === '::' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:');
	}

	return true;
};

export const assertPublicHttpUrl = async (value) => {
	let url;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`Invalid menu URL: ${value}`);
	}

	if (!['http:', 'https:'].includes(url.protocol)) {
		throw new Error('Menu URLs must use HTTP or HTTPS');
	}

	if (url.username || url.password) {
		throw new Error('Menu URLs cannot contain credentials');
	}

	const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
	if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
		throw new Error('Menu URL resolves to a private or unavailable network address');
	}

	return url;
};

const readLimitedBody = async (response, maxBytes) => {
	const declaredLength = Number(response.headers.get('content-length'));
	if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
		throw new Error(`Menu source exceeds the ${maxBytes}-byte download limit`);
	}

	const chunks = [];
	let total = 0;
	for await (const chunk of response.body) {
		total += chunk.length;
		if (total > maxBytes) throw new Error(`Menu source exceeds the ${maxBytes}-byte download limit`);
		chunks.push(chunk);
	}

	return Buffer.concat(chunks);
};

export const detectSourceType = (buffer, contentType = '', url = '') => {
	const normalizedType = contentType.toLowerCase();
	if (buffer.subarray(0, 5).toString() === '%PDF-' || normalizedType.includes('application/pdf') || /\.pdf(?:$|\?)/i.test(url)) return 'pdf';
	if (normalizedType.startsWith('image/') || /\.(?:jpe?g|png|webp)(?:$|\?)/i.test(url)) return 'image';
	if (normalizedType.includes('text/html') || /<html[\s>]/i.test(buffer.subarray(0, 1000).toString())) return 'html';
	throw new Error(`Unsupported menu source type: ${contentType || 'unknown'}`);
};

export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

export const fetchSource = async (sourceUrl, options = {}) => {
	const maxBytes = Number(options.maxBytes || process.env.MENU_MAX_DOWNLOAD_BYTES || DEFAULT_MAX_BYTES);
	const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
	let currentUrl = (await assertPublicHttpUrl(sourceUrl)).href;

	for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
		const response = await fetch(currentUrl, {
			redirect: 'manual',
			signal: AbortSignal.timeout(timeoutMs),
			headers: {
				'User-Agent': 'VanSippyMenuMonitor/1.0 (+https://vansippy.com)',
				Accept: 'text/html,application/pdf,image/*;q=0.9,*/*;q=0.1',
			},
		});

		if ([301, 302, 303, 307, 308].includes(response.status)) {
			if (redirects === MAX_REDIRECTS) throw new Error('Menu source redirected too many times');
			const location = response.headers.get('location');
			if (!location) throw new Error('Menu source returned a redirect without a destination');
			currentUrl = (await assertPublicHttpUrl(new URL(location, currentUrl).href)).href;
			continue;
		}

		if (!response.ok) throw new Error(`Menu source returned HTTP ${response.status}`);
		const buffer = await readLimitedBody(response, maxBytes);
		const contentType = response.headers.get('content-type') || '';

		return {
			url: currentUrl,
			buffer,
			contentType,
			type: detectSourceType(buffer, contentType, currentUrl),
			hash: sha256(buffer),
		};
	}

	throw new Error('Unable to retrieve menu source');
};
