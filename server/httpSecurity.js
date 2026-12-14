const { event } = require('./security');
const headers = Object.fromEntries(require('../vercel.json').headers[0].headers.map(({ key, value }) => [key, value]));

function production() { return process.env.NODE_ENV === 'production'; }

// Deployment URLs are provided by Vercel, never by request headers.
function origins() {
  const list = new Set([
    'https://nutriscan-six-theta.vercel.app',
    'https://nutriscan-dummybunny966-6248s-projects.vercel.app',
    'https://nutriscan-git-main-dummybunny966-6248s-projects.vercel.app',
  ]);
  if (process.env.VERCEL === '1') {
    for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
      if (host && /^[a-z0-9.-]+\.vercel\.app$/i.test(host)) list.add('https://' + host);
    }
  }
  if (process.env.APP_ORIGIN) {
    const url = new URL(process.env.APP_ORIGIN);
    if (url.protocol !== 'https:' || url.origin !== process.env.APP_ORIGIN) throw new Error('Invalid APP_ORIGIN');
    list.add(url.origin);
  }
  return list;
}

function transport(req, res, next) {
  if (!production()) return next();
  res.set(headers);
  const secure = req.secure || (process.env.VERCEL === '1' && req.get('x-forwarded-proto') === 'https');
  if (secure) return next();
  const target = 'https://' + req.get('host');
  if (!origins().has(target)) return res.sendStatus(400);
  if (!['GET', 'HEAD'].includes(req.method)) return res.sendStatus(403);
  return res.redirect(308, target + req.originalUrl);
}

function browserPolicy(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('origin');
  const allowed = production()
    ? origin === 'https://' + req.get('host') && origins().has(origin)
    : origin === 'http://localhost:3000' || (origin === 'http://' + req.get('host') && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  // Browser writes require a non-simple header. Never grant cross-origin
  // preflight in production. Google redirects use one-time state + PKCE.
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if ((origin && !allowed) || (write && (req.get('X-NutriScan') !== '1'
    || (production() && (!allowed || ['same-site', 'cross-site'].includes(req.get('sec-fetch-site'))))))) {
    event('request.origin_rejected');
    return res.status(403).json({ message: 'Open NutriScan directly and try again.' });
  }
  return next();
}

function validateBody(req, res, next) {
  const body = req.body;
  const safe = (value, depth) => {
    if (depth > 10) return false;
    if (!value || typeof value !== 'object') return true;
    return Object.keys(value).every(key => !key.startsWith('$') && !key.includes('.')
      && !['__proto__', 'constructor', 'prototype'].includes(key) && safe(value[key], depth + 1));
  };
  if (Array.isArray(body) || !safe(body, 0)) {
    event('request.invalid_body');
    return res.status(400).json({ message: 'Invalid request data.' });
  }
  return next();
}

module.exports = { transport, browserPolicy, validateBody };
