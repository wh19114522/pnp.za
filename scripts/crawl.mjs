/**
 * PnP 全量目录采集器（本地 Node，无依赖）
 * 输出: public/data/{categories.json, p/*.json, home.json, search-index.json, content/*.json}
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const OUT = path.join(ROOT, 'public', 'data');
const BASE = 'https://www.pnp.co.za/pnphybris/v2/pnp-spa';
const STORE = 'WC21';
const QS = `storeCode=${STORE}&lang=en&curr=ZAR`;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let reqCount = 0;

async function req(url, opts = {}, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      reqCount++;
      const r = await fetch(url, {
        ...opts,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': UA,
          'Accept-Language': 'en-ZA,en;q=0.9',
          ...(opts.headers || {}),
        },
      });
      if (r.status === 200) return await r.json();
      if (r.status >= 500) throw new Error('http ' + r.status);
      return null;
    } catch (e) {
      if (i === tries - 1) {
        console.error('REQ FAIL', url.slice(0, 140), e.message);
        return null;
      }
      await sleep(600 * (i + 1));
    }
  }
  return null;
}

async function pool(items, worker, conc = 5) {
  const out = new Array(items.length);
  let idx = 0;
  await Promise.all(
    Array.from({ length: Math.min(conc, items.length) }, async () => {
      while (idx < items.length) {
        const i = idx++;
        out[i] = await worker(items[i], i);
      }
    })
  );
  return out;
}

const writeJson = async (file, data) => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
};

/* ---------------- 1. 分类树 ---------------- */
const FACET_FIELDS = 'facets(DEFAULT),pagination(DEFAULT)';

async function childCategories(query) {
  const url =
    `${BASE}/products/search?fields=${encodeURIComponent(FACET_FIELDS)}&${QS}` +
    `&pageSize=1&query=${encodeURIComponent(query)}`;
  const j = await req(url, { method: 'POST', body: '{}' });
  const facet = (j && j.facets ? j.facets : []).find((f) => f.name === 'category');
  const vals = (facet && facet.values) || [];
  return {
    total: (j && j.pagination && j.pagination.totalResults) || 0,
    children: vals
      .map((v) => {
        const code = String((v.query && v.query.query && v.query.query.value) || '').split(':').pop();
        return { code, name: v.name, count: v.count };
      })
      .filter((c) => c.code && c.code !== query.split(':').pop()),
  };
}

async function buildTree() {
  const root = await childCategories('');
  console.log('[tree] top categories:', root.children.length, 'root total:', root.total);
  const tops = [];
  let processed = 0;

  await pool(root.children, async (top) => {
    const topNode = { ...top, children: [] };
    const lvl2 = await childCategories(`:relevance:allCategories:${top.code}`);
    processed++;
    process.stdout.write(`\r[tree] level2 ${processed}/${root.children.length}`);
    topNode.children = await pool(
      lvl2.children,
      async (c2) => {
        const node2 = { ...c2, children: [] };
        if (c2.count < 12) return node2;
        const lvl3 = await childCategories(`:relevance:allCategories:${c2.code}`);
        node2.children = lvl3.children
          .filter((c3) => c3.count > 0 && c3.count < c2.count)
          .map((c3) => ({ ...c3, children: [] }));
        return node2;
      },
      4
    );
    tops.push(topNode);
  }, 4);

  console.log('\n[tree] done. nodes:', 1 + tops.length + tops.reduce((a, t) => a + t.children.length, 0));
  // 保持与首页一致的排序（按 count 降序）
  tops.sort((a, b) => b.count - a.count);
  return { generatedAt: new Date().toISOString(), tops };
}

/* ---------------- 2. 商品 ---------------- */
const PROD_FIELDS = [
  'products(code,name,summary,price(FULL),images(DEFAULT),stock(FULL),potentialPromotions(FULL)',
  'averageRating,numberOfReviews,categoryNames,url,productDisplayBadges(DEFAULT)',
  'maxOrderQuantity,allowedQuantities(DEFAULT),defaultUnitOfMeasure,averageWeight,available,url)',
  'pagination(DEFAULT)',
].join(',');

const pickImg = (images) => {
  const prim = (images || []).filter((i) => i.imageType === 'PRIMARY');
  if (!prim.length) return null;
  const byFmt = (f) => (prim.find((i) => i.format === f) || {}).url || '';
  const gallery = (images || []).filter((i) => i.imageType === 'GALLERY').map((i) => i.url);
  return {
    t: byFmt('thumbnail'),
    p: byFmt('product'),
    c: byFmt('carousel'),
    z: byFmt('zoom'),
    g: gallery,
  };
};

const toRecord = (p) => {
  const price = p.price || {};
  const stock = p.stock || {};
  return {
    c: p.code,
    n: p.name,
    u: p.url || '',
    d: (p.summary || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 700),
    pv: price.value,
    ov: price.oldPrice || 0,
    pf: price.formattedValue || '',
    of: price.oldPriceFormattedValue || '',
    sv: price.savings || 0,
    pt: price.priceDisplayType || 'SELLING',
    im: pickImg(p.images),
    sl: stock.stockLevel != null ? stock.stockLevel : -1,
    ss: stock.stockLevelStatus || '',
    pm: (p.potentialPromotions || [])
      .filter((x) => x.promotionTextMessage || x.promotionDisplayType)
      .map((x) => ({
        t: (x.promotionTextMessage || x.promotionDisplayType || '').trim(),
        d: x.promotionDisplayType || '',
        e: (x.endDate || '').slice(0, 10),
      }))
      .slice(0, 3),
    bg: (p.productDisplayBadges || []).map((b) => b.code || b.name).filter(Boolean).slice(0, 3),
    r: p.averageRating || 0,
    rc: p.numberOfReviews || 0,
    cn: p.categoryNames || [],
    mx: p.maxOrderQuantity || 0,
    un: p.defaultUnitOfMeasure || '',
    wt: p.averageWeight || 0,
    av: p.available !== false,
  };
};

async function fetchCategoryProducts(code, total, label) {
  const size = 100;
  const pages = Math.min(Math.ceil(total / size) + 1, 100);
  const records = [];
  const pageIdx = Array.from({ length: pages }, (_, i) => i);
  await pool(
    pageIdx,
    async (pg) => {
      const url =
        `${BASE}/products/search?fields=${encodeURIComponent(PROD_FIELDS)}&${QS}` +
        `&query=${encodeURIComponent(':relevance:allCategories:' + code)}&pageSize=${size}&currentPage=${pg}`;
      const j = await req(url, { method: 'POST', body: '{}' });
      const list = (j && j.products) || [];
      for (const p of list) records.push(toRecord(p));
      if (!list.length) return;
    },
    4
  );
  console.log(`  [products] ${label}: ${records.length}/${total}`);
  return records;
}

async function buildProducts(tops) {
  const dir = path.join(OUT, 'p');
  await fs.mkdir(dir, { recursive: true });
  const index = {};
  const searchEntries = [];
  const seen = new Set();

  for (const top of tops) {
    const slug = top.code;
    const records = await fetchCategoryProducts(top.code, top.count, top.name);
    const map = new Map();
    for (const r of records) if (!map.has(r.c)) map.set(r.c, r);
    const list = [...map.values()].sort((a, b) => (b.rc || 0) - (a.rc || 0));
    await writeJson(path.join(dir, slug + '.json'), list);
    index[slug] = { name: top.name, count: list.length, file: 'data/p/' + slug + '.json' };
    for (const r of list) {
      if (seen.has(r.c)) continue;
      seen.add(r.c);
      searchEntries.push([r.c, r.n, slug, r.pv, r.ov, r.r, r.rc, (r.im && (r.im.t || r.im.p)) || '', r.pt === 'PROMOTION' ? 1 : 0]);
    }
  }
  console.log('[products] unique SKUs:', seen.size);
  return { index, searchEntries };
}

/* ---------------- 3. 首页轮播 ---------------- */
const HOME_COMPONENTS = [
  'comp_0000JJ6T', 'comp_0000NXW7', 'comp_0000NJ8W', 'comp_0000NXW8', 'comp_0000MOE7',
  'comp_0000NJ8V', 'comp_0000JJ6R', 'comp_0000NXY2', 'comp_0000JJ6V', 'comp_0000NWD8',
  'comp_0000NXW0', 'comp_0000N8G5', 'comp_0000NWD6', 'comp_0000NWDB', 'comp_0000NXW3',
  'comp_0000ARGJ', 'comp_0000NJ8S', 'comp_0000JJ6P',
];

async function buildHome() {
  const metaUrl =
    `${BASE}/cms/components?fields=DEFAULT&baseStore=${STORE}&currentPage=0&pageSize=40` +
    `&componentIds=${encodeURIComponent(HOME_COMPONENTS.join(','))}&pageID=homepage&lang=en&curr=ZAR`;
  const meta = await req(metaUrl, { method: 'GET' });
  const metas = new Map();
  for (const c of (meta && meta.component) || []) metas.set(c.uid, c);

  const carouselFields =
    'componentId,products(code,name,summary,price(FULL),images(DEFAULT),stock(FULL),potentialPromotions(FULL),averageRating,numberOfReviews,maxOrderQuantity,defaultUnitOfMeasure),resultId,seedItemIds';

  const groups = await pool(
    HOME_COMPONENTS,
    async (id) => {
      const url =
        `${BASE}/carousel/anonymous?pageId=homepage&componentId=${id}&storeCode=${STORE}` +
        `&productCode=&cartId=&fields=${encodeURIComponent(carouselFields)}&lang=en&curr=ZAR`;
      const j = await req(url, { method: 'GET' });
      const prods = ((j && j.products) || []).map(toRecord);
      if (!prods.length) return null;
      const m = metas.get(id) || {};
      return {
        id,
        title: m.title || m.name || 'Featured',
        linkName: m.linkName || 'Shop now',
        linkUrl: m.linkUrl || '',
        layout: m.layout || '',
        products: prods,
      };
    },
    4
  );

  const list = groups.filter(Boolean);
  console.log('[home] carousels:', list.length, 'items:', list.reduce((a, g) => a + g.products.length, 0));
  return list;
}

/* ---------------- 3.5 首页大 banner 轮播（原站真实图片） ---------------- */
const HERO_BANNERS = [
  'comp_0000O075', 'item_0000JKH4', 'item_0000JKH5', 'item_0000JKH6',
  'item_0000JB87', 'item_0000JBZU', 'item_0000IO2N', 'item_0000IO32',
  'item_0000IO34', 'item_0000IO36', 'item_0000JKH7', 'item_0000JKHD', 'item_0000JKHF',
];

async function buildHero() {
  const url =
    `${BASE}/cms/components?fields=DEFAULT&baseStore=${STORE}&currentPage=0&pageSize=40` +
    `&componentIds=${encodeURIComponent(HERO_BANNERS.join(','))}&pageID=homepage&lang=en&curr=ZAR`;
  const j = await req(url, { method: 'GET' });
  const slides = [];
  for (const c of (j && j.component) || []) {
    const raw = JSON.stringify(c);
    const imgs = [...new Set([...raw.matchAll(/https?:\/\/[^"\\ ]+?\.(?:png|jpe?g|webp)/gi)].map((m) => m[0]))];
    if (!imgs.length) continue;
    const desktop = imgs.find((u) => /desktop|web/i.test(u)) || imgs[0];
    const mobile = imgs.find((u) => /mobi/i.test(u)) || imgs.find((u) => u !== desktop) || desktop;
    const link = (raw.match(/"urlLink"\s*:\s*"([^"]*)"/) || [])[1] || '';
    slides.push({ d: desktop, m: mobile, link: link.replace(/\\u0026/g, '&'), alt: c.name || '' });
  }
  console.log('[hero] slides:', slides.length);
  return slides;
}

/* ---------------- 4. 条款/内容页 ---------------- */
const CONTENT_PAGES = [
  ['ols-tncs', 'Terms and Conditions'],
  ['general-t&cs', 'General Terms and Conditions'],
  ['smart-shopper-t&cs', 'Smart Shopper Terms and Conditions'],
  ['pnp-asap-terms-and-conditions', 'asap! Terms and Conditions'],
  ['pnp-mobile-application-terms-and-conditions', 'Mobile Application Terms and Conditions'],
  ['money/terms-and-conditions', 'Money Terms and Conditions'],
  ['privacy-portal/privacy-statement', 'Privacy Statement'],
  ['privacy-portal/cookies-policy', 'Cookies Policy'],
  ['privacy-portal/paia-manual', 'PAIA Manual'],
  ['privacy-portal/scams', 'Scams'],
  ['privacy-portal/in-store-cctv-policy', 'In-store CCTV Policy'],
  ['privacy-portal/pnp-mobile-app-policy', 'Mobile App Privacy Policy'],
  ['privacy-portal/pick-n-pay-asap-policy', 'Pick n Pay asap! Policy'],
  ['returns-policy', 'Refunds and Returns'],
  ['cpa', 'Consumer Protection Act'],
  ['faqs', 'FAQs'],
];

export const slugify = (code) => String(code).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function extractHtml(node, acc = []) {
  if (!node) return acc;
  if (typeof node === 'string') {
    if (/<(p|h[1-6]|ul|ol|table|div|br)\b/i.test(node) && node.length > 30) acc.push(node);
    return acc;
  }
  if (Array.isArray(node)) {
    for (const n of node) extractHtml(n, acc);
    return acc;
  }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (['uuid', 'uid', 'modifiedtime', 'typeCode', 'container'].includes(k)) continue;
      extractHtml(v, acc);
    }
  }
  return acc;
}

async function buildContent(prev = []) {
  const out = [...prev];
  for (const [code, title] of CONTENT_PAGES) {
    const url = `${BASE}/cms/pages?pageType=ContentPage&code=${encodeURIComponent(code)}&baseStore=${STORE}&lang=en&curr=ZAR`;
    const j = await req(url, { method: 'GET' });
    if (!j) {
      console.log('[content] miss', code);
      continue;
    }
    const chunks = extractHtml(j).filter((h, i, arr) => arr.indexOf(h) === i);
    const html = chunks.join('\n');
    const key = String(code).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const item = { code: key, title: j.title || title, html };
    const at = out.findIndex((x) => x.code === key);
    if (at >= 0) out[at] = item;
    else out.push(item);
    console.log('[content]', code, '→', key, 'html chars:', html.length);
  }
  return out;
}

/* ---------------- main ---------------- */
const t0 = Date.now();
await fs.mkdir(OUT, { recursive: true });

/* 只刷新首页 banner：HERO_ONLY=1 node scripts/crawl.mjs */
if (process.env.HERO_ONLY) {
  const hero = await buildHero();
  await writeJson(path.join(OUT, 'hero.json'), hero);
  console.log('hero-only done, slides:', hero.length);
  process.exit(0);
}

/* 只刷新条款正文：CONTENT_ONLY=1 node scripts/crawl.mjs */
if (process.env.CONTENT_ONLY) {
  let prev = [];
  try {
    prev = JSON.parse(await fs.readFile(path.join(OUT, 'content.json'), 'utf8'));
  } catch {}
  const merged = await buildContent(prev);
  await writeJson(path.join(OUT, 'content.json'), merged);
  console.log('content-only done, pages:', merged.length);
  process.exit(0);
}

const tree = await buildTree();
await writeJson(path.join(OUT, 'categories.json'), tree);

const { index, searchEntries } = await buildProducts(tree.tops);
await writeJson(path.join(OUT, 'products.json'), { generatedAt: tree.generatedAt, chunks: index });
await writeJson(path.join(OUT, 'search-index.json'), searchEntries);

const home = await buildHome();
await writeJson(path.join(OUT, 'home.json'), { generatedAt: tree.generatedAt, carousels: home });

const heroSlides = await buildHero();
await writeJson(path.join(OUT, 'hero.json'), heroSlides);

const content = await buildContent();
await writeJson(path.join(OUT, 'content.json'), content);

await writeJson(path.join(OUT, 'meta.json'), {
  generatedAt: new Date().toISOString(),
  skus: searchEntries.length,
  tops: tree.tops.length,
  requests: reqCount,
  seconds: Math.round((Date.now() - t0) / 1000),
});
console.log(`\nDONE in ${Math.round((Date.now() - t0) / 1000)}s, requests=${reqCount}, skus=${searchEntries.length}`);
