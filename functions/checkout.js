/**
 * /checkout —— 必须 200 且不带 Location（契约 §2 / §9-1）。
 * Pages 对目录索引默认把 /checkout 308 到 /checkout/，这里直接返回该目录的 index.html，
 * 保住 URL 与状态码，同时沿用资源层的 _headers（CSP 等）。
 */
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const load = async (target) => env.ASSETS.fetch(new Request(target.toString(), request));

  let res = await load(new URL('/checkout/', url));
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('Location');
    if (loc) res = await load(new URL(loc, url));
  }
  if (res.status !== 200) return res;

  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  const body = request.method === 'HEAD' ? null : res.body;
  return new Response(body, { status: 200, headers });
}
