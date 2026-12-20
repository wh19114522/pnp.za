/**
 * 本站自有的政策页（不走原站抓取）。
 * 目前只有配送政策：全站免运、无门槛、不收取任何配送/服务费。
 */
export const LOCAL_POLICIES = [
  {
    code: 'delivery-policy',
    title: 'Delivery & Shipping Policy',
    html: `
<p class="policy-lead"><strong>Free delivery on every order.</strong> There is no minimum spend, no delivery fee, no service fee and no small-basket surcharge anywhere on this store — online baskets and Click &amp; Collect are always delivered free of charge.</p>

<h2>1. Free delivery, always</h2>
<ul>
  <li>Every order ships with <strong>free standard delivery</strong>, regardless of basket value — a R20 basket and a R2 000 basket cost the same to deliver: R0.00.</li>
  <li>No minimum order value, no “free delivery over R…” threshold, no first-order-only promotion.</li>
  <li>No delivery fee, service fee, convenience fee, handling fee, fuel surcharge or small-order surcharge is ever added at checkout.</li>
  <li>Delivery is also free on replacement orders, re-deliveries and orders placed with a Smart Shopper promotion applied.</li>
</ul>

<h2>2. Delivery windows</h2>
<ul>
  <li><strong>Standard delivery:</strong> next-day delivery, free. Choose a slot at checkout.</li>
  <li><strong>Same-day delivery:</strong> order before 12:00 and we deliver the same day, free, subject to slot availability in your area.</li>
  <li>Slots are shown at checkout before payment so you always know when your order arrives. Changing a slot never adds a fee.</li>
</ul>

<h2>3. Click &amp; Collect</h2>
<ul>
  <li>Order online and collect at your nearest Pick n Pay store — free, ready in about 2 hours during trading hours.</li>
  <li>No collection fee and no minimum spend. Bring your order number or the confirmation email.</li>
</ul>

<h2>4. Remote and outlying areas</h2>
<p>Free delivery applies to every address we serve. If an address falls outside our delivery zone, checkout tells you before you pay and offers Click &amp; Collect instead — we never add a delivery charge for an address we can reach.</p>

<h2>5. Fees you will never see</h2>
<table>
  <thead><tr><th>Charge</th><th>This store</th></tr></thead>
  <tbody>
    <tr><td>Delivery fee (standard)</td><td>R0.00 — always free</td></tr>
    <tr><td>Same-day delivery fee</td><td>R0.00 — always free</td></tr>
    <tr><td>Click &amp; Collect fee</td><td>R0.00 — always free</td></tr>
    <tr><td>Minimum order value</td><td>None</td></tr>
    <tr><td>Small-basket / service / handling fee</td><td>None</td></tr>
    <tr><td>Re-delivery fee</td><td>R0.00 — free</td></tr>
  </tbody>
</table>

<h2>6. If something goes wrong</h2>
<ul>
  <li>If a delivery fails because nobody was available, we contact you to rebook — the re-delivery is free.</li>
  <li>If an item is missing, damaged or substituted, report it within 7 days and we refund or replace it. Collection of a return is free. See our <a href="/terms/returns-policy">Refunds and Returns</a> policy.</li>
  <li>Cancelling an order before dispatch is free and refunded in full, including any promotion used.</li>
</ul>

<h2>7. About other Pick n Pay documents on this site</h2>
<p>Some historical Pick n Pay documents reproduced on this site (for example older asap!, Money or Smart Shopper terms) describe delivery charges or minimum spends that applied to other services in the past. For deliveries from <strong>this store</strong>, this Delivery &amp; Shipping Policy applies and delivery is free on every order.</p>

<h2>8. Questions</h2>
<p>Call <a href="tel:+27210031600">+27 21 003 1600</a> or read the <a href="/terms/faqs">FAQs</a>. Prices on this store include VAT; delivery does not add anything to them.</p>
`,
  },
];

export const localPolicy = (code) => LOCAL_POLICIES.find((p) => p.code === code) || null;
