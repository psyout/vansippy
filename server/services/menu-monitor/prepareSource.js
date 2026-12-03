import { load } from 'cheerio';
import { fetchSource, sha256 } from './fetchSource.js';

const MENU_WORDS = /menu|happy.?hour|food|drink|lunch|dinner|brunch|cocktail/i;
const ASSET_LIMIT = 4;

const absoluteUrl = (value, baseUrl) => {
	try {
		return new URL(value, baseUrl).href;
	} catch {
		return null;
	}
};

const dedupe = (values) => [...new Set(values.filter(Boolean))];

export const inspectHtml = (html, baseUrl) => {
	const $ = load(html);
	$('script, style, noscript, svg, nav, footer').remove();

	$('br, p, li, h1, h2, h3, h4, h5, h6, section, article, div').each((_, element) => {
		$(element).append('\n');
	});

	const text = $('body')
		.text()
		.replace(/\u00a0/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n\s*\n+/g, '\n')
		.trim();

	const pdfUrls = [];
	$('a[href]').each((_, element) => {
		const href = $(element).attr('href') || '';
		const label = $(element).text();
		if (/\.pdf(?:$|\?)/i.test(href) || (MENU_WORDS.test(label) && /pdf/i.test(href))) {
			pdfUrls.push(absoluteUrl(href, baseUrl));
		}
	});

	const imageCandidates = [];
	$('img').each((index, element) => {
		const src = $(element).attr('src') || $(element).attr('data-src') || $(element).attr('data-lazy-src');
		if (!src) return;
		const url = absoluteUrl(src, baseUrl);
		const descriptor = [$(element).attr('alt'), $(element).attr('class'), src].filter(Boolean).join(' ');
		const width = Number($(element).attr('width') || 0);
		const height = Number($(element).attr('height') || 0);
		let score = MENU_WORDS.test(descriptor) ? 10 : 0;
		if (width >= 600 || height >= 600) score += 3;
		if (/logo|icon|favicon|avatar/i.test(descriptor)) score -= 10;
		imageCandidates.push({ url, score, index });
	});

	imageCandidates.sort((a, b) => b.score - a.score || a.index - b.index);

	return {
		text,
		pdfUrls: dedupe(pdfUrls),
		imageUrls: dedupe(imageCandidates.filter((item) => item.score >= 0).map((item) => item.url)),
	};
};

const priceCount = (text) => (text.match(/(?:\$\s*\d|\d+(?:\.\d{2})?\s*(?:CAD|USD))/gi) || []).length;

const toInputPart = (source) => {
	if (source.type === 'pdf') {
		return {
			type: 'input_file',
			filename: new URL(source.url).pathname.split('/').pop() || 'menu.pdf',
			file_data: `data:application/pdf;base64,${source.buffer.toString('base64')}`,
			detail: 'auto',
		};
	}

	if (source.type === 'image') {
		return {
			type: 'input_image',
			image_url: `data:${source.contentType.split(';')[0] || 'image/jpeg'};base64,${source.buffer.toString('base64')}`,
			detail: 'high',
		};
	}

	throw new Error(`Cannot create an input part for ${source.type}`);
};

export const prepareMenuSource = async (menuUrl) => {
	const primary = await fetchSource(menuUrl);
	if (primary.type !== 'html') {
		return {
			sourceType: primary.type,
			sourceUrl: primary.url,
			contentHash: primary.hash,
			discoveredAssets: [],
			inputParts: [toInputPart(primary)],
		};
	}

	const html = primary.buffer.toString('utf8');
	const inspected = inspectHtml(html, primary.url);
	const inputParts = [];
	const assetSources = [];
	const hasUsefulText = inspected.text.length >= 150 && priceCount(inspected.text) >= 2;

	if (hasUsefulText) {
		inputParts.push({
			type: 'input_text',
			text: `Menu page text from ${primary.url}:\n\n${inspected.text.slice(0, 150_000)}`,
		});
	}

	const assetUrls = inspected.pdfUrls.length
		? inspected.pdfUrls.slice(0, ASSET_LIMIT)
		: !hasUsefulText
			? inspected.imageUrls.slice(0, ASSET_LIMIT)
			: [];

	for (const assetUrl of assetUrls) {
		try {
			const asset = await fetchSource(assetUrl);
			if (asset.type === 'pdf' || asset.type === 'image') {
				assetSources.push(asset);
				inputParts.push(toInputPart(asset));
			}
		} catch (error) {
			console.warn(`Skipping menu asset ${assetUrl}: ${error.message}`);
		}
	}

	if (!inputParts.length) throw new Error('No menu text, PDF, or menu image could be discovered on the page');

	const combinedHash = sha256([primary.hash, ...assetSources.map((asset) => asset.hash)].join(':'));
	const sourceType = assetSources.some((asset) => asset.type === 'pdf')
		? 'pdf'
		: assetSources.some((asset) => asset.type === 'image')
			? 'image'
			: 'html';

	return {
		sourceType,
		sourceUrl: primary.url,
		contentHash: combinedHash,
		discoveredAssets: assetSources.map((asset) => asset.url),
		inputParts,
	};
};
