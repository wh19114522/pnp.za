/**
 * 404 体检：静态资源 + 路由 + 数据引用一致性 + CDN 图片抽样
 * 用法: node scripts/check404.mjs [base]   （默认本地 127.0.0.1:4173，也可指向 Cloudflare 域名）
 */
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

const problems = [];
const notes = [];
const ok = [];

async function head(url, method = 'GET') {
  try {
    const r = await fetch(url, { method, redirect: 'manual', headers: { 'User-Agent': UA } });
    return { status: r.status, type: r.headers.get('content-type') || '', location: r.headers.get('location') || '' };
  } catch (e) {
    return { status: 0, type: '', error: String(e.message || e) };
  }
}

async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (r.status !== 200) throw new Error(url + ' → ' + r.status);
  return r.json();
}

async function pool(items, fn, conc = 10) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(conc, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    })
  );
}

/* ---------- 1. 数据文件 ---------- */
const DATA = ['categories.json', 'products.json', 'home.json', 'search-index.json', 'p-map.json', 'related.json', 'content.json', 'meta.json', 'postmeta.json'];
const cats = await json(BASE + '/data/categories.json');
const productsMeta = await json(BASE + '/data/products.json');
const home = await json(BASE + '/data/home.json');
const pMap = await json(BASE + '/data/p-map.json');
const related = await json(BASE + '/data/related.json');
const content = await json(BASE + '/data/content.json');
const searchIndex = await json(BASE + '/data/search-index.json');

for (const f of DATA) {
  const r = await head(BASE + '/data/' + f);
  r.status === 200 ? ok.push('/data/' + f) : problems.push({ url: '/data/' + f, status: r.status, where: '数据文件' });
}

/* ---------- 2. 分类 chunk ---------- */
for (const [slug, meta] of Object.entries(productsMeta.chunks || {})) {
  const r = await head(BASE + '/data/p/' + slug + '.json');
  r.status === 200 ? ok.push('/data/p/' + slug + '.json') : problems.push({ url: '/data/p/' + slug + '.json', status: r.status, where: '分类 chunk (' + meta.name + ')' });
}

/* ---------- 3. 分类路由 + 分类树完整性 ---------- */
const allCats = [];
for (const t of cats.tops) {
  allCats.push(t);
  for (const c2 of t.children || []) {
    allCats.push(c2);
    for (const c3 of c2.children || []) allCats.push(c3);
  }
}
for (const c of allCats) {
  if (!productsMeta.chunks[c.code]) {
    notes.push({ url: '/c/' + c.code, note: '分类存在但无独立 chunk（会落到父级 chunk 过滤）' });
  }
}
const routePaths = [
  '/', '/cart', '/login', '/account', '/search?q=milk', '/online-specials',
  '/checkout', '/checkout/', '/order/ORD-TEST-1', '/c/pnpbase',
  '/c/' + allCats[0].code,
];
for (const p of routePaths) {
  const r = await head(BASE + p);
  r.status === 200 ? ok.push(p) : problems.push({ url: p, status: r.status, where: '路由', location: r.location });
}

/* ---------- 4. 条款页：代码里的 /terms/xxx 都要在 content.json 里 ---------- */
const termsInContent = new Set(content.map((c) => c.code));
/* 本站自有的政策页（src/policies.js）也算有效条款路由 */
if (fs.existsSync('src/policies.js')) {
  const t = fs.readFileSync('src/policies.js', 'utf8');
  for (const m of t.matchAll(/code:\s*'([a-z0-9-]+)'/g)) termsInContent.add(m[1]);
}
for (const code of termsInContent) {
  const url = '/terms/' + code;
  const r = await head(BASE + url);
  r.status === 200 ? ok.push(url) : problems.push({ url, status: r.status, where: '条款页' });
}
const srcFiles = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', 'dist', '.git', '.scratch'].includes(e.name)) continue;
      walk(p);
    } else if (/\.(html|js)$/.test(e.name)) srcFiles.push(p);
  }
}
walk(process.cwd());
const termsLinks = new Set();
for (const f of srcFiles) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/["'`(]\/terms\/([a-z0-9-]+)/gi)) termsLinks.add(m[1]);
}
for (const code of termsLinks) {
  const url = '/terms/' + code;
  const r = await head(BASE + url);
  if (r.status !== 200) problems.push({ url, status: r.status, where: '条款页' });
  else if (!termsInContent.has(code)) problems.push({ url, status: 'soft-404', where: '条款页（content.json 无此 code）' });
  else ok.push(url);
}

/* ---------- 5. 商品：p-map 覆盖率（决定 /p/<code> 是否 soft 404） ---------- */
const homeCodes = home.carousels.flatMap((g) => g.products.map((p) => p.c));
const relatedCodes = Object.values(related).flat();
const idxCodes = searchIndex.map((r) => r[0]);
const missHome = [...new Set(homeCodes)].filter((c) => !pMap[c]);
const missRelated = [...new Set(relatedCodes)].filter((c) => !pMap[c]);
const missIdx = idxCodes.filter((c) => !pMap[c]);
if (missHome.length) problems.push({ url: 'home.json → p-map', status: 'soft-404×' + missHome.length, where: '首页轮播商品不在 p-map：' + missHome.slice(0, 5).join(',') });
if (missRelated.length) problems.push({ url: 'related.json → p-map', status: 'soft-404×' + missRelated.length, where: 'related 商品不在 p-map：' + missRelated.slice(0, 5).join(',') });
if (missIdx.length) problems.push({ url: 'search-index → p-map', status: 'soft-404×' + missIdx.length, where: '搜索索引条目不在 p-map：' + missIdx.slice(0, 5).join(',') });
if (!missHome.length && !missRelated.length && !missIdx.length) ok.push('p-map 覆盖 home/related/search-index 全部商品');

/* ---------- 6. 商品图片抽样（CDN，HEAD 校验真实可访问） ---------- */
const CDN = 'https://cdn-prd-02.pnp.co.za/sys-master/images/';
const imgTargets = [];
if (fs.existsSync('public/data/p')) {
  const files = fs.readdirSync('public/data/p').filter((f) => f.endsWith('.json'));
  for (const f of files) {
    const list = JSON.parse(fs.readFileSync(path.join('public/data/p', f), 'utf8'));
    for (const r of list) {
      if (!r.im || !(r.im.p || r.im.t)) {
        problems.push({ url: 'product:' + r.c, status: 'no-image', where: '商品无主图（' + f + '）' });
        continue;
      }
      const u = r.im.p || r.im.t;
      imgTargets.push({ code: r.c, url: /^https?:/i.test(u) ? u : CDN + u });
    }
  }
}
const imgSample = [];
const step = Math.max(1, Math.floor(imgTargets.length / 260));
for (let i = 0; i < imgTargets.length; i += step) imgSample.push(imgTargets[i]);
let imgDead = 0;
await pool(imgSample, async (t) => {
  const r = await head(t.url, 'GET');
  if (r.status !== 200) {
    imgDead++;
    problems.push({ url: t.url, status: r.status, where: '商品主图 404（' + t.code + '）' });
  }
}, 16);
notes.push({ url: 'CDN 主图抽样', note: imgSample.length + ' 张，失败 ' + imgDead });

/* ---------- 6b. 条款页图片 ---------- */
const termsImgs = new Set();
for (const c of content) for (const m of String(c.html || '').matchAll(/src="(https?:\/\/[^"]+)"/g)) termsImgs.add(m[1]);
await pool([...termsImgs], async (u) => {
  const r = await head(u, 'GET');
  if (r.status !== 200) problems.push({ url: u, status: r.status, where: '条款页图片' });
}, 10);
notes.push({ url: '条款页图片', note: [...termsImgs].length + ' 张' });

/* ---------- 7. 关键静态资源 ---------- */
const staticPaths = [];
if (fs.existsSync('dist')) {
  const walkDist = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walkDist(p);
      else {
        const rel = '/' + path.relative('dist', p).split(path.sep).join('/');
        if (!/\.(html)$/.test(rel) && !rel.startsWith('/data/')) staticPaths.push(rel);
      }
    }
  };
  walkDist('dist');
}
await pool(staticPaths, async (p) => {
  const r = await head(BASE + p, 'GET');
  if (r.status !== 200) problems.push({ url: p, status: r.status, where: '静态资源' });
}, 14);

/* ---------- 8. HTML 里引用的本地资源（只看构建产物，源码里的 /src/* 不算） ---------- */
const htmlRefs = new Set();
for (const f of ['dist/index.html', 'dist/checkout.html', 'dist/order.html']) {
  if (!fs.existsSync(f)) continue;
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/(?:src|href)="(\/[^"]+)"/g)) htmlRefs.add(m[1]);
}
await pool([...htmlRefs], async (p) => {
  const r = await head(BASE + p);
  if (r.status !== 200) problems.push({ url: p, status: r.status, where: 'HTML 引用' });
  else ok.push(p);
}, 14);

/* ---------- 输出 ---------- */
console.log('BASE =', BASE);
console.log('检查通过条目:', ok.length);
console.log('提示:', notes.length);
for (const n of notes.slice(0, 6)) console.log('  ·', n.url, '—', n.note);
console.log('问题:', problems.length);
for (const p of problems) console.log('  ✗', p.status, p.url, '—', p.where, p.location ? '(→ ' + p.location + ')' : '');
process.exit(problems.length ? 1 : 0);
