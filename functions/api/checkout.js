/**
 * POST /api/checkout — 契约 §6.1
 * 永远 200 + JSON，不 302；单号原样复用；同单号幂等；不接收卡数据。
 */
const seen = new Map(); // 幂等缓存（isolate 级，够用；重启即清）

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestPost({ request }) {
  /* 🟡 SameSite=Lax cookie + Origin 比对即可，不做 CSRF token / nonce */
  const origin = request.headers.get('Origin');
  const self = new URL(request.url).origin;
  if (origin && origin !== self) {
    return json({ ok: false, error_code: 'bad_origin', message: '支付请求被拒绝，请刷新页面重试' });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error_code: 'bad_request', message: '请求格式错误，请重试' });
  }

  const orderNumber = String(body.order_number || '').trim();
  if (!orderNumber) {
    return json({ ok: false, error_code: 'missing_order', message: '订单号缺失，请返回购物车重试' });
  }

  const amount = Number(body.amount || 0);
  if (!Number.isFinite(amount) || amount < 0) {
    return json({ ok: false, error_code: 'bad_amount', message: '订单金额异常，请返回购物车重试' });
  }

  /* 🔴 幂等：同一单号重复 POST 返回同一个 ok */
  if (!seen.has(orderNumber)) {
    seen.set(orderNumber, { ok: true, order_number: orderNumber, created_at: new Date().toISOString() });
    if (seen.size > 5000) seen.delete(seen.keys().next().value);
  }

  /* 🟡 这里就是"落单"的唯一位置；卡数据从不进入这个接口 */
  return json({ ok: true, order_number: orderNumber });
}

export async function onRequest({ request }) {
  if (request.method === 'POST') return onRequestPost({ request });
  return json({ ok: false, error_code: 'method_not_allowed', message: 'Use POST' });
}
