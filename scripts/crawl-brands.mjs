/**
 * 品牌映射采集：code → brand
 * 1) 每个顶层分类取 Brand facet（品牌 + 数量）
 * 2) 每个 (分类, 品牌) 用 `:relevance:allCategories:<cat>:brand:<NAME>` 拉商品码
 * 输出 public/data/brands.json = { generatedAt, brands:[{name,count}], map:{code:brand} }
 * 支持断点续跑：已采集的 (分类|品牌) 记在 .scratch/brand-progress.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'public', 'data');
const PROGRESS = path.join(ROOT, '.scratch', 'brand-progress.json');
const BASE = 'https://www.pnp.co.za/pnphybris/v2/pnp-spa';
const QS = 'storeCode=WC21&lang=en&curr=ZAR';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let reqs = 0;

async function req(url, opts = {}, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      reqs++;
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
        console.error('REQ FAIL', url.slice(0, 120), e.message);
        return null;
      }
      await sleep(500 * (i + 1));
    }
  }
  return null;
}

async function pool(items, fn, conc = 6) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(conc, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx], idx);
      }
    })
  );
}

async function search(query, pageSize, currentPage, fields) {
  const url =
    `${BASE}/products/search?fields=${encodeURIComponent(fields)}&${QS}` +
    `&query=${encodeURIComponent(query)}&pageSize=${pageSize}&currentPage=${currentPage}`;
  return req(url, { method: 'POST', body: '{}' });
}

const cats = JSON.parse(await fs.readFile(path.join(OUT, 'categories.json'), 'utf8'));
const tops = cats.tops || [];

/* ---- 1. 每个顶层分类的品牌 facet ---- */
const brandCount = new Map();
const pairs = [];
console.log('[brands] facets for', tops.length, 'top categories…');
await pool(
  tops,
  async (t) => {
    const j = await search(
      `:relevance:allCategories:${t.code}`,
      1,
      0,
      'facets(DEFAULT),pagination(DEFAULT)'
    );
    const f = ((j && j.facets) || []).find((x) => x.name === 'Brand');
    const vals = (f && f.values) || [];
    for (const v of vals) {
      if (!v.name) continue;
      brandCount.set(v.name, (brandCount.get(v.name) || 0) + v.count);
      pairs.push({ cat: t.code, brand: v.name, count: v.count });
    }
    console.log(`  ${t.name}: ${vals.length} brands`);
  },
  4
);
console.log('[brands] pairs:', pairs.length, 'unique brands:', brandCount.size);

/* ---- 2. 每个 (分类, 品牌) 拉 code ---- */
let progress = { done: {}, map: {} };
try {
  progress = JSON.parse(await fs.readFile(PROGRESS, 'utf8'));
} catch {}
const done = new Set(Object.keys(progress.done || {}));
const map = progress.map || {};
console.log('[brands] already done:', done.size);

const todo = pairs.filter((p) => !done.has(p.cat + '|' + p.brand));
console.log('[brands] to crawl:', todo.length);

let finished = 0;
await pool(
  todo,
  async (p) => {
    const fields = 'products(code),pagination(DEFAULT)';
    const query = `:relevance:allCategories:${p.cat}:brand:${p.brand}`;
    let page = 0;
    let pages = 1;
    do {
      const j = await search(query, 100, page, fields);
      const list = (j && j.products) || [];
      for (const prod of list) if (prod.code && !map[prod.code]) map[prod.code] = p.brand;
      const pg = j && j.pagination;
      pages = pg ? Math.min(pg.totalPages || 1, 60) : 1;
      page++;
    } while (page < pages);
    done.add(p.cat + '|' + p.brand);
    progress.done[p.cat + '|' + p.brand] = 1;
    progress.map = map;
    finished++;
    if (finished % 60 === 0) {
      await fs.mkdir(path.dirname(PROGRESS), { recursive: true });
      await fs.writeFile(PROGRESS, JSON.stringify(progress));
      console.log(`  ${finished}/${todo.length} pairs, brands mapped: ${Object.keys(map).length}, reqs: ${reqs}`);
    }
  },
  6
);

const brands = [...brandCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
await fs.writeFile(
  path.join(OUT, 'brands.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), brands, map })
);
console.log('[brands] DONE. products mapped:', Object.keys(map).length, 'brands:', brands.length, 'reqs:', reqs);
