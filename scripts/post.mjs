import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'public', 'data');
const P = path.join(DATA, 'p');

const files = (await fs.readdir(P)).filter((f) => f.endsWith('.json'));
const map = {};
const stats = { chunks: 0, records: 0, withImages: 0, promo: 0 };
const related = {};

for (const f of files) {
  const slug = f.replace(/\.json$/, '');
  const list = JSON.parse(await fs.readFile(path.join(P, f), 'utf8'));
  stats.chunks++;
  stats.records += list.length;
  for (const r of list) {
    if (!map[r.c]) map[r.c] = slug;
    if (r.im && (r.im.p || r.im.t)) stats.withImages++;
    if (r.pt === 'PROMOTION' || (r.pm && r.pm.length)) stats.promo++;
  }
}

// 每分类挑 12 个高分商品，供“猜你喜欢”兜底
for (const f of files) {
  const slug = f.replace(/\.json$/, '');
  const list = JSON.parse(await fs.readFile(path.join(P, f), 'utf8'));
  related[slug] = list
    .filter((r) => r.im && r.im.p)
    .sort((a, b) => (b.rc || 0) - (a.rc || 0) || (b.sv || 0) - (a.sv || 0))
    .slice(0, 40)
    .map((r) => r.c);
}

await fs.writeFile(path.join(DATA, 'p-map.json'), JSON.stringify(map));
await fs.writeFile(path.join(DATA, 'related.json'), JSON.stringify(related));
await fs.writeFile(path.join(DATA, 'postmeta.json'), JSON.stringify(stats, null, 1));
console.log('p-map entries:', Object.keys(map).length, stats);
