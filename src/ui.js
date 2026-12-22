import { money, stars, esc, productUrl, imgUrl, promoPriceOf } from './utils.js';
import { cart } from './cart.js';
import { auth } from './auth.js';

/* ---------------- header ---------------- */
export function headerHTML(cats, path) {
  const user = auth.current();
  const count = cart.count();
  const navLink = (href, label) =>
    `<a href="${href}" class="${path === href ? 'on' : ''}">${label}</a>`;

  return `
  <div class="topbar">
    <div class="container">
      <span class="seg">You're shopping: <span class="pill">Grocery</span></span>
      <span class="seg" style="font-weight:700;color:#0a7d43">🚚 Free delivery on every order — no minimum spend</span>
      <span class="switch">
        <span>Switch to:</span>
        <a href="/" class="on">Grocery</a>
        <a href="/c/home-and-appliances-423144840">Home &amp; Appliances</a>
        <a href="/c/personal-care-and-hygiene-423144840">Personal Care</a>
      </span>
    </div>
  </div>
  <header class="site-header">
    <div class="container header-main">
      <button class="menu-btn" type="button" data-open-menu aria-label="Open menu">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>Menu</span>
      </button>
      <a class="logo" href="/" aria-label="Pick n Pay home">
        <img src="/media/pnp-logo.svg" alt="Pick n Pay" width="187" height="46" />
      </a>
      <div class="deliver">
        <div class="dcol"><span>Delivery to:</span><b>Add address</b></div>
        <div class="dcol"><span>Slots available from:</span><b class="sub">As early as today</b></div>
        <div class="dfree">🚚 Free delivery on every order — no minimum spend</div>
      </div>
      <form class="search-form" id="global-search" role="search" action="/search" method="get">
        <input id="search-input" type="search" name="q" placeholder="Search products or brands"
               autocomplete="off" aria-label="Search products" />
        <button type="submit" aria-label="Search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/><path d="M15.8 15.8 20.5 20.5"/></svg>
        </button>
      </form>
      <div class="header-actions">
        <a class="icon-btn acct" href="${user ? '/account' : '/login'}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.1-3.5 3.9-5.3 7-5.3s5.9 1.8 7 5.3"/></svg>
          <span class="lbl">${user ? 'Hi, ' + esc(user.name.split(' ')[0]) : 'Sign In / Register'}</span>
        </a>
        <a class="icon-btn cart-btn" href="/cart" aria-label="Basket">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.3 10.9a2 2 0 0 0 2 1.6h8a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/></svg>
          <span class="count" id="cart-count">${count}</span>
        </a>
      </div>
    </div>
    <div class="nav-row">
      <div class="container">
        <button class="nav-btn aisles" type="button" data-open-menu aria-haspopup="dialog">Shop Aisles ▾</button>
        ${navLink('/online-specials', 'Specials')}
        ${navLink('/online-specials', 'Catalogues')}
        ${navLink('/online-specials', 'Smart Shopper')}
        ${navLink('/c/ready-meals-and-desserts-423144840', 'Occasions')}
        ${navLink('/c/beverages-423144840', 'Summer')}
        ${navLink('/c/chocolates-chips-and-snacks-423144840', 'Christmas')}
        ${navLink('/c/fresh-meat-poultry-and-seafood-423144840', 'Back the Bokke')}
        ${navLink('/c/pnpbase', 'More')}
        <span class="util-row">
          <a href="/account">↻ Buy Again</a>
          <a href="/c/baby-423144840">♥ Favourites</a>
          <a href="/cart">🧾 Shopping List</a>
        </span>
      </div>
    </div>
  </header>
  <div class="drawer-backdrop" id="aisles-backdrop"></div>
  <aside class="aisles-drawer" id="aisles-drawer" role="dialog" aria-label="Menu" aria-modal="true">
    <header>
      <h2>Menu</h2>
      <button class="popup-close" id="close-aisles" aria-label="Close">✕</button>
    </header>
    <div class="body">
      <div class="drawer-account">
        ${user
          ? `<div><b>Hi, ${esc(user.name)}</b><br /><a href="/account">My account</a> · <a href="/cart">Basket (${count})</a></div>`
          : `<b>Welcome to Pick n Pay</b><br /><a href="/login">Sign in / Register</a> · <a href="/cart">Basket (${count})</a>`}
      </div>
      <div class="drawer-links">
        <a href="/online-specials">Specials</a>
        <a href="/online-specials">Catalogues</a>
        <a href="/online-specials">Smart Shopper</a>
        <a href="/c/ready-meals-and-desserts-423144840">Occasions</a>
        <a href="/terms/delivery-policy">Delivery &amp; Shipping</a>
        <a href="/terms/faqs">Help &amp; FAQs</a>
      </div>
      <div class="drawer-title">Shop Aisles</div>
      ${(cats.tops || [])
        .map(
          (t, i) => `
        <div class="aisle-item" data-i="${i}">
          <button type="button">${esc(t.name)}<span>▾</span></button>
          <div class="kids">
            <a href="/c/${encodeURIComponent(t.code)}"><b>View all ${esc(t.name)}</b> (${t.count})</a>
            ${(t.children || [])
              .map(
                (c2) => `
              <div class="sub">
                <a href="/c/${encodeURIComponent(c2.code)}">${esc(c2.name)} <small>(${c2.count})</small></a>
                ${(c2.children || []).length
                  ? `<div class="sub" style="padding-left:10px">${(c2.children || [])
                      .slice(0, 8)
                      .map((c3) => `<a href="/c/${encodeURIComponent(c3.code)}">${esc(c3.name)} <small>(${c3.count})</small></a>`)
                      .join('')}</div>`
                  : ''}
              </div>`
              )
              .join('')}
          </div>
        </div>`
        )
        .join('')}
    </div>
  </aside>`;
}

/* ---------------- footer ---------------- */
export function footerHTML() {
  const col = (title, items) => `
    <div>
      <h4>${title}</h4>
      <ul>${items
        .map(([label, href]) =>
          `<li><a href="${href}"${/^https?:/i.test(href) ? ' rel="noreferrer noopener" target="_blank"' : ''}>${label}</a></li>`
        )
        .join('')}</ul>
    </div>`;

  return `
  <footer class="site-footer">
    <div class="container">
      <div class="footer-cols">
        ${col('Help & Contact', [
          ['FAQs', '/terms/faqs'],
          ['Terms and Conditions', '/terms/ols-tncs'],
          ['Consumer Protection Act', '/terms/cpa'],
          ['Help & Contact', '/terms/faqs'],
        ])}
        ${col('International Customers', [['Call +27 21 003 1600', 'tel:+27210031600']])}
        ${col('Company', [
          ['Careers', '/terms/faqs'],
          ['About Pick n Pay', '/terms/faqs'],
          ['People & Planet', '/terms/faqs'],
          ['Money & Mobile', '/terms/faqs'],
          ['Smart Shopper', '/terms/faqs'],
        ])}
        ${col('Useful Information', [
          ['Scams', '/terms/faqs'],
          ['Privacy Portal', '/terms/privacy-portal-privacy-statement'],
          ['Refunds and Returns', '/terms/returns-policy'],
          ['Delivery & Shipping', '/terms/delivery-policy'],
          ['Cookies Policy', '/terms/privacy-portal-cookies-policy'],
          ['Store Locator', '/terms/faqs'],
        ])}
        ${col('Apps & News', [
          ['Fresh Crew', '/online-specials'],
          ['Facebook', 'https://www.facebook.com/Picknpay/'],
          ['Twitter', 'https://twitter.com/picknpay'],
          ['Instagram', 'https://www.instagram.com/picknpay/'],
          ['YouTube', 'https://www.youtube.com/user/PicknPayTube'],
        ])}      </div>
      <div class="footer-bottom">
        <span>Copyright © 2026 Pick n Pay All Rights Reserved.</span>
        <span class="pay-icons"><span>VISA</span><span>Mastercard</span><span>AMEX</span><span>PayU</span></span>
      </div>
    </div>
  </footer>`;
}

/* ---------------- product card ---------------- */
export function cardHTML(p, opts = {}) {
  const qty = cart.qtyOf(p.c) || opts.qty || 0;
  const promo = (p.pm || [])[0];
  const deal = promoPriceOf(p);
  const now = deal ? deal.value : p.pv;
  const was = deal ? p.pv : p.ov;
  const badges = [];
  if ((deal || p.pt === 'PROMOTION') && (was > now || p.sv > 0)) badges.push('<span class="badge save">SAVE</span>');
  if (deal && deal.smart && !badges.some((x) => x.includes('SHOPPER'))) badges.push('<span class="badge">SMART SHOPPER</span>');
  for (const b of p.bg || []) {
    const t = String(b).toUpperCase();
    if (/SMART|SHOPPER/.test(t) && !badges.some((x) => x.includes('SHOPPER'))) badges.push('<span class="badge">SMART SHOPPER</span>');
    else if (/NEW/.test(t)) badges.push('<span class="badge new">NEW</span>');
  }
  const lowStock = p.sl >= 0 && p.sl > 0 && p.sl <= 10;
  const href = productUrl(p);

  return `
  <article class="card" data-code="${esc(p.c)}">
    <a class="card-media" href="${esc(href)}" aria-label="${esc(p.n)}">
      <img loading="lazy" src="${esc(imgUrl(p.im && (p.im.p || p.im.t)))}" alt="${esc(p.n)}" referrerpolicy="no-referrer" />
      <span class="card-badges">${badges.join('')}</span>
    </a>
    ${promo ? `<div class="card-promo">${esc(promo.t)}</div>` : ''}
    <a class="card-name" href="${esc(href)}">${esc(p.n)}</a>
    <div class="card-price">
      <span class="now">${money(now)}</span>
      ${was > now ? `<span class="was">${money(was)}</span>` : ''}
      ${was > now ? `<span class="save-txt">Save ${money(was - now)}</span>` : ''}
    </div>
    ${p.mx && p.mx > 1 && p.mx < 100 ? `<div class="card-max">Max ${p.mx} per order</div>` : ''}
    ${p.rc ? `<div class="card-rating"><span class="stars">${stars(p.r)}</span><span>${(p.r || 0).toFixed(1)} (${p.rc})</span></div>` : ''}
    ${lowStock ? `<div class="stock-meter"><div class="bar"><i style="width:${Math.min(100, p.sl * 10)}%"></i></div><small>Only ${p.sl} left in stock</small></div>` : ''}
    ${
      qty
        ? `<div class="card-qty"><button type="button" data-act="dec" data-code="${esc(p.c)}" aria-label="Decrease">−</button><span>${qty}</span><button type="button" data-act="inc" data-code="${esc(p.c)}" aria-label="Increase">+</button></div>`
        : `<button class="card-add" type="button" data-act="add" data-code="${esc(p.c)}">Add to cart</button>`
    }
  </article>`;
}

/* ---------------- carousel ---------------- */
export function carouselHTML(group, idx) {
  if (!group || !group.products || !group.products.length) return '';
  const id = 'car' + idx;
  return `
  <section class="carousel-block">
    <div class="carousel-head">
      <h2>${esc(group.title)}</h2>
      <a href="${esc(group.linkUrl || '/online-specials')}">${esc(group.linkName || 'Shop now')} ›</a>
    </div>
    <div class="carousel" data-car="${id}">
      <button class="carousel-nav prev" type="button" data-dir="-1" aria-label="Previous">‹</button>
      <div class="carousel-track" id="${id}">
        ${group.products.map((p) => cardHTML(p)).join('')}
      </div>
      <button class="carousel-nav next" type="button" data-dir="1" aria-label="Next">›</button>
    </div>
  </section>`;
}

/* ---------------- toast ---------------- */
export function toast(msg, ok = true) {
  const root = document.getElementById('toast-root') || document.body;
  const el = document.createElement('div');
  el.className = 'toast' + (ok ? ' ok' : '');
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .3s';
    setTimeout(() => el.remove(), 320);
  }, 2200);
}

export function breadcrumbs(items) {
  return `<nav class="crumbs" aria-label="breadcrumbs">${items
    .map((it, i) =>
      it.href
        ? `<a href="${esc(it.href)}">${esc(it.label)}</a>${i < items.length - 1 ? '<span class="sep">›</span>' : ''}`
        : `<span>${esc(it.label)}</span>`
    )
    .join('')}</nav>`;
}

/* ---------------- global wiring ---------------- */
export function wireHeader() {
  document.querySelectorAll('[data-open-menu]').forEach((b) => {
    if (b.__wired) return;
    b.__wired = true;
    b.addEventListener('click', () => {
      document.getElementById('aisles-drawer')?.classList.add('open');
      document.getElementById('aisles-backdrop')?.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
  });
  const closeAisles = () => {
    document.getElementById('aisles-drawer')?.classList.remove('open');
    document.getElementById('aisles-backdrop')?.classList.remove('open');
    document.body.style.overflow = '';
  };
  document.getElementById('close-aisles')?.addEventListener('click', closeAisles);
  document.getElementById('aisles-backdrop')?.addEventListener('click', closeAisles);

  document.querySelectorAll('.aisle-item > button').forEach((b) => {
    b.addEventListener('click', () => b.parentElement.classList.toggle('open'));
  });

  const form = document.getElementById('global-search');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('search-input').value.trim();
    if (q) location.href = '/search?q=' + encodeURIComponent(q);
  });

  cart.onChange(() => {
    const c = document.getElementById('cart-count');
    if (c) c.textContent = cart.count();
  });
}
