import { load } from 'cheerio';
import Location from '../../models/locations.model.js';
import MenuMonitor from '../../models/menuMonitor.model.js';
import MenuSourceDiscovery from '../../models/menuSourceDiscovery.model.js';
import { fetchSource } from './fetchSource.js';
import { prepareMenuSource } from './prepareSource.js';
import { extractMenu } from './extractMenu.js';

const HAPPY_HOUR = /happy[\s_-]?hour|aperitivo/i;
const THIRD_PARTY = /(?:^|\.)(?:instagram\.com|facebook\.com|foodgressing\.com|yelp\.com|tripadvisor\.com|happyhourvancouver\.ca)$/i;
const RETRY_MS = 7 * 24 * 60 * 60 * 1000;
const normalUrl = (value) => {
	try {
		const url = new URL(value);
		return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}`.toLowerCase();
	} catch { return String(value || '').trim().toLowerCase(); }
};

export const candidateMenuUrls = async (website) => {
	const source = await fetchSource(website);
	if (source.type !== 'html') return HAPPY_HOUR.test(source.url) ? [source.url] : [];
	const $ = load(source.buffer.toString('utf8'));
	const siteHost = new URL(source.url).hostname.replace(/^www\./, '');
	const candidates = [];
	$('a[href]').each((_, element) => {
		const href = $(element).attr('href') || '';
		const label = $(element).text();
		if (!HAPPY_HOUR.test(`${label} ${href}`)) return;
		try {
			const url = new URL(href, source.url);
			if (url.hostname.replace(/^www\./, '') !== siteHost) return;
			if (url.pathname === new URL(source.url).pathname && !url.hash && !HAPPY_HOUR.test(url.pathname)) return;
			candidates.push(url.href);
		} catch { /* Ignore malformed page links. */ }
	});
	const heading = $('h1,h2,h3,h4,h5,h6').toArray().some((element) => HAPPY_HOUR.test($(element).text()));
	if (heading) candidates.push(source.url);
	return [...new Set(candidates)].slice(0, 4);
};

export const discoverMenuSources = async ({ limit = 8, force = false } = {}) => {
	const [locations, monitors, attempts] = await Promise.all([
		Location.find({ isHidden: { $ne: true } }).select('name website').lean(),
		MenuMonitor.find().select('location').lean(),
		MenuSourceDiscovery.find().lean(),
	]);
	const monitored = new Set(monitors.map((monitor) => String(monitor.location)));
	const previous = new Map(attempts.map((attempt) => [String(attempt.location), attempt]));
	const websiteCounts = new Map();
	for (const location of locations) {
		if (location.website) websiteCounts.set(normalUrl(location.website), (websiteCounts.get(normalUrl(location.website)) || 0) + 1);
	}
	const ready = locations.filter((location) => {
		if (monitored.has(String(location._id))) return false;
		const attempt = previous.get(String(location._id));
		return force || !attempt || attempt.website !== location.website || Date.now() - new Date(attempt.lastAttemptAt).getTime() >= RETRY_MS;
	}).sort((a, b) => {
		const previousA = previous.get(String(a._id));
		const previousB = previous.get(String(b._id));
		const freshA = !previousA || previousA.website !== a.website;
		const freshB = !previousB || previousB.website !== b.website;
		return Number(freshB) - Number(freshA);
	}).slice(0, limit);
	const results = [];

	for (const location of ready) {
		let status = 'needs_source';
		let sourceUrl;
		let reason = '';
		try {
			if (!location.website) throw new Error('No business website is saved.');
			if (THIRD_PARTY.test(new URL(location.website).hostname)) throw new Error('Saved link is a social or third-party page, not the restaurant menu.');
			if (websiteCounts.get(normalUrl(location.website)) > 1) throw new Error('This website is assigned to multiple businesses.');
			const candidates = await candidateMenuUrls(location.website);
			if (!candidates.length) throw new Error('No clearly labeled happy-hour menu was found on the website.');
			const errors = [];
			for (const candidate of candidates) {
				try {
					const prepared = await prepareMenuSource(candidate);
					const extracted = await extractMenu({ inputParts: prepared.inputParts });
					if (extracted.items.filter((item) => item.prices.length).length < 2 || extracted.overallConfidence < 0.75 || !extracted.happyHourHours.trim()) {
						errors.push(`${candidate}: insufficient priced items or no explicit happy-hour hours`);
						continue;
					}
					const oldAsset = prepared.discoveredAssets.find((asset) => {
						const year = asset.match(/(?:^|[/-])(20\d{2})(?:[/-]|$)/)?.[1];
						return year && Number(year) < new Date().getUTCFullYear();
					});
					if (oldAsset && !HAPPY_HOUR.test(oldAsset)) {
						errors.push(`${candidate}: menu asset may be outdated (${oldAsset})`);
						continue;
					}
					sourceUrl = candidate;
					await MenuMonitor.findOneAndUpdate(
						{ location: location._id, url: sourceUrl },
						{ $set: { label: 'Happy Hour', active: true, sourceType: prepared.sourceType, currency: 'CAD' } },
						{ upsert: true, new: true, runValidators: true },
					);
					status = 'enrolled';
					break;
				} catch (error) { errors.push(`${candidate}: ${error.message}`); }
			}
			if (!sourceUrl) reason = errors.join('; ').slice(0, 1000);
		} catch (error) {
			reason = error.message;
			status = /fetch failed|ENOTFOUND|HTTP|exceeds|timeout/i.test(reason) ? 'failed' : 'needs_source';
		}
		await MenuSourceDiscovery.findOneAndUpdate(
			{ location: location._id },
			{ $set: { website: location.website || '', status, sourceUrl: sourceUrl || '', reason, lastAttemptAt: new Date() } },
			{ upsert: true },
		);
		results.push({ businessName: location.name, status, sourceUrl, reason });
	}
	return results;
};
