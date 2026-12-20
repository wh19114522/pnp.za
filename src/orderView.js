import { getOrder } from './auth.js';
import { money } from './utils.js';

export function orderPage(num) {
  const order = num ? getOrder(num) : null;
  const facts = order
    ? `
      <div><dt>Order number</dt><dd>${order.order_number}</dd></div>
      <div><dt>Order total</dt><dd>${money((order.total || 0) / 100)}</dd></div>
      <div><dt>Items</dt><dd>${order.items} item${order.items === 1 ? '' : 's'}</dd></div>
      <div><dt>Delivery</dt><dd>${order.delivery || 'Free delivery'}</dd></div>
      <div><dt>Payment</dt><dd>Card · paid</dd></div>
      <div><dt>Arriving</dt><dd>Today, before 18:00</dd></div>
      <div><dt>Delivery fee</dt><dd>R0.00 — free on every order</dd></div>
      ${order.customer && order.customer.email ? `<div><dt>Confirmation sent to</dt><dd>${order.customer.email}</dd></div>` : ''}`
    : `
      <div><dt>Order number</dt><dd>${num || '—'}</dd></div>
      <div><dt>Delivery</dt><dd>Free delivery · no minimum spend</dd></div>
      <div><dt>Collection</dt><dd>Click &amp; Collect in 2 hours · free</dd></div>
      <div><dt>Delivery fee</dt><dd>R0.00 — free on every order</dd></div>`;

  const lines =
    order && order.lines && order.lines.length
      ? `<div style="text-align:left;margin-top:18px;border-top:1px solid #e3e3e3;padding-top:14px">
           <h2 style="font-size:16px">What's coming</h2>
           ${order.lines
             .map((l) => `<div class="order-line"><span>${l.name} × ${l.qty}</span><b>${money(l.price * l.qty)}</b></div>`)
             .join('')}
         </div>`
      : '';

  return `
  <main id="main" class="order-main">
    <div class="order-card">
      <div class="order-tick" aria-hidden="true">✓</div>
      <h1>Thank you — your order is confirmed</h1>
      <p class="order-sub">A confirmation email is on its way. You can also track this order from <a href="/account">My Account</a>.</p>
      <dl class="order-facts">${facts}</dl>
      ${lines}
      <div class="order-next">
        <a class="btn btn-primary" href="/">Continue shopping</a>
        <a class="btn btn-ghost" href="/online-specials">Shop this week's deals</a>
      </div>
      <p class="order-note">Delivery was free — no minimum spend · Same-day delivery where slots are available · Click &amp; Collect ready in 2 hours · <a href="/terms/delivery-policy">Delivery &amp; Shipping Policy</a></p>
    </div>
  </main>`;
}
