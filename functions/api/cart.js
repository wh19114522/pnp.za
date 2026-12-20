/**
 * GET /api/cart — 契约 §5.2
 * 与 window.__BP_CART__ 完全同构。纯静态站点没有服务端购物车，
 * 这里返回骨架值（connector 只在读不到全局变量时才回落到此接口）。
 */
export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const n = url.searchParams.get('order_number') || '';
  const total = Number(url.searchParams.get('total') || 0) || 0;
  const fmt = (c) => 'R' + (c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  return Response.json(
    {
      order_number: n,
      currency: 'ZAR',
      total,
      total_amount: fmt(total),
      items: [],
      locale: 'en',
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': url.origin,
      },
    }
  );
}

export async function onRequest({ request }) {
  if (request.method === 'GET') return onRequestGet({ request });
  return Response.json({ ok: false, error_code: 'method_not_allowed', message: 'Use GET' }, { status: 405 });
}
