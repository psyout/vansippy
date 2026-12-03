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
	const fragment = decodeURIComponent(new URL(baseUrl).hash.slice(1));
	const section = fragment ? $('[id]').filter((_, element) => $(element).attr('id') === fragment).first() : null;
	const assetRoot = section?.length && (section.find('img').length || section.find('a[href]').length) ? section : $('body');

	$('br, p, li, h1, h2, h3, h4, h5, h6, section, article, div').each((_, element) => {
		$(element).append('\n');
	});

	const text = $('body')
		.text()
		.replace(/\u00a0/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n\s*\n+/g, '\n')
		.trim();

	const pdfCandidates = [];
	assetRoot.find('a[href]').each((_, element) => {
		const href = $(element).attr('href') || '';
		const label = $(element).text();
		if (/\.pdf(?:$|\?)/i.test(href) || (MENU_WORDS.test(label) && /pdf/i.test(href))) {
			pdfCandidates.push({ url: absoluteUrl(href, baseUrl), score: /happy.?hour|aperitivo/i.test(`${label} ${href}`) ? 20 : 0 });
		}
	});
	pdfCandidates.sort((a, b) => b.score - a.score);
	const preferredPdfs = pdfCandidates.some((item) => item.score > 0)
		? pdfCandidates.filter((item) => item.score > 0)
		: pdfCandidates;

	const imageCandidates = [];
	assetRoot.find('img').each((index, element) => {
		const src = $(element).attr('src') || $(element).attr('data-src') || $(element).attr('data-lazy-src');
		if (!src) return;
		const url = absoluteUrl(src, baseUrl);
		const descriptor = [$(element).attr('alt'), $(element).attr('class'), src].filter(Boolean).join(' ');
		const width = Number($(element).attr('width') || 0);
		const height = Number($(element).attr('height') || 0);
		let score = /happy.?hour|aperitivo/i.test(descriptor) ? 20 : MENU_WORDS.test(descriptor) ? 10 : 0;
		if (width >= 600 || height >= 600) score += 3;
		if (/logo|icon|favicon|avatar/i.test(descriptor)) score -= 10;
		imageCandidates.push({ url, score, index });
	});

	imageCandidates.sort((a, b) => b.score - a.score || a.index - b.index);
	const usableImages = imageCandidates.filter((item) => item.score >= 0);
	const preferredImages = usableImages.some((item) => item.score >= 20)
		? usableImages.filter((item) => item.score >= 20)
		: usableImages;

	return {
		text,
		pdfUrls: dedupe(preferredPdfs.map((item) => item.url)),
		imageUrls: dedupe(preferredImages.map((item) => item.url)),
	};
};

const priceCount = (text) => (text.match(/(?:\$\s*\d|\d+(?:\.\d{2})?\s*(?:CAD|USD))/gi) || []).length;
const barePriceCount = (text) => (text.match(/(?:^|\n)\s*\d{1,3}(?:\.\d{2})?\s*(?=\n|$)/gm) || []).length;

export const hasUsefulMenuText = (text) =>
	text.length >= 150 && (priceCount(text) >= 2 || (/happy.?hour|aperitivo/i.test(text) && barePriceCount(text) >= 2));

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
	const hasUsefulText = hasUsefulMenuText(inspected.text);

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
			if (asset.type === 'pdf' || (asset.type === 'image' && /^(image\/png|image\/jpe?g|image\/webp)(?:;|$)/i.test(asset.contentType))) {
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
