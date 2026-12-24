/**
 * GET /img/<host>/<path...>
 * 同源图片代理：浏览器只请求本站，第三方 CDN 不再收到访客的 Referer / Origin / 站点域名。
 * 白名单只放行原站图片所需的三台主机；边缘缓存 7 天，回源 1 天。
 */
const ALLOW = new Map([
  ['cdn-prd-02.pnp.co.za', 'https://cdn-prd-02.pnp.co.za/'],
  ['pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com', 'https://pnp-hybris-media-prod.s3.eu-west-1.amazonaws.com/'],
  ['pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com', 'https://pnp-hybris-media-prod.s3-eu-west-1.amazonaws.com/'],
]);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

export async function onRequest(context) {
  const { request, params, waitUntil, env } = context;
  const url = new URL(request.url);

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const seg = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const host = String(seg[0] || '').toLowerCase();
  const rest = seg.slice(1).join('/');
  const base = ALLOW.get(host);
  if (!base || !rest) return new Response('Not Found', { status: 404 });

  const key = host + '/' + rest;

  /* ① R2 优先：bucket 绑定 MEDIA（Settings → Functions → R2 bindings），零上游请求 */
  if (env && env.MEDIA) {
    try {
      const obj = await env.MEDIA.get(key);
      if (obj) {
        return new Response(request.method === 'HEAD' ? null : obj.body, {
          status: 200,
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Media-Source': 'r2',
          },
        });
      }
    } catch {}
  }

  const target = base + rest + (url.search || '');
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(url.toString(), { method: 'GET' });

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  let upstream;
  try {
    upstream = await fetch(target, {
      headers: { Accept: 'image/*,*/*;q=0.8', 'User-Agent': UA },
      cf: { cacheEverything: true, cacheTtl: 86400 },
    });
  } catch {
    return new Response('Bad Gateway', { status: 502 });
  }
  if (!upstream.ok) return new Response('Upstream ' + upstream.status, { status: upstream.status });

  const buf = upstream.body ? await upstream.arrayBuffer() : null;

  /* ② 写穿：首次请求顺手存进 R2，后续就走 ①，逐步清空上游依赖 */
  if (buf && env && env.MEDIA) {
    const put = env.MEDIA.put(key, buf, {
      httpMetadata: {
        contentType: upstream.headers.get('Content-Type') || 'application/octet-stream',
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    if (waitUntil) waitUntil(put.catch(() => {}));
  }

  const res = new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') || 'application/octet-stream',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
      'X-Media-Source': 'upstream',
    },
  });

  if (cache && waitUntil) waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
