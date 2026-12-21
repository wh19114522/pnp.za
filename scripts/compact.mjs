import fs from 'node:fs/promises';
import path from 'node:path';

const DATA = path.join(process.cwd(), 'public', 'data');
const P = path.join(DATA, 'p');
const CDN = 'https://cdn-prd-02.pnp.co.za/sys-master/images/';

const files = (await fs.readdir(P)).filter((f) => f.endsWith('.json'));
const idx = [];
let bytes = 0;

/* 品牌映射（scripts/crawl-brands.mjs 输出），缺失时品牌字段留空 */
let brandMap = {};
try {
  brandMap = JSON.parse(await fs.readFile(path.join(DATA, 'brands.json'), 'utf8')).map || {};
} catch {}
console.log('brand map entries:', Object.keys(brandMap).length);

for (const f of files) {
  const slug = f.replace(/\.json$/, '');
  const list = JSON.parse(await fs.readFile(path.join(P, f), 'utf8'));
  const out = list.map((r) => {
    if (r.d && r.d.length > 320) r.d = r.d.slice(0, 317).replace(/\s+\S*$/, '') + '…';
    if (r.im) {
      if (r.im.g && r.im.g.length > 3) r.im.g = r.im.g.slice(0, 3);
      for (const k of ['t', 'p', 'c', 'z']) {
        if (r.im[k] && r.im[k].startsWith(CDN)) r.im[k] = r.im[k].slice(CDN.length);
      }
      if (r.im.g) r.im.g = r.im.g.map((u) => (u.startsWith(CDN) ? u.slice(CDN.length) : u));
    }
    if (r.u && r.u.length > 90) r.u = r.u.slice(0, 90);
    r.b = brandMap[r.c] || '';
    idx.push([r.c, r.n, slug, Math.round((r.pv || 0) * 100), Math.round((r.ov || 0) * 100), r.r || 0, r.rc || 0, (r.im && (r.im.t || r.im.p)) || '', r.pt === 'PROMOTION' ? 1 : 0, r.b, r.mx || 0]);
    return r;
  });
  const s = JSON.stringify(out);
  bytes += s.length;
  await fs.writeFile(path.join(P, f), s);
}

const si = JSON.stringify(idx);
await fs.writeFile(path.join(DATA, 'search-index.json'), si);

// 首页也需要把图片改成相对路径
const homeRaw = JSON.parse(await fs.readFile(path.join(DATA, 'home.json'), 'utf8'));
for (const g of homeRaw.carousels || []) {
  for (const p of g.products || []) {
    if (p.im) {
      for (const k of ['t', 'p', 'c', 'z']) if (p.im[k] && p.im[k].startsWith(CDN)) p.im[k] = p.im[k].slice(CDN.length);
      if (p.im.g) p.im.g = p.im.g.map((u) => (u.startsWith(CDN) ? u.slice(CDN.length) : u)).slice(0, 3);
    }
    if (p.d && p.d.length > 260) p.d = p.d.slice(0, 257) + '…';
  }
}
await fs.writeFile(path.join(DATA, 'home.json'), JSON.stringify(homeRaw));

console.log('chunks bytes:', bytes, 'search-index bytes:', si.length, 'entries:', idx.length);
