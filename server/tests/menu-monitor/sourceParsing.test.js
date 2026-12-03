import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSourceType, isPrivateIp } from '../../services/menu-monitor/fetchSource.js';
import { hasUsefulMenuText, inspectHtml } from '../../services/menu-monitor/prepareSource.js';

test('detects PDFs by file signature even behind a short URL', () => {
	assert.equal(detectSourceType(Buffer.from('%PDF-1.7 data'), 'application/octet-stream', 'https://short.example/menu'), 'pdf');
});

test('blocks private, mapped, and reserved network destinations', () => {
	assert.equal(isPrivateIp('127.0.0.1'), true);
	assert.equal(isPrivateIp('10.2.3.4'), true);
	assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
	assert.equal(isPrivateIp('203.0.113.8'), true);
	assert.equal(isPrivateIp('8.8.8.8'), false);
});

test('discovers linked PDFs and menu images', () => {
	const result = inspectHtml(
		`<html><body>
			<a href="/files/happy-hour.pdf">View menu</a>
			<img src="/images/menu-page.jpg" alt="Happy Hour Menu" width="1200" />
			<p>Welcome</p>
		</body></html>`,
		'https://restaurant.example/menu',
	);

	assert.deepEqual(result.pdfUrls, ['https://restaurant.example/files/happy-hour.pdf']);
	assert.equal(result.imageUrls[0], 'https://restaurant.example/images/menu-page.jpg');
});

test('recognizes happy-hour pages with bare prices and prefers the happy-hour PDF', () => {
	const text = 'Happy Hour\nDaily from 2pm to 5pm\nMarinated Olives\n5\nCharred Zucchini Dip\n12\n' + 'Menu details '.repeat(20);
	assert.equal(hasUsefulMenuText(text), true);
	const result = inspectHtml('<html><body><a href="/food.pdf">Food menu</a><a href="/happy-hour.pdf">Download Happy Hour Menu</a></body></html>', 'https://restaurant.example/menu');
	assert.equal(result.pdfUrls[0], 'https://restaurant.example/happy-hour.pdf');
});

test('uses menu images inside a linked happy-hour section', () => {
	const result = inspectHtml(
		'<html><body><img src="/regular.jpg"><div id="happy-hour"><h2>Happy Hour</h2><img src="/happy.jpg"></div></body></html>',
		'https://restaurant.example/menu/#happy-hour',
	);
	assert.deepEqual(result.imageUrls, ['https://restaurant.example/happy.jpg']);
});
