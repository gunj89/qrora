// Vercel serverless function: GET /abc1234  ->  look up link, log the scan, 302 to destination.
// vercel.json rewrites /:code (7 letters/digits) to /api/go?code=:code
import { Client, TablesDB, Query, ID, Permission, Role } from 'node-appwrite';
import { waitUntil } from '@vercel/functions';
import { createHash } from 'node:crypto';

const DB = 'qrora';
const LINKS = 'links';
const CLICKS = 'clicks';
const CODE_RE = /^[A-Za-z0-9]{7}$/;
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|headless|curl|wget|python-requests/i;

let tables;
function db() {
  if (!tables) {
    const client = new Client()
      .setEndpoint(process.env.APPWRITE_ENDPOINT)
      .setProject(process.env.APPWRITE_PROJECT_ID)
      .setKey(process.env.APPWRITE_API_KEY);
    tables = new TablesDB(client);
  }
  return tables;
}

// Tiny per-instance cache so busy QR codes don't hit Appwrite on every scan.
const cache = new Map();
const CACHE_MS = 30_000;

async function findLink(code) {
  const hit = cache.get(code);
  if (hit && hit.exp > Date.now()) return hit.row;
  const res = await db().listRows({
    databaseId: DB,
    tableId: LINKS,
    queries: [Query.equal('code', [code]), Query.limit(1)],
  });
  const row = res.rows[0] || null;
  cache.set(code, { row, exp: Date.now() + CACHE_MS });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return row;
}

export function parseUA(ua = '') {
  const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone|ipod/i.test(ua) ? 'mobile' : 'desktop';
  const os = /iphone|ipad|ipod/i.test(ua) ? 'iOS'
    : /android/i.test(ua) ? 'Android'
    : /windows/i.test(ua) ? 'Windows'
    : /cros/i.test(ua) ? 'ChromeOS'
    : /mac os x|macintosh/i.test(ua) ? 'macOS'
    : /linux/i.test(ua) ? 'Linux' : 'Other';
  const browser = /edg\//i.test(ua) ? 'Edge'
    : /opr\/|opera/i.test(ua) ? 'Opera'
    : /samsungbrowser/i.test(ua) ? 'Samsung Internet'
    : /firefox|fxios/i.test(ua) ? 'Firefox'
    : /chrome|crios/i.test(ua) ? 'Chrome'
    : /safari/i.test(ua) ? 'Safari' : 'Other';
  return { device, os, browser };
}

function refHost(ref) {
  if (!ref) return 'direct';
  try { return new URL(ref).hostname.replace(/^www\./, '').slice(0, 120) || 'direct'; } catch { return 'direct'; }
}

async function logClick(row, req, source) {
  try {
    const h = req.headers;
    const ua = String(h['user-agent'] || '');
    if (BOT_RE.test(ua)) return;
    const ip = String(h['x-forwarded-for'] || '').split(',')[0].trim();
    const day = new Date().toISOString().slice(0, 10);
    // Raw IPs are never stored. This hash changes every day, so people can't be followed across days.
    const salt = process.env.VISITOR_SALT || process.env.APPWRITE_PROJECT_ID || '';
    const visitor = createHash('sha256').update(`${ip}|${ua}|${day}|${salt}`).digest('hex').slice(0, 20);
    const { device, os, browser } = parseUA(ua);
    await db().createRow({
      databaseId: DB,
      tableId: CLICKS,
      rowId: ID.unique(),
      data: {
        linkId: row.$id,
        userId: row.userId,
        source,
        country: String(h['x-vercel-ip-country'] || 'XX').slice(0, 8),
        device, os, browser,
        referrer: refHost(h.referer),
        visitor,
      },
      permissions: [Permission.read(Role.user(row.userId))],
    });
  } catch (err) {
    console.error('logClick failed', err?.message || err);
  }
}

function page(res, status, title, text) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#eef1f6;color:#141a2b">
<main style="text-align:center;padding:24px"><h1 style="font-size:28px;margin:0 0 8px">${title}</h1><p style="color:#5d667c;margin:0 0 20px">${text}</p>
<a href="/" style="color:#2f4bff;font-weight:600">Made with Qrora</a></main></body>`);
}

export default async function handler(req, res) {
  const code = String(req.query?.code || '');
  if (!CODE_RE.test(code)) return page(res, 404, 'Link not found', 'This short link does not exist.');
  try {
    const row = await findLink(code);
    if (!row || !/^https?:\/\//i.test(row.url || '')) return page(res, 404, 'Link not found', 'This short link does not exist.');
    if (row.active === false) return page(res, 410, 'Link turned off', 'The owner of this link has disabled it.');
    const source = req.query?.q ? 'qr' : 'link';
    waitUntil(logClick(row, req, source));
    res.statusCode = 302;
    res.setHeader('Location', row.url);
    res.setHeader('Cache-Control', 'no-store'); // never let browsers or CDNs cache the redirect, or scans would not be counted
    res.end();
  } catch (err) {
    console.error('redirect failed', err?.message || err);
    page(res, 500, 'Something went wrong', 'Please try the link again in a moment.');
  }
}
