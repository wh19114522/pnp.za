/**
 * GET /api/cart — 契约 §5.2
 * 纯静态站没有服务端购物车：结账页在 head 里把购物车写进 `bp_cart` cookie，
 * 这里读 cookie 还原成与 window.__BP_CART__ 完全同构的 JSON（connector 会在
 * register 前后拉这个接口并覆盖自己的缓存，所以必须返回真实值）。
 */
function readCartCookie(request) {
  const raw = request.headers.get('Cookie') || '';
  const m = raw.match(/(?:^|;\s*)bp_cart=([^;]+)/);
  if (!m) return null;
  try {
    return JSON.parse(decodeURIComponent(m[1]));
  } catch {
    return null;
  }
}

export async function onRequestGet({ request }) {
  const c = readCartCookie(request);
  const total = c && Number(c.t) ? Number(c.t) : 0;
  const fmt = (v) => 'R' + (v / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  return Response.json(
    {
      order_number: (c && c.n) || '',
      currency: (c && c.c) || 'ZAR',
      total,
      total_amount: (c && c.ta) || fmt(total),
      items: ((c && c.i) || []).map((row) => ({ name: row[0], qty: row[1], price: row[2] })),
      locale: 'en',
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        Vary: 'Cookie',
      },
    }
  );
}

export async function onRequest({ request }) {
  if (request.method === 'GET') return onRequestGet({ request });
  return Response.json({ ok: false, error_code: 'method_not_allowed', message: 'Use GET' }, { status: 405 });
}
