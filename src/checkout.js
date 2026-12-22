import { cart } from './cart.js';
import { track } from './fb.js';
import { saveOrder } from './auth.js';
import { proxify } from './utils.js';

const CART_KEY = 'pnp.order.number';
const DELIVERY_LABEL = {
  standard: 'Free delivery (next day) — R0.00',
  sameday: 'Free same-day delivery — R0.00',
  collect: 'Free Click & Collect (2 hours) — R0.00',
};

/* ---------- 单号：全站唯一，提交时复用，不换号 ---------- */
function ensureOrderNumber() {
  let num = sessionStorage.getItem(CART_KEY);
  if (!num) {
    const d = new Date();
    const stamp =
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0');
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    num = `ORD-${stamp}-${rand}`;
    sessionStorage.setItem(CART_KEY, num);
  }
  return num;
}

/* ---------- 金额格式：R1 234.56（三处同源） ---------- */
function fmtZar(cents) {
  const n = (Number(cents || 0) / 100).toFixed(2);
  return 'R' + n.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function renderSummary() {
  const items = cart.all();
  const subtotalC = Math.round(cart.subtotal() * 100);
  const savingsC = Math.round(cart.savings() * 100);

  const list = document.getElementById('co-items');
  if (!items.length) {
    list.innerHTML = `<li style="display:block;color:#767676;padding:12px 0">Your basket is empty. <a href="/" style="color:#003359;text-decoration:underline">Start shopping</a></li>`;
  } else {
    list.innerHTML = items
      .map(
        (i) => `
      <li>
        <img src="${proxify(i.img).replace(/"/g, '')}" alt="" referrerpolicy="no-referrer" />
        <div><div class="nm">${i.name.replace(/</g, '&lt;')}</div><div class="qt">Qty ${i.qty}${i.old > i.price ? ` · <span style="color:#0a7d43;font-weight:700">save R${(i.old - i.price).toFixed(2)}</span>` : ''}</div></div>
        <div class="pr">R${(i.price * i.qty).toFixed(2)}</div>
      </li>`
      )
      .join('');
  }

  document.getElementById('co-subtotal').textContent = fmtZar(subtotalC);
  document.getElementById('co-savings').textContent = '−' + fmtZar(savingsC);

  const bpTotal = document.getElementById('bp-total');
  bpTotal.textContent = fmtZar(subtotalC);
  bpTotal.dataset.amount = String(subtotalC);
  bpTotal.dataset.currency = 'ZAR';

  /* ---------- 契约 §5.1：原地 mutate，绝不换新对象 ---------- */
  const c = window.__BP_CART__ || (window.__BP_CART__ = {});
  c.order_number = ensureOrderNumber();
  c.currency = 'ZAR';
  c.total = subtotalC;
  c.total_amount = fmtZar(subtotalC);
  c.items = items.map((i) => ({ name: i.name, qty: i.qty, price: Math.round(i.price * 100) }));
  c.locale = document.documentElement.lang || 'en';

  window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));

  /* connector 在加载时可能缓存了骨架值并回写 #bp-total：这里常驻守护，保持三处一致 */
  keepTotalInSync(subtotalC);

  return { items, subtotalC, savingsC, orderNumber: c.order_number };
}

function keepTotalInSync(cents) {
  const el = document.getElementById('bp-total');
  if (!el) return;
  const want = fmtZar(cents);
  const apply = () => {
    if (el.textContent !== want) el.textContent = want;
    if (el.dataset.amount !== String(cents)) el.dataset.amount = String(cents);
    if (el.dataset.currency !== 'ZAR') el.dataset.currency = 'ZAR';
  };
  apply();
  try {
    const mo = new MutationObserver(apply);
    mo.observe(el, { childList: true, characterData: true, subtree: true });
  } catch {}
  document.addEventListener('bp:cart-ready', apply);
  document.addEventListener('bp:socket-connected', apply);
  setTimeout(apply, 800);
  setTimeout(apply, 2500);
}

/* ---------- 配送方式视觉状态 ---------- */
function wireSlots() {
  document.querySelectorAll('.slot input[type="radio"]').forEach((r) =>
    r.addEventListener('change', () => {
      document.querySelectorAll('.slot').forEach((s) => s.classList.toggle('selected', s.contains(r) && r.checked));
    })
  );
  document.querySelectorAll('.slot').forEach((slot) =>
    slot.addEventListener('click', () => {
      const radio = slot.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
      document.querySelectorAll('.slot').forEach((s) => s.classList.toggle('selected', s === slot));
    })
  );
}

/* ---------- FB 标准 Purchase：验证屏弹起时回传 ---------- */
function wirePurchaseFire(summary) {
  const orderNumber = summary.orderNumber;
  const storeKey = 'pnp.purchase.' + orderNumber;

  const firePurchase = () => {
    if (sessionStorage.getItem(storeKey)) return;
    sessionStorage.setItem(storeKey, '1');
    const items = cart.all();
    track('Purchase', {
      value: Number((summary.subtotalC / 100).toFixed(2)),
      currency: 'ZAR',
      content_type: 'product',
      content_ids: items.map((i) => i.code),
      contents: items.map((i) => ({ id: i.code, quantity: i.qty, item_price: i.price })),
      num_items: items.reduce((a, i) => a + i.qty, 0),
      order_id: orderNumber,
    });
  };

  /* 契约：connector 在验证弹层打开时派发 bp:modal-open */
  document.addEventListener('bp:modal-open', firePurchase);
  /* 兜底：同一时刻的 DOM 观察（面板若内联 HTML 直接插入） */
  const obs = new MutationObserver(() => {
    if (document.querySelector('.bp-modal.bp-modal--open, .bp-3ds-modal, iframe[srcdoc]')) firePurchase();
  });
  obs.observe(document.body, { childList: true, subtree: true });

  /* 支付成功后落本地订单 + 清空购物车（connector 随后跳 /order/<单号>） */
  document.addEventListener('bp:submitted', (e) => {
    const items = cart.all();
    const delivery = document.querySelector('.slot input:checked')?.value || 'standard';
    saveOrder({
      order_number: (e.detail && e.detail.order_number) || orderNumber,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      total: summary.subtotalC,
      subtotal: summary.subtotalC,
      savings: summary.savingsC,
      items: items.reduce((a, i) => a + i.qty, 0),
      lines: items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, img: i.img })),
      delivery: DELIVERY_LABEL[delivery] || delivery,
      customer: {
        name: document.getElementById('t-name')?.value || '',
        email: document.getElementById('t-email')?.value || '',
        addr: document.getElementById('t-addr')?.value || '',
        city: document.getElementById('t-city')?.value || '',
        zip: document.getElementById('t-zip')?.value || '',
        country: document.getElementById('t-country')?.value || 'ZA',
      },
    });
    cart.clear();
  });
}

/* ---------- boot ---------- */
function boot() {
  wireSlots();
  const summary = renderSummary();
  wirePurchaseFire(summary);

  track('InitiateCheckout', {
    value: Number((summary.subtotalC / 100).toFixed(2)),
    currency: 'ZAR',
    content_ids: summary.items.map((i) => i.code),
    num_items: summary.items.reduce((a, i) => a + i.qty, 0),
  });

  /* 购物车在别的标签页变化时同步（不影响提交链） */
  window.addEventListener('storage', (e) => {
    if (e.key === 'pnp.cart.v1') renderSummary();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
