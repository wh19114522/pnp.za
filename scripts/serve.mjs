/**
 * 本地预览服务器：模拟 Cloudflare Pages 的 static + _redirects + _headers 语义。
 * 用法: node scripts/serve.mjs [port]
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';

const ROOT = path.resolve(process.cwd(), 'dist');
const PORT = Number(process.argv[2] || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function parseHeaders() {
  const file = path.join(ROOT, '_headers');
  const map = new Map();
  const rules = [];
  if (!fs.existsSync(file)) return rules;
  let current = null;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), headers: {} };
      rules.push(current);
    } else if (current) {
      const idx = raw.indexOf(':');
      if (idx > 0) current.headers[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
    }
  }
  return rules;
}

const headerRules = parseHeaders();

function matchPattern(pattern, pathname) {
  if (pattern === '/*') return true;
  if (pattern.endsWith('/*')) return pathname.startsWith(pattern.slice(0, -1));
  return pattern === pathname;
}

function applyHeaders(res, pathname) {
  for (const rule of headerRules) {
    if (matchPattern(rule.pattern, pathname)) {
      for (const [k, v] of Object.entries(rule.headers)) res.setHeader(k, v);
    }
  }
}

function redirects() {
  const file = path.join(ROOT, '_redirects');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/))
    .filter((p) => p.length >= 2);
}

const redirectRules = redirects();

function resolveTarget(pathname) {
  const rel = decodeURIComponent(pathname.replace(/^\/+/, ''));
  const direct = path.join(ROOT, rel);
  if (rel && fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
  const asHtml = path.join(ROOT, rel, 'index.html');
  if (rel && fs.existsSync(asHtml)) return asHtml;
  for (const [from, to] of redirectRules) {
    if (from.endsWith('/*') && pathname.startsWith(from.slice(0, -1))) return path.join(ROOT, to.replace(/^\/+/, ''));
    if (from === pathname) return path.join(ROOT, to.replace(/^\/+/, ''));
  }
  return null;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  /* ---- /img/<host>/<path>：与线上 functions/img 一致的同源图片代理 ---- */
  if (url.pathname.startsWith('/img/')) {
    const ALLOW = {
      'cdn-prd-02.pnp.co.za': 'https://cdn-prd-02.pnp.co.za/',
      'pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com': 'https://pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com/',
      'pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com': 'https://pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com/',
    };
    const seg = url.pathname.slice(5).split('/');
    const host = (seg.shift() || '').toLowerCase();
    const rest = seg.join('/');
    const base = ALLOW[host];
    if (!base || !rest) {
      res.statusCode = 404;
      return res.end('not found');
    }
    fetch(base + rest + (url.search || ''), {
      headers: {
        Accept: 'image/*,*/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',
      },
    })
      .then(async (r) => {
        res.statusCode = r.status;
        res.setHeader('Content-Type', r.headers.get('content-type') || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.end(Buffer.from(await r.arrayBuffer()));
      })
      .catch(() => {
        res.statusCode = 502;
        res.end('bad gateway');
      });
    return;
  }
  /* ---- Pages Functions 本地模拟 ---- */
  if (url.pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const send = (obj, code = 200) => {
      res.statusCode = code;
      res.end(JSON.stringify(obj));
    };
    if (url.pathname === '/api/cart' && req.method === 'GET') {
      let cart = null;
      try {
        const m = (req.headers.cookie || '').match(/(?:^|;\s*)bp_cart=([^;]+)/);
        if (m) cart = JSON.parse(decodeURIComponent(m[1]));
      } catch {}
      const total = cart ? Number(cart.t) || 0 : 0;
      return send({
        order_number: (cart && cart.n) || '',
        currency: (cart && cart.c) || 'ZAR',
        total,
        total_amount: (cart && cart.ta) || 'R' + (total / 100).toFixed(2),
        items: ((cart && cart.i) || []).map((r) => ({ name: r[0], qty: r[1], price: r[2] })),
        locale: 'en',
      });
    }
    if (url.pathname === '/api/product' && req.method === 'GET') {
      const code = url.searchParams.get('code') || '';
      if (!code) return send({ ok: false, error: 'missing_code' }, 400);
      import('../functions/api/_product.js')
        .then((m) => m.fetchProduct(code))
        .then((d) => send(d))
        .catch((e) => send({ ok: false, error: String(e.message || e) }));
      return;
    }
    if (url.pathname === '/api/checkout' && req.method === 'POST') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      return req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch {}
        const n = String(body.order_number || '').trim();
        if (!n) return send({ ok: false, error_code: 'missing_order', message: '订单号缺失，请返回购物车重试' });
        return send({ ok: true, order_number: n });
      });
    }
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error_code: 'method_not_allowed' }));
  }

  let target = resolveTarget(url.pathname);
  applyHeaders(res, url.pathname);
  if (!target || !fs.existsSync(target)) {
    // 与线上 functions/[[path]].js 一致：资源类保持 404，页面类回 SPA 外壳
    const ASSET_EXT = /\.(js|mjs|css|json|map|svg|png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|txt|xml|webmanifest)$/i;
    if (ASSET_EXT.test(url.pathname)) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.end('404 ' + url.pathname);
    }
    target = path.join(ROOT, 'index.html');
  }
  res.setHeader('Content-Type', TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream');
  if (!target.includes('assets')) res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => console.log('preview → http://127.0.0.1:' + PORT));
