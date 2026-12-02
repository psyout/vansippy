const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const SITE = 'https://vansippy.com';
const BUILD = path.join(__dirname, 'build');
const API = (process.env.VANSIPPY_API_URL || process.env.REACT_APP_SERVER_URL || 'https://api.vansippy.com').replace(/\/$/, '');
const LINK = `<${SITE}/index.md>; rel="alternate"; type="text/markdown", <${SITE}/llms.txt>; rel="describedby"; type="text/plain"`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.md': 'text/markdown', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const PUBLIC_ROUTES = { '/about': 'about.html', '/contact': 'contact.html', '/terms': 'terms.html' };
const RESOURCES = [
  { uri: `${SITE}/index.md`, name: 'VanSippy homepage', description: 'Vancouver happy hour finder overview', mimeType: 'text/markdown', file: 'index.md' },
  { uri: `${SITE}/llms.txt`, name: 'VanSippy site guide', description: 'Links to VanSippy pages', mimeType: 'text/plain', file: 'llms.txt' },
];
let venueCache = { expires: 0, data: [] };

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const cleanText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

async function getVenues() {
  if (Date.now() < venueCache.expires) return venueCache.data;
  try {
    const response = await fetch(`${API}/api/locations`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3500) });
    if (!response.ok) throw new Error(`API status ${response.status}`);
    const payload = await response.json();
    const data = Array.isArray(payload.data) ? payload.data.filter((venue) => venue.name) : [];
    venueCache = { expires: Date.now() + 300000, data };
    return data;
  } catch {
    return venueCache.data;
  }
}

function send(res, status, body, type, extra = {}) {
  res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff', ...extra });
  res.end(body);
}

async function serveFile(res, file, status = 200, extra = {}) {
  const fullPath = path.join(BUILD, file);
  try {
    const body = await fs.readFile(fullPath);
    const extension = path.extname(file).toLowerCase();
    res.writeHead(status, { 'content-type': `${MIME[extension] || 'application/octet-stream'}${['.html', '.js', '.css', '.json', '.xml', '.txt', '.md', '.svg'].includes(extension) ? '; charset=utf-8' : ''}`, 'x-content-type-options': 'nosniff', ...extra });
    res.end(body);
  } catch {
    send(res, 404, 'Not found', 'text/plain');
  }
}

function mcpReply(res, id, result, status = 200) {
  send(res, status, JSON.stringify({ jsonrpc: '2.0', id, result }), 'application/json', { 'cache-control': 'no-store', 'access-control-allow-origin': SITE });
}

function mcpError(res, id, code, message, status = 200) {
  send(res, status, JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }), 'application/json', { 'cache-control': 'no-store', 'access-control-allow-origin': SITE });
}

async function handleMcp(req, res) {
  const origin = req.headers.origin;
  if (origin && origin !== SITE && origin !== 'https://www.vansippy.com') return send(res, 403, 'Forbidden', 'text/plain');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': SITE, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'Content-Type, Accept, MCP-Protocol-Version' });
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, 'Method not allowed', 'text/plain', { allow: 'POST, OPTIONS' });
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 32768) return mcpError(res, null, -32600, 'Request too large', 413);
  }
  let message;
  try { message = JSON.parse(body); } catch { return mcpError(res, null, -32700, 'Invalid JSON', 400); }
  if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return mcpError(res, message?.id ?? null, -32600, 'Invalid request', 400);
  if (message.id === undefined) { res.writeHead(202); return res.end(); }
  switch (message.method) {
    case 'initialize': return mcpReply(res, message.id, { protocolVersion: '2025-06-18', capabilities: { resources: { listChanged: false } }, serverInfo: { name: 'com.vansippy/happy-hour', title: 'VanSippy Happy Hour', version: '1.0.0' }, instructions: 'Read the published resources for VanSippy site information. Confirm venue offers directly with venues.' });
    case 'ping': return mcpReply(res, message.id, {});
    case 'resources/list': return mcpReply(res, message.id, { resources: RESOURCES.map(({ file, ...resource }) => resource) });
    case 'resources/read': {
      const resource = RESOURCES.find((item) => item.uri === message.params?.uri);
      if (!resource) return mcpError(res, message.id, -32002, 'Resource not found');
      const text = await fs.readFile(path.join(BUILD, resource.file), 'utf8');
      return mcpReply(res, message.id, { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text }] });
    }
    default: return mcpError(res, message.id, -32601, 'Method not found');
  }
}

async function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !(new URL(req.url, SITE).pathname === '/mcp' && ['POST', 'OPTIONS'].includes(req.method))) return send(res, 405, 'Method not allowed', 'text/plain');
  const pathname = new URL(req.url, SITE).pathname;
  if (pathname === '/mcp') return handleMcp(req, res);
  if (pathname === '/') {
    const venues = await getVenues();
    const common = { link: LINK, vary: 'Accept', 'cache-control': 'public, max-age=300' };
    if (req.headers.accept?.split(',').some((part) => part.trim().startsWith('text/markdown'))) {
      const markdown = [
        '# VanSippy: Vancouver happy hour finder', '',
        'Explore Vancouver bars, pubs and restaurants with happy hour food and drink specials. Search by venue or neighbourhood, browse the map and check the listed offers and hours. Confirm current details with the venue before visiting.', '',
        ...(venues.length ? ['## Venues', '', ...venues.map((venue) => `- ${cleanText(venue.name)}${venue.neighbourhoods ? ` — ${cleanText(venue.neighbourhoods)}` : ''}${venue.address ? `; ${cleanText(venue.address)}` : ''}`), ''] : []),
        '## Site information', '', `- [About](${SITE}/about)`, `- [Contact](${SITE}/contact)`, `- [Terms](${SITE}/terms)`, '- Email: [cheers@vansippy.com](mailto:cheers@vansippy.com)',
      ].join('\n');
      return send(res, 200, markdown, 'text/markdown', common);
    }
    let html = await fs.readFile(path.join(BUILD, 'index.html'), 'utf8');
    if (venues.length) {
      const list = `<section aria-labelledby="venue-list-title"><h2 id="venue-list-title">Vancouver happy hour venues</h2><ul>${venues.map((venue) => `<li><strong>${escapeHtml(venue.name)}</strong>${venue.neighbourhoods ? ` — ${escapeHtml(venue.neighbourhoods)}` : ''}${venue.address ? `; ${escapeHtml(venue.address)}` : ''}</li>`).join('')}</ul></section>`;
      html = html.replace('</main></div>', `${list}</main></div>`);
    }
    return send(res, 200, html, 'text/html', common);
  }
  if (PUBLIC_ROUTES[pathname]) return serveFile(res, PUBLIC_ROUTES[pathname]);
  if (pathname === '/admin' || pathname === '/add-location' || pathname === '/business-login' || /^\/edit-business\/[a-f\d]{24}$/i.test(pathname) || /^\/business\/[a-f\d]{24}\/edit$/i.test(pathname)) return serveFile(res, 'index.html', 200, { 'x-robots-tag': 'noindex' });
  const business = pathname.match(/^\/business\/([a-f\d]{24})$/i);
  if (business) {
    try {
      const response = await fetch(`${API}/api/locations/${business[1]}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3500) });
      if (response.status === 404) return serveFile(res, '404.html', 404);
      if (!response.ok) return send(res, 503, 'Business listings temporarily unavailable', 'text/plain');
      return serveFile(res, 'index.html', 200, { 'x-robots-tag': 'noindex' });
    } catch { return send(res, 503, 'Business listings temporarily unavailable', 'text/plain'); }
  }
  let file;
  try { file = decodeURIComponent(pathname).replace(/^\/+/, ''); } catch { return serveFile(res, '404.html', 404); }
  if (!file || file.includes('..') || file.includes('\\') || (file.startsWith('.') && file !== '.well-known/mcp/server-card.json') || !/^[\w./-]+$/.test(file)) return serveFile(res, '404.html', 404);
  const fullPath = path.resolve(BUILD, file);
  if (!fullPath.startsWith(`${BUILD}${path.sep}`)) return serveFile(res, '404.html', 404);
  try {
    const info = await fs.stat(fullPath);
    if (!info.isFile()) return serveFile(res, '404.html', 404);
  } catch { return serveFile(res, '404.html', 404); }
  return serveFile(res, file, 200, file === '.well-known/mcp/server-card.json' ? { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' } : {});
}

const port = Number(process.env.PORT) || 3000;
http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('Request failed:', error);
    if (!res.headersSent) send(res, 500, 'Internal server error', 'text/plain');
  });
}).listen(port, '0.0.0.0', () => console.log(`VanSippy frontend listening on ${port}`));
