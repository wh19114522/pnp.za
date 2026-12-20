/**
 * SPA 兜底：静态资源优先（next()），未命中的“页面类”路径回 index.html（状态 200，URL 不变）。
 * 这样 _redirects 里就不需要 `/*` 重写，避免把 /bp/*、/data/*、/assets/* 也改写成 HTML。
 */
const ASSET_EXT = /\.(js|mjs|css|json|map|svg|png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|txt|xml|webmanifest)$/i;

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  // 先让 Pages 正常处理静态资源 / 已有路由
  let res;
  try {
    res = await next();
  } catch {
    res = new Response('', { status: 404 });
  }
  if (res && res.status !== 404) return res;

  // 资源类请求保持 404，别用 HTML 去糊图片/js
  if (ASSET_EXT.test(url.pathname)) return res;

  // 页面路由兜底：返回构建好的 index.html 外壳（沿用 _headers 里的 CSP 等头）
  try {
    const shellUrl = new URL('/index.html', url);
    const shell = await env.ASSETS.fetch(new Request(shellUrl.toString(), request));
    return new Response(shell.body, {
      status: 200,
      headers: shell.headers,
    });
  } catch {
    return res;
  }
}
