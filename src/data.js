import { CDN, proxify } from './utils.js';

const cache = new Map();

async function getJSON(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url, { headers: { Accept: 'application/json' } })
    .then((r) => {
      if (!r.ok) throw new Error(url + ' → ' + r.status);
      return r.json();
    })
    .catch((e) => {
      cache.delete(url);
      throw e;
    });
  cache.set(url, p);
  return p;
}

export const getCategories = () => getJSON('/data/categories.json');
export const getHero = () => getJSON('/data/hero.json').catch(() => []);
export async function getHome() {
  const data = await getJSON('/data/home.json');
  if (!data.__h) {
    for (const g of data.carousels || []) for (const p of g.products || []) hydrate(p);
    Object.defineProperty(data, '__h', { value: true, enumerable: false });
  }
  return data;
}
export const getSearchIndex = () => getJSON('/data/search-index.json');
export const getContent = () => getJSON('/data/content.json');
export const getRelated = () => getJSON('/data/related.json');
export const getPMap = () => getJSON('/data/p-map.json');
export const getProductsMeta = () => getJSON('/data/products.json');
export const getBrands = () => getJSON('/data/brands.json');

function hydrate(r) {
  if (r.__h) return r;
  const im = r.im || {};
  const abs = (u) => (u ? (/^https?:/i.test(u) ? proxify(u) : CDN + u) : '');
  r.im = {
    t: abs(im.t),
    p: abs(im.p || im.t),
    c: abs(im.c || im.p),
    z: abs(im.z || im.p),
    g: (im.g || []).map(abs),
  };
  r.__h = true;
  return r;
}

/** 顶层分类 chunk（含该分类下所有商品） */
export async function getChunk(slug) {
  const list = await getJSON('/data/p/' + slug + '.json');
  if (!list.__h) {
    list.forEach(hydrate);
    Object.defineProperty(list, '__h', { value: true, enumerable: false });
  }
  return list;
}

export async function getProduct(code) {
  const map = await getPMap();
  const slug = map[code] || map[decodeURIComponent(code)];
  if (!slug) return null;
  const list = await getChunk(slug);
  const found = list.find((r) => r.c === code || r.c === decodeURIComponent(code));
  if (!found) return null;
  return { product: hydrate(found), slug, chunk: list };
}

/** 分类树工具 */
export function findNode(tops, code) {
  for (const t of tops) {
    if (t.code === code) return { node: t, path: [t], top: t };
    for (const c2 of t.children || []) {
      if (c2.code === code) return { node: c2, path: [t, c2], top: t };
      for (const c3 of c2.children || []) {
        if (c3.code === code) return { node: c3, path: [t, c2, c3], top: t };
      }
    }
  }
  return null;
}

/** 全站搜索：索引懒加载；limit=0 返回全部命中（用于统计总数）；brand 只按品牌过滤 */
export async function searchProducts(q, limit = 60, brand = '', all = false) {
  const idx = await getSearchIndex();
  const needle = String(q || '').trim().toLowerCase();
  const brandWant = String(brand || '').trim().toUpperCase();
  if (!needle && !brandWant && !all) return [];
  const words = needle ? needle.split(/\s+/).filter(Boolean) : [];
  const hits = [];
  for (const row of idx) {
    if (brandWant && String(row[9] || '').toUpperCase() !== brandWant) continue;
    const name = row[1].toLowerCase();
    let score = 0;
    for (const w of words) {
      const at = name.indexOf(w);
      if (at < 0) { score = -1; break; }
      score += 10 - Math.min(9, at / 4);
      if (name.startsWith(w)) score += 6;
    }
    if (score >= 0) hits.push([score, row]);
  }
  hits.sort((a, b) => b[0] - a[0]);
  const rows = (limit > 0 ? hits.slice(0, limit) : hits).map(([, row]) => ({
    c: row[0], n: row[1], slug: row[2],
    pv: row[3] / 100, ov: row[4] / 100, r: row[5], rc: row[6],
    im: { t: CDN + row[7], p: CDN + row[7] },
    pt: row[8] ? 'PROMOTION' : 'SELLING',
    b: row[9] || '',
    mx: row[10] || 0,
  }));  return rows;
}

export function clearCache() {
  cache.clear();
}
