import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSourceType, isPrivateIp } from '../../services/menu-monitor/fetchSource.js';
import { inspectHtml } from '../../services/menu-monitor/prepareSource.js';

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
