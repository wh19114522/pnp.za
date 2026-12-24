#!/usr/bin/env node
/**
 * Media sync: brand CDN -> Cloudflare R2 (bucket za-pop)
 *
 * Key scheme keeps the exact URL structure the site already uses:
 *   <host>/<path>            e.g. cdn-prd-02.pnp.co.za/sys-master/images/h38/..._400Wx400H
 * so the Pages Function /img/<key> can serve straight from R2 with no markup change.
 *
 * Usage:
 *   node scripts/media-sync.mjs manifest          # build .scratch/media-manifest.jsonl from public/data
 *   node scripts/media-sync.mjs run [--limit N]   # download + upload (resumable)
 */
import fs from 'node:fs';
import path from 'node:path';
import { headObject, putObject, listObjects, listAll } from './r2.mjs';

const DATA = 'public/data';
const MANIFEST = '.scratch/media-manifest.jsonl';
const DONE = '.scratch/media-done.jsonl';
const LOG = '.scratch/media-sync.log';

const HOSTS = [
  'cdn-prd-02.pnp.co.za',
  'pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com',
  'pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com',
];
const CDN_HOST = HOSTS[0];

const log = (m) => {
  const line = `[${new Date().toISOString()}] ${m}`;
  console.log(line);
  fs.appendFileSync(LOG, line + '\n');
};

/* ---------- 1. manifest ---------- */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out;
}

function buildManifest() {
  const keys = new Set();
  const abs = /https?:\/\/(cdn-prd-02\.pnp\.co\.za|pnp-hybris-media-prod\.s3\.eu-west-1\.amazonaws\.com|pnp-hybris-media-prod\.s3-eu-west-1\.amazonaws\.com)(\/[^"'\s\\)]+)/g;

  for (const file of walk(DATA)) {
    const raw = fs.readFileSync(file, 'utf8');

    /* absolute URLs (hero.json, content.json, home.json …) */
    for (const m of raw.matchAll(abs)) {
      const key = m[1] + m[2].split('?')[0];
      if (!/\/$/.test(key)) keys.add(key);
    }

    /* relative product image paths: im.t / im.p (and z/g if present) */
    if (raw.includes('"im":')) {
      for (const m of raw.matchAll(/"im":\{([^}]*)\}/g)) {
        const body = m[1];
        for (const f of ['t', 'p', 'z', 'c']) {
          const mm = new RegExp(`"${f}":"([^"]+)"`).exec(body);
          if (!mm) continue;
          const v = mm[1];
          if (/^https?:/.test(v)) continue;
          if (f === 'c' || f === 't') continue; // t/c 未在页面渲染，跳过
          keys.add(CDN_HOST + '/sys-master/images/' + v.replace(/^\/+/, ''));
        }
        for (const mm of body.matchAll(/"g":\[([^\]]*)\]/g)) {
          for (const u of mm[1].matchAll(/"([^"]+)"/g)) {
            const v = u[1];
            if (/^https?:/.test(v)) continue;
            keys.add(CDN_HOST + '/sys-master/images/' + v.replace(/^\/+/, ''));
          }
        }
      }
    }
  }

  const out = fs.createWriteStream(MANIFEST);
  for (const key of keys) out.write(JSON.stringify({ key, url: 'https://' + key }) + '\n');
  out.end();
  console.log(`manifest: ${keys.size} keys -> ${MANIFEST}`);
}

/* ---------- 2. sync ---------- */
const CT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2',
};

function guessType(url, header) {
  if (header && /^(image|video|font)\//.test(header)) return header;
  const ext = (url.split('?')[0].match(/\.([a-z0-9]+)$/i) || [])[1];
  return (ext && CT[ext.toLowerCase()]) || 'application/octet-stream';
}

async function run(limit = 0, check = false) {
  const items = fs.readFileSync(MANIFEST, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

  /* 一次列举桶内已有对象，替代逐个 HEAD（省 1/3 往返） */
  const exists = new Set();
  try {
    for (const k of await listAll('')) exists.add(k);
    log(`bucket already has ${exists.size} objects`);
  } catch (e) {
    log(`list failed (${e.message}), will HEAD each key`);
  }

  const doneLocal = new Set(
    fs.existsSync(DONE) ? fs.readFileSync(DONE, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).key) : []
  );
  let queue = items.filter((i) => !exists.has(i.key) && !doneLocal.has(i.key));
  if (limit) queue = queue.slice(0, limit);

  log(`sync start: total=${items.length} have=${exists.size + doneLocal.size} queue=${queue.length}`);
  const doneFd = fs.openSync(DONE, 'a');

  let ok = 0, skip = 0, fail = 0, bytes = 0;
  const t0 = Date.now();

  const worker = async () => {
    for (;;) {
      const item = queue.shift();
      if (!item) return;
      try {
        if (check) {
          const h = await headObject(item.key);
          if (h.status === 200) {
            skip++;
            fs.writeSync(doneFd, JSON.stringify({ key: item.key, skipped: true }) + '\n');
            continue;
          }
        }
        const res = await fetch(item.url, {
          headers: { Accept: '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; media-sync)' },
        });
        if (!res.ok) throw new Error('GET ' + res.status);
        const buf = Buffer.from(await res.arrayBuffer());
        await putObject(item.key, buf, guessType(item.url, res.headers.get('content-type')), 'public, max-age=31536000, immutable');
        ok++;
        bytes += buf.length;
        fs.writeSync(doneFd, JSON.stringify({ key: item.key, bytes: buf.length }) + '\n');
      } catch (e) {
        fail++;
        fs.appendFileSync(DONE + '.fail', JSON.stringify({ key: item.key, err: String(e.message || e) }) + '\n');
      }
      const n = ok + skip + fail;
      if (n % 200 === 0) {
        const rate = n / ((Date.now() - t0) / 1000);
        log(`progress ${n}/${n + queue.length} ok=${ok} skip=${skip} fail=${fail} ${(bytes / 1048576).toFixed(1)}MB ${rate.toFixed(1)}/s`);
      }
    }
  };

  await Promise.all(Array.from({ length: 24 }, worker));
  log(`sync done: ok=${ok} skip=${skip} fail=${fail} ${(bytes / 1048576).toFixed(1)}MB in ${((Date.now() - t0) / 60000).toFixed(1)}min`);
}

const cmd = process.argv[2] || 'run';
try {
  if (cmd === 'manifest') buildManifest();
  else if (cmd === 'run') {
    const i = process.argv.indexOf('--limit');
    await run(i > -1 ? Number(process.argv[i + 1]) : 0);
  } else if (cmd === 'ls') {
    console.log(JSON.stringify(await listObjects(process.argv[3] || '', Number(process.argv[4] || 10))));
  } else console.log('usage: manifest | run [--limit N] | ls [prefix] [max]');
} catch (e) {
  console.error('ERR', e.message);
  process.exit(1);
}
