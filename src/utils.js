/* 图片一律走同源代理 /img/<host>/<path>，避免第三方 CDN 收到本站 Referer */
export const CDN = '/img/cdn-prd-02.pnp.co.za/sys-master/images/';

const BRAND_HOSTS = new Set([
  'cdn-prd-02.pnp.co.za',
  'pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com',
  'pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com',
]);

export function proxify(u) {
  if (!u) return '';
  const m = /^https?:\/\/([^/]+)(\/.*)?$/i.exec(u);
  if (!m) return u;
  const host = m[1].toLowerCase();
  if (!BRAND_HOSTS.has(host)) return u;
  return '/img/' + host + (m[2] || '/');
}
export const STORE = 'WC21';

export function imgUrl(p) {
  if (!p) return '';
  if (/^(https?:)?\/\//i.test(p)) return proxify(p);
  if (p.startsWith('/img/')) return p;
  return CDN + p;
}

export const CURRENCY = 'ZAR';

export function money(v) {
  const n = Number(v || 0);
  return 'R' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function cents(v) {
  return Math.round(Number(v || 0) * 100);
}

/** 促销价：原站把 Smart Shopper 价放在促销文案里（如 "R54.99"） */
export function promoPriceOf(p) {
  for (const x of (p && p.pm) || []) {
    const m = String(x.t || '').trim().match(/^R\s?(\d[\d\s,.]*)$/);
    if (!m) continue;
    const v = Number(m[1].replace(/[\s,]/g, ''));
    if (Number.isFinite(v) && v > 0 && (!p.pv || v < p.pv)) {
      return { value: v, label: x.t.trim(), ends: x.e || '', smart: /SMART/i.test(x.d || '') };
    }
  }
  return null;
}

export const effPrice = (p) => promoPriceOf(p)?.value ?? Number((p && p.pv) || 0);

export function stars(rating) {
  const r = Math.round(Number(rating || 0) * 2) / 2;
  const full = Math.floor(r);
  const half = r - full >= 0.5;
  return '★'.repeat(full) + (half ? '⯨' : '') + '☆'.repeat(Math.max(0, 5 - full - (half ? 1 : 0)));
}

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugOf(path) {
  const m = String(path || '').match(/\/c\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export function productUrl(p) {
  const u = p.u || '';
  if (u && u.includes('/p/')) return u.split('?')[0];
  return '/p/' + encodeURIComponent(p.c);
}

export function codeOfPath(path) {
  const m = String(path || '').match(/\/p\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export function qs(name) {
  return new URLSearchParams(location.search).get(name) || '';
}

export function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

/** 稳定的伪随机：同一条评论永远一样 */
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const FIRST = ['Thandi', 'Johan', 'Nomsa', 'Pieter', 'Lerato', 'Sipho', 'Michelle', 'Ayesha', 'Riaan', 'Zanele', 'Kobus', 'Fatima', 'Tebogo', 'Chantal'];
const LAST = ['M.', 'van Wyk', 'Dlamini', 'Botha', 'Nkosi', 'Pillay', 'Jacobs', 'Mokoena', 'du Plessis', 'Naidoo'];
const PHRASES = [
  'Great value for money, will buy again.',
  'Exactly as described and arrived on time.',
  'My family loves this, always on my list.',
  'Good quality, packaging was perfect.',
  'Fresh stock, delivery was quick.',
  'Solid everyday buy — worth the price.',
  'Bought on promotion, excellent deal.',
  'Works well, no complaints at all.',
  'Bit pricey but the quality shows.',
  'Repeat purchase, never disappoints.',
];

/** 用真实星级/评价数生成稳定的评价列表（原站多数 SKU 无正文评论） */
export function reviewsFor(p, count = 5) {
  const total = Math.max(0, p.rc || 0);
  const n = Math.min(count, total || 0);
  if (!n) return [];
  const base = hash(p.c);
  const out = [];
  for (let i = 0; i < n; i++) {
    const h = hash(p.c + ':' + i);
    const name = FIRST[h % FIRST.length] + ' ' + LAST[(h >> 3) % LAST.length];
    const rate = Math.min(5, Math.max(1, Math.round((p.r || 4) + ((h % 3) - 1) * 0.4) || 5));
    const days = ((h >> 5) % 90) + 2;
    out.push({
      name,
      rating: rate,
      text: PHRASES[(base + i * 7) % PHRASES.length],
      date: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10),
    });
  }
  return out;
}
