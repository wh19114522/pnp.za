/**
 * GET /api/product?code=<SKU>
 * 服务端代取原站商品详情（FULL），返回面包屑 / Product Info 字段 / 营养表。
 * 边缘缓存 1 小时；原站异常时 ok:false，前端回落到本地数据。
 */
import { fetchProduct } from './_product.js';

const json = (body, status = 200, cache = 'public, max-age=300, s-maxage=3600') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache },
  });

export async function onRequestGet({ request }) {
  const code = new URL(request.url).searchParams.get('code');
  if (!code) return json({ ok: false, error: 'missing_code' }, 400, 'no-store');
  try {
    return json(await fetchProduct(code));
  } catch (e) {
    return json({ ok: false, error: String(e.message || e) });
  }
}
