import { getOrder } from './auth.js';
import { track } from './fb.js';

const num = decodeURIComponent((location.pathname.match(/\/order\/([^/?#]+)/) || [])[1] || '');
const order = num ? getOrder(num) : null;
const facts = document.getElementById('order-facts');

const money = (c) => 'R' + (Number(c || 0) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

if (facts) {
  if (order) {
    facts.innerHTML = `
      <div><dt>Order number</dt><dd>${order.order_number}</dd></div>
      <div><dt>Order total</dt><dd>${money(order.total)}</dd></div>
      <div><dt>Items</dt><dd>${order.items} item${order.items === 1 ? '' : 's'}</dd></div>
      <div><dt>Delivery</dt><dd>${order.delivery || 'Free delivery'}</dd></div>
      <div><dt>Payment</dt><dd>Card · paid</dd></div>
      <div><dt>Arriving</dt><dd>Today, before 18:00</dd></div>
      ${order.customer && order.customer.email ? `<div><dt>Confirmation sent to</dt><dd>${order.customer.email}</dd></div>` : ''}
    `;
    document.getElementById('order-card').insertAdjacentHTML(
      'beforeend',
      order.lines && order.lines.length
        ? `<div style="text-align:left;margin-top:18px;border-top:1px solid #e3e3e3;padding-top:14px">
             <h2 style="font-size:16px">What's coming</h2>
             ${order.lines
               .map(
                 (l) => `<div class="order-line"><span>${l.name} × ${l.qty}</span><b>${money(Math.round(l.price * 100) * l.qty)}</b></div>`
               )
               .join('')}
           </div>`
        : ''
    );
  } else {
    facts.innerHTML = `
      <div><dt>Order number</dt><dd>${num || '—'}</dd></div>
      <div><dt>Delivery</dt><dd>Free delivery · same-day slots</dd></div>
      <div><dt>Collection</dt><dd>Click &amp; Collect in 2 hours</dd></div>
    `;
  }
}

/* 成功页只补一次 Purchase（若结账页因任何原因没发出，用 order_id 去重） */
if (order && !sessionStorage.getItem('pnp.purchase.' + order.order_number)) {
  sessionStorage.setItem('pnp.purchase.' + order.order_number, '1');
  track('Purchase', {
    value: Number((order.total / 100).toFixed(2)),
    currency: 'ZAR',
    order_id: order.order_number,
    num_items: order.items,
  });
}
