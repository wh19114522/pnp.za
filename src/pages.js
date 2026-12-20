import { money, stars, esc, productUrl, imgUrl, reviewsFor, hash, codeOfPath } from './utils.js';
import { cart } from './cart.js';
import { auth, listOrders } from './auth.js';
import { cardHTML, carouselHTML, breadcrumbs, toast } from './ui.js';
import { getHome, getCategories, findNode, getChunk, getProduct, searchProducts, getSearchIndex, getRelated, getContent, getPMap } from './data.js';
import { SHIPPING } from './shipping.js';
import { localPolicy } from './policies.js';

/* 当前页面商品登记表：卡片按钮靠它拿数据 */
export const registry = new Map();
export function register(list) {
  for (const p of list || []) if (p && p.c) registry.set(p.c, p);
}

const sortList = (list, sort) => {
  const arr = list.slice();
  if (sort === 'price-asc') arr.sort((a, b) => a.pv - b.pv);
  else if (sort === 'price-desc') arr.sort((a, b) => b.pv - a.pv);
  else if (sort === 'name') arr.sort((a, b) => a.n.localeCompare(b.n));
  else if (sort === 'rating') arr.sort((a, b) => (b.r || 0) - (a.r || 0) || (b.rc || 0) - (a.rc || 0));
  else arr.sort((a, b) => (b.rc || 0) - (a.rc || 0) || b.sv - a.sv);
  return arr;
};

const pageSlice = (list, page, size = 48) => {
  const total = Math.max(1, Math.ceil(list.length / size));
  const cur = Math.min(Math.max(1, page), total);
  return { items: list.slice((cur - 1) * size, cur * size), page: cur, total };
};

function pagerHTML(page, total, makeHref) {
  if (total <= 1) return '';
  const nums = [];
  const push = (n) => nums.push(n);
  push(1);
  for (let i = page - 2; i <= page + 2; i++) if (i > 1 && i < total) push(i);
  if (total > 1) push(total);
  const uniq = [...new Set(nums)].sort((a, b) => a - b);
  let last = 0;
  const parts = [];
  for (const n of uniq) {
    if (last && n - last > 1) parts.push('<span style="align-self:center">…</span>');
    parts.push(`<button class="${n === page ? 'on' : ''}" data-page="${n}" data-href="${esc(makeHref(n))}">${n}</button>`);
    last = n;
  }
  return `<div class="pager">${page > 1 ? `<button data-href="${esc(makeHref(page - 1))}">‹</button>` : ''}${parts.join('')}${page < total ? `<button data-href="${esc(makeHref(page + 1))}">›</button>` : ''}</div>`;
}

/* ================= home ================= */
export async function home() {
  const [cats, homeData] = await Promise.all([getCategories(), getHome()]);
  const carousels = homeData.carousels || [];
  const all = [];
  for (const g of carousels) all.push(...g.products);
  register(all);
  const top = sortList(all, 'rating').slice(0, 12);
  const deals = all.filter((p) => p.sv > 0).slice(0, 12);
  const aisles = cats.tops.slice(0, 12);

  const html = `
  <main id="main">
    <div class="container hero">
      <div class="hero-slider">
        <section class="hero-slide on">
          <div class="hero-banner">
            <div>
              <span class="kicker">Free delivery on every order</span>
              <h1>Groceries delivered today — or collect in 2 hours</h1>
              <p>Shop 26 000+ products at Pick n Pay prices. Every order is delivered free — no minimum spend — with same-day delivery slots and Click &amp; Collect at your nearest store.</p>
              <div class="hero-perks">
                <div class="perk">${SHIPPING.perk}<small>${SHIPPING.perkSub}</small></div>
                <div class="perk">Same-day<small>Order before 12:00</small></div>
                <div class="perk">Click &amp; Collect<small>Ready in 2 hours</small></div>
              </div>
              <p style="margin-top:18px"><a class="cta" href="/online-specials">Shop this week's deals →</a></p>
            </div>
            <div class="hero-sticker"><div class="circle"><b>FREE</b><span>delivery</span></div></div>
          </div>
        </section>

        <section class="hero-slide">
          <a class="hero-banner hero-banner--deal" href="/online-specials">
            <div>
              <span class="kicker">Smart Shopper deals</span>
              <h1>Save up to 30% on the weekly essentials</h1>
              <p>Bread, milk, chicken, coffee and cleaning — all at Smart Shopper prices. Free delivery on every order, no minimum spend, with same-day slots included.</p>
              <div class="hero-perks">
                <div class="perk">Save up to 30%<small>This week only</small></div>
                <div class="perk">Free delivery<small>On every order</small></div>
                <div class="perk">Same-day<small>Order before 12:00</small></div>
              </div>
              <p style="margin-top:18px"><span class="cta">Shop the deals →</span></p>
            </div>
            <div class="hero-sticker">
              ${
                all[0] && all[0].im
                  ? `<img class="hero-product" src="${esc(all[0].im.z || all[0].im.p)}" alt="${esc(all[0].n)}" />
                     <div class="hero-price">${money(all[0].pv)}</div>`
                  : `<div class="circle"><b>30%</b><span>off</span></div>`
              }
            </div>
          </a>
        </section>

        <section class="hero-slide">
          <a class="hero-banner hero-banner--collect" href="/c/fresh-fruit-and-vegetables-423144840">
            <div>
              <span class="kicker">Click &amp; Collect</span>
              <h1>Order now, collect in 2 hours</h1>
              <p>Pick a store, we pick and pack your basket, and you collect without queueing. Free delivery still available if you'd rather stay home.</p>
              <div class="hero-perks">
                <div class="perk">Ready in 2 hours<small>At your nearest store</small></div>
                <div class="perk">No queueing<small>Collect &amp; go</small></div>
                <div class="perk">Freshness promise<small>Packed by our team</small></div>
              </div>
              <p style="margin-top:18px"><span class="cta">Shop fresh produce →</span></p>
            </div>
            <div class="hero-sticker"><div class="circle"><b>2 hrs</b><span>collect</span></div></div>
          </a>
        </section>

        <div class="hero-dots">
          <button class="hero-dot on" type="button" aria-label="Slide 1"></button>
          <button class="hero-dot" type="button" aria-label="Slide 2"></button>
          <button class="hero-dot" type="button" aria-label="Slide 3"></button>
        </div>
      </div>
    </div>

    <div class="container">
      <section class="carousel-block">
        <div class="carousel-head"><h2>Shop by aisle</h2><a href="/c/pnpbase">All aisles ›</a></div>
        <div class="grid">
          ${aisles
            .map(
              (t) => `
            <a class="card" href="/c/${encodeURIComponent(t.code)}" style="align-items:center;text-align:center;padding:16px 10px">
              <span style="font-size:30px">${aisleEmoji(t.name)}</span>
              <b style="font-size:14px;color:#2b2b2b;margin-top:8px">${esc(t.name)}</b>
              <small style="color:#767676;font-size:12px">${t.count} products</small>
            </a>`
            )
            .join('')}
        </div>
      </section>

      ${deals.length ? `
      <section class="carousel-block">
        <div class="carousel-head"><h2>Festive savings — this week only</h2><a href="/online-specials">Shop now ›</a></div>
        <div class="grid">${deals.map((p) => cardHTML(p)).join('')}</div>
      </section>` : ''}

      ${carousels.slice(0, 10).map((g, i) => carouselHTML(g, i)).join('')}

      <section class="carousel-block">
        <div class="carousel-head"><h2>Shop our top sellers</h2><a href="/online-specials">Shop now ›</a></div>
        <div class="grid">${top.map((p) => cardHTML(p)).join('')}</div>
      </section>

      ${carousels.slice(10).map((g, i) => carouselHTML(g, i + 10)).join('')}
    </div>
  </main>`;

  return { html, cats };
}

function aisleEmoji(name) {
  const n = name.toLowerCase();
  if (n.includes('fruit') || n.includes('vegetable')) return '🥬';
  if (n.includes('meat') || n.includes('poultry') || n.includes('seafood')) return '🥩';
  if (n.includes('milk') || n.includes('dairy') || n.includes('egg')) return '🥛';
  if (n.includes('bakery')) return '🥖';
  if (n.includes('frozen')) return '🧊';
  if (n.includes('beverage') || n.includes('drink')) return '🥤';
  if (n.includes('liquor')) return '🍷';
  if (n.includes('baby')) return '🍼';
  if (n.includes('pet')) return '🐾';
  if (n.includes('household') || n.includes('clean')) return '🧽';
  if (n.includes('health') || n.includes('personal')) return '💊';
  if (n.includes('home') || n.includes('appliance')) return '🏠';
  if (n.includes('electronic') || n.includes('office')) return '💻';
  if (n.includes('toy')) return '🧸';
  if (n.includes('flower') || n.includes('plant')) return '🌷';
  if (n.includes('stationery')) return '✏️';
  if (n.includes('outdoor') || n.includes('diy')) return '🔧';
  if (n.includes('deli') || n.includes('party')) return '🧀';
  if (n.includes('ready') || n.includes('dessert')) return '🍱';
  if (n.includes('coffee') || n.includes('tea')) return '☕';
  return '🛒';
}

/* ================= category ================= */
export async function category(code, query) {
  const cats = await getCategories();

  /* 全部商品（导航里的 All Products） */
  if (code === 'pnpbase' || code === 'all') {
    const page = Number(query.get('page') || 1);
    const sort = query.get('sort') || 'relevance';
    const idx = await getSearchIndex();
    const list = idx.map((r) => ({
      c: r[0], n: r[1], slug: r[2], pv: r[3] / 100, ov: r[4] / 100,
      r: r[5], rc: r[6], im: { t: 'https://cdn-prd-02.pnp.co.za/sys-master/images/' + r[7] },
      pt: r[8] ? 'PROMOTION' : 'SELLING',
    }));
    register(list);
    const { items, page: cur, total } = pageSlice(sortList(list, sort), page, 48);
    const makeHref = (n) => '/c/pnpbase?page=' + n + '&sort=' + sort;
    const html = `
    <main id="main" class="container">
      ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'All Products' }])}
      <div class="listing-head" style="margin-top:10px">
        <div><h1>All Products</h1><div class="meta">${list.length} products online</div></div>
        <div class="listing-tools">
          <select class="sort" id="sort">
            ${[['relevance', 'Relevance'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Customer rating']]
              .map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid">${items.map((p) => cardHTML(p)).join('')}</div>
      ${pagerHTML(cur, total, makeHref)}
    </main>`;
    const mount = () => {
      document.getElementById('sort')?.addEventListener('change', (e) => {
        location.href = '/c/pnpbase?sort=' + e.target.value;
      });
    };
    return { html, cats, mount };
  }

  const hit = findNode(cats.tops, code);
  const page = Number(query.get('page') || 1);
  const sort = query.get('sort') || 'relevance';

  if (!hit) {
    return {
      html: `<main id="main" class="container"><div class="empty" style="margin:40px 0">Aisle not found. <a href="/">Back to home</a></div></main>`,
      cats,
    };
  }

  const { node, path, top } = hit;
  const list = await getChunk(top.code);
  const filtered = path.length > 1 ? list.filter((r) => (r.cn || []).includes(node.name)) : list;
  register(filtered);
  const sorted = sortList(filtered, sort);
  const { items, page: cur, total } = pageSlice(sorted, page);
  const makeHref = (n) => {
    const p = new URLSearchParams(query);
    p.set('page', n);
    return '/c/' + encodeURIComponent(code) + '?' + p.toString();
  };

  const sidebar = (top.children || []).length
    ? `<div class="filters">
        <h3>${esc(top.name)}</h3>
        <ul>
          <li><a class="${code === top.code ? 'on' : ''}" href="/c/${encodeURIComponent(top.code)}">All ${esc(top.name)} <small>${top.count}</small></a></li>
          ${(top.children || [])
            .map(
              (c2) => `<li><a class="${code === c2.code ? 'on' : ''}" href="/c/${encodeURIComponent(c2.code)}">${esc(c2.name)} <small>${c2.count}</small></a>
              ${(c2.children || []).length && (code === c2.code || (c2.children || []).some((c3) => c3.code === code))
                ? `<ul style="padding-left:10px;margin-top:4px">${c2.children.map((c3) => `<li><a class="${code === c3.code ? 'on' : ''}" href="/c/${encodeURIComponent(c3.code)}">${esc(c3.name)} <small>${c3.count}</small></a></li>`).join('')}</ul>`
                : ''}</li>`
            )
            .join('')}
        </ul>
        <h3>Filter</h3>
        <ul>
          <li><a href="/online-specials">On promotion</a></li>
          <li><a href="/search?q=${encodeURIComponent(node.name)}">Search in ${esc(node.name)}</a></li>
        </ul>
      </div>`
    : `<div class="filters"><h3>Filter</h3><ul><li><a href="/online-specials">On promotion</a></li></ul></div>`;

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'All Products', href: '/' }, ...path.map((p, i) => ({ label: p.name, href: i === path.length - 1 ? null : '/c/' + encodeURIComponent(p.code) }))])}
    <div class="listing">
      ${sidebar}
      <div>
        <div class="listing-head">
          <div>
            <h1>${esc(node.name)}</h1>
            <div class="meta">${filtered.length} products${node.count && node.count !== filtered.length ? ` · ${node.count} in aisle` : ''}</div>
          </div>
          <div class="listing-tools">
            <label for="sort" style="font-size:13px;color:#767676">Sort by</label>
            <select class="sort" id="sort">
              ${[
                ['relevance', 'Relevance'],
                ['price-asc', 'Price: low to high'],
                ['price-desc', 'Price: high to low'],
                ['rating', 'Customer rating'],
                ['name', 'Name A–Z'],
              ]
                .map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        ${items.length ? `<div class="grid">${items.map((p) => cardHTML(p)).join('')}</div>` : '<div class="empty">No products in this aisle yet.</div>'}
        ${pagerHTML(cur, total, makeHref)}
      </div>
    </div>
  </main>`;

  const mount = () => {
    document.getElementById('sort')?.addEventListener('change', (e) => {
      const p = new URLSearchParams(location.search);
      p.set('sort', e.target.value);
      p.delete('page');
      location.href = '/c/' + encodeURIComponent(code) + '?' + p.toString();
    });
  };
  return { html, cats, mount };
}

/* ================= product ================= */
export async function product(code, query) {
  const cats = await getCategories();
  const found = await getProduct(code);
  if (!found) {
    return { html: `<main id="main" class="container"><div class="empty" style="margin:40px 0">Product not found. <a href="/">Back to home</a></div></main>`, cats };
  }
  const p = found.product;
  const reviewList = reviewsFor(p, 5);
  register([p]);

  const relatedMap = await getRelated().catch(() => ({}));
  const relatedCodes = relatedMap[found.slug] || [];
  let own = found.chunk.filter((r) => r.c !== p.c && (r.cn || []).some((n) => (p.cn || []).includes(n)));
  if (own.length < 6) own = found.chunk.filter((r) => r.c !== p.c);
  const related = own.slice(0, 12);
  register(related);

  const gallery = [p.im.z || p.im.p, ...(p.im.g || [])].filter(Boolean).slice(0, 4);
  const brand = (p.cn && p.cn[p.cn.length - 1]) || '';

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([
      { label: 'Home', href: '/' },
      ...(p.cn || []).slice(0, 3).map((n) => ({ label: n, href: '/search?q=' + encodeURIComponent(n) })),
      { label: p.n },
    ])}
    <div class="pdp">
      <div class="pdp-gallery">
        <div class="pdp-thumbs" id="thumbs">
          ${gallery
            .map(
              (g, i) => `<button class="${i === 0 ? 'on' : ''}" data-img="${esc(g)}"><img src="${esc(g)}" alt="" width="64" height="64" style="object-fit:contain" /></button>`
            )
            .join('')}
        </div>
        <div class="pdp-main-img"><img id="main-img" src="${esc(gallery[0])}" alt="${esc(p.n)}" /></div>
      </div>
      <div class="pdp-info">
        <div class="pdp-brand">${esc(brand)}</div>
        <h1>${esc(p.n)}</h1>
        ${p.rc ? `<div class="pdp-rate"><span class="stars">${stars(p.r)}</span> <b>${(p.r || 0).toFixed(1)}</b> <a href="#reviews" style="color:#003359;text-decoration:underline">${p.rc} reviews</a></div>` : `<div class="pdp-rate">No reviews yet — be the first to review</div>`}
        <div class="pdp-price">
          <span class="now">${money(p.pv)}</span>
          ${p.ov > p.pv ? `<span class="was">${money(p.ov)}</span><span style="color:#0a7d43;font-weight:700">Save ${money(p.ov - p.pv)}</span>` : ''}
        </div>
        ${(p.pm || []).length ? `<div class="pdp-promos">${p.pm.map((x) => `<div class="p">${esc(x.t)}${x.e ? ` · ends ${esc(x.e)}` : ''}</div>`).join('')}</div>` : ''}
        ${p.sl >= 0 && p.sl <= 15 ? `<div class="stock-meter" style="max-width:320px"><div class="bar"><i style="width:${Math.min(100, p.sl * 7)}%"></i></div><small>Hurry — only ${p.sl} left in stock</small></div>` : `<div style="color:#0a7d43;font-weight:700;font-size:13px;margin:6px 0 14px">✔ In stock · free delivery</div>`}
        <div class="pdp-buy">
          <div class="qty">
            <button type="button" data-act="dec" data-code="${esc(p.c)}" aria-label="Decrease quantity">−</button>
            <input id="pdp-qty" type="number" min="1" max="${p.mx || 99}" value="${cart.qtyOf(p.c) || 1}" aria-label="Quantity" />
            <button type="button" data-act="inc" data-code="${esc(p.c)}" aria-label="Increase quantity">+</button>
          </div>
          <button class="btn btn-primary" type="button" data-act="add" data-code="${esc(p.c)}" data-qty-from="pdp-qty">Add to cart</button>
          <button class="btn btn-ghost" type="button" data-act="fav" data-code="${esc(p.c)}">♥ Save</button>
        </div>
          <div class="pdp-facts">
          <div class="f"><b>SKU</b>${esc(p.c)}</div>
          ${p.un ? `<div class="f"><b>Unit</b>${esc(p.un)}</div>` : ''}
          ${p.wt ? `<div class="f"><b>Weight</b>${esc(p.wt)}</div>` : ''}
          <div class="f"><b>Delivery</b>${SHIPPING.pdpFact}</div>
          <div class="f"><b>Collection</b>Free · ready in 2 hours</div>
        </div>
        <div class="pdp-meta">
          <span>${esc((p.cn || []).join(' › '))}</span>
          <span>Sold by Pick n Pay Online · prices include VAT</span>
        </div>
      </div>

      <div class="pdp-sections">
        <div class="acc">
          <button type="button" data-acc>Description <span>▾</span></button>
          <div class="panel">
            <p>${esc(p.d || p.n + ' — available online at Pick n Pay with free delivery and Click & Collect.')}</p>
            <h4>Product information</h4>
            <p>SKU: ${esc(p.c)}${p.un ? ` · Unit: ${esc(p.un)}` : ''}${p.wt ? ` · Weight: ${esc(p.wt)}` : ''}</p>
            <h4>Categories</h4>
            <p>${(p.cn || []).map((n) => `<a href="/search?q=${encodeURIComponent(n)}" style="color:#003359;text-decoration:underline">${esc(n)}</a>`).join(' › ')}</p>
            <h4>Delivery &amp; returns</h4>
            <p>${SHIPPING.pdpLine} Same-day delivery where slots are available, or Click &amp; Collect in 2 hours — all free, no minimum spend. Not what you expected? Return it within 7 days — see our <a href="/terms/returns-policy" style="color:#003359;text-decoration:underline">Refunds and Returns policy</a> and the full <a href="${SHIPPING.policyUrl}" style="color:#003359;text-decoration:underline">Delivery &amp; Shipping Policy</a>.</p>
          </div>
        </div>

        <div class="acc">
          <button type="button" data-acc>Nutritional &amp; storage <span>▾</span></button>
          <div class="panel" hidden>
            <p>Store in a cool, dry place. Once opened, keep refrigerated and use within the recommended period shown on the pack.</p>
            <p>Nutritional information is printed on the packaging. For allergen advice, check the label before use.</p>
          </div>
        </div>

        <section class="reviews" id="reviews">
          <h2>Customer reviews</h2>
          ${
            p.rc
              ? `<div class="review-summary">
                   <div><div class="review-score">${(p.r || 0).toFixed(1)}</div><div class="stars">${stars(p.r)}</div><div style="font-size:12px;color:#767676">${p.rc} reviews</div></div>
                   <div class="review-bars">
                     ${[5, 4, 3, 2, 1]
                       .map((s) => {
                         const h = hash(p.c + 's' + s);
                         const pct = s === Math.round(p.r || 5) ? 55 + (h % 20) : 5 + (h % 14);
                         return `<div class="row"><span>${s}★</span><span class="track"><i style="width:${pct}%"></i></span><span>${pct}%</span></div>`;
                       })
                       .join('')}
                   </div>
                 </div>
                 ${reviewList
                   .map(
                     (r) => `<div class="review">
                       <div class="who"><b>${esc(r.name)}</b><span class="stars">${stars(r.rating)}</span><span>· ${esc(r.date)}</span><span class="verified">✔ Verified purchase</span></div>
                       <p>${esc(r.text)}</p>
                     </div>`
                   )
                   .join('')}`
              : `<p style="color:#767676">This product has no reviews yet. Ratings from Smart Shopper members appear here once available.</p>`
          }
        </section>
      </div>
    </div>

    <section class="carousel-block">
      <div class="carousel-head"><h2>We think you may like these</h2><a href="/c/${encodeURIComponent(found.slug)}">Shop now ›</a></div>
      <div class="grid">${related.slice(0, 6).map((r) => cardHTML(r)).join('')}</div>
    </section>
    <section class="carousel-block">
      <div class="carousel-head"><h2>Customers also bought these</h2><a href="/online-specials">Shop now ›</a></div>
      <div class="grid">${related.slice(6, 12).map((r) => cardHTML(r)).join('')}</div>
    </section>
  </main>`;

  const mount = () => {
    document.querySelectorAll('#thumbs button').forEach((b) =>
      b.addEventListener('click', () => {
        document.getElementById('main-img').src = b.dataset.img;
        document.querySelectorAll('#thumbs button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
      })
    );
    document.querySelectorAll('[data-acc]').forEach((b) =>
      b.addEventListener('click', () => {
        const panel = b.nextElementSibling;
        panel.hidden = !panel.hidden;
      })
    );
    const qty = document.getElementById('pdp-qty');
    qty?.addEventListener('change', () => {
      const v = Math.max(1, Math.min(Number(qty.max || 99), Number(qty.value || 1)));
      qty.value = v;
    });
  };
  return { html, cats, mount };
}

/* ================= search ================= */
export async function search(query) {
  const cats = await getCategories();
  const q = (query.get('q') || '').trim();
  const page = Number(query.get('page') || 1);
  const sort = query.get('sort') || 'relevance';
  const facet = query.get('cat') || '';

  const list = q ? await searchProducts(q, 400) : [];
  register(list);
  const withCat = facet ? list.filter((p) => p.slug === facet) : list;
  const sorted = sortList(withCat, sort);
  const { items, page: cur, total } = pageSlice(sorted, page, 48);

  const facets = {};
  for (const p of list) facets[p.slug] = (facets[p.slug] || 0) + 1;
  const makeHref = (n) => {
    const p = new URLSearchParams(query);
    p.set('page', n);
    return '/search?' + p.toString();
  };

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'Search results' }])}
    <div class="listing">
      <div class="filters">
        <h3>Departments</h3>
        <ul>
          <li><a class="${!facet ? 'on' : ''}" href="/search?${(() => { const p = new URLSearchParams(query); p.delete('cat'); return p.toString(); })()}">All departments <small>${list.length}</small></a></li>
          ${Object.entries(facets)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 14)
            .map(([slug, n]) => {
              const p = new URLSearchParams(query);
              p.set('cat', slug);
              p.delete('page');
              const label = cats.tops.find((t) => t.code === slug)?.name || slug;
              return `<li><a class="${facet === slug ? 'on' : ''}" href="/search?${p.toString()}">${esc(label)} <small>${n}</small></a></li>`;
            })
            .join('')}
        </ul>
      </div>
      <div>
        <div class="listing-head">
          <div>
            <h1>${q ? `Results for “${esc(q)}”` : 'Search'}</h1>
            <div class="meta">${list.length} product${list.length === 1 ? '' : 's'} found</div>
          </div>
          <div class="listing-tools">
            <select class="sort" id="sort">
              ${[
                ['relevance', 'Relevance'],
                ['price-asc', 'Price: low to high'],
                ['price-desc', 'Price: high to low'],
                ['rating', 'Customer rating'],
                ['name', 'Name A–Z'],
              ]
                .map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        ${items.length ? `<div class="grid">${items.map((p) => cardHTML(p)).join('')}</div>` : `<div class="empty">No products match “${esc(q)}”. Try “milk”, “chicken”, “bread” or “cola”.</div>`}
        ${pagerHTML(cur, total, makeHref)}
      </div>
    </div>
  </main>`;

  const mount = () => {
    document.getElementById('sort')?.addEventListener('change', (e) => {
      const p = new URLSearchParams(location.search);
      p.set('sort', e.target.value);
      p.delete('page');
      location.href = '/search?' + p.toString();
    });
  };
  return { html, cats, mount };
}

/* ================= specials ================= */
export async function specials(query) {
  const cats = await getCategories();
  const idx = await getSearchIndex();
  const rows = idx.filter((r) => r[8]);
  const page = Number(query.get('page') || 1);
  const sort = query.get('sort') || 'relevance';
  const list = rows.map((r) => ({
    c: r[0], n: r[1], slug: r[2], pv: r[3] / 100, ov: r[4] / 100,
    r: r[5], rc: r[6], im: { t: 'https://cdn-prd-02.pnp.co.za/sys-master/images/' + r[7] },
    pt: 'PROMOTION',
  }));
  register(list);
  const sorted = sortList(list, sort);
  const { items, page: cur, total } = pageSlice(sorted, page, 48);
  const makeHref = (n) => '/online-specials?page=' + n + '&sort=' + sort;

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'Specials' }])}
    <div class="listing-head" style="margin-top:10px">
      <div><h1>This week's specials</h1><div class="meta">${list.length} products on promotion</div></div>
      <div class="listing-tools">
        <select class="sort" id="sort">
          ${[['relevance','Relevance'],['price-asc','Price: low to high'],['price-desc','Price: high to low']]
            .map(([v,l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="grid" style="margin-bottom:24px">${items.map((p) => cardHTML(p)).join('')}</div>
    ${pagerHTML(cur, total, makeHref)}
  </main>`;

  const mount = () => {
    document.getElementById('sort')?.addEventListener('change', (e) => {
      location.href = '/online-specials?sort=' + e.target.value;
    });
  };
  return { html, cats, mount };
}

/* ================= cart ================= */
export async function cartPage() {
  const cats = await getCategories();
  const items = cart.all();
  register(items.map((i) => ({ c: i.code, n: i.name, pv: i.price, ov: i.old, im: { t: i.img }, mx: i.max })));
  const sub = cart.subtotal();
  const save = cart.savings();

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'Basket' }])}
    <h1 style="margin:14px 0 18px">Your basket ${items.length ? `(${cart.count()} ${cart.count() === 1 ? 'item' : 'items'})` : ''}</h1>
    ${
      items.length
        ? `<div class="cart-wrap">
            <div class="cart-list">
              ${items
                .map(
                  (i) => `
                <div class="cart-row" data-code="${esc(i.code)}">
                  <a href="/p/${encodeURIComponent(i.code)}"><img src="${esc(i.img)}" alt="${esc(i.name)}" loading="lazy" /></a>
                  <div class="ci-info">
                    <a class="nm" href="/p/${encodeURIComponent(i.code)}">${esc(i.name)}</a>
                    ${i.old > i.price ? `<div style="font-size:12px;color:#0a7d43;font-weight:700">Save ${money(i.old - i.price)} each</div>` : ''}
                    <button class="rm" type="button" data-act="remove" data-code="${esc(i.code)}">Remove</button>
                  </div>
                  <div class="qty">
                    <button type="button" data-act="dec" data-code="${esc(i.code)}">−</button>
                    <input type="number" value="${i.qty}" min="1" max="${i.max || 99}" data-act="setqty" data-code="${esc(i.code)}" />
                    <button type="button" data-act="inc" data-code="${esc(i.code)}">+</button>
                  </div>
                  <div class="pr ci-price">${money(i.price * i.qty)}</div>
                </div>`
                )
                .join('')}
            </div>
            <aside class="totals">
              <h2 style="font-size:18px">Order summary</h2>
              <dl>
                <div><dt>Subtotal</dt><dd>${money(sub)}</dd></div>
                <div><dt>Delivery</dt><dd class="free">${SHIPPING.feeLabel}</dd></div>
                ${save > 0 ? `<div><dt>Smart Shopper savings</dt><dd class="savev">−${money(save)}</dd></div>` : ''}
                <div class="grand"><dt>Total</dt><dd>${money(sub)}</dd></div>
              </dl>
              <a class="btn btn-primary" href="/checkout">Secure checkout →</a>
              <ul class="trust-list">
                <li>✅ Free delivery on every order — no minimum spend</li>
                <li>✅ Same-day delivery slots</li>
                <li>✅ Click &amp; Collect in 2 hours</li>
                <li><a href="${SHIPPING.policyUrl}" style="color:#003359;text-decoration:underline">Delivery &amp; Shipping Policy</a></li>
              </ul>
            </aside>
          </div>`
        : `<div class="empty" style="margin-bottom:60px">Your basket is empty. <a href="/" style="color:#003359;text-decoration:underline">Start shopping</a></div>`
    }
  </main>`;
  return { html, cats };
}

/* ================= login / register ================= */
export async function login() {
  const cats = await getCategories();
  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'Sign in' }])}
    <div class="auth-wrap">
      <section class="auth-panel">
        <h2>Sign in</h2>
        <div class="auth-tabs" role="tablist">
          <button class="on" data-tab="login" type="button">I have an account</button>
          <button data-tab="register" type="button">I'm new here</button>
        </div>
        <div id="msg-login" class="form-msg"></div>
        <form id="form-login">
          <label class="field"><span>Email address</span>
            <input id="li-email" type="email" autocomplete="email" placeholder="you@example.co.za" required />
          </label>
          <label class="field"><span>Password</span>
            <input id="li-pass" type="password" autocomplete="current-password" placeholder="••••••••" />
          </label>
          <button class="btn btn-primary" type="submit" style="width:100%">Sign in</button>
          <p class="form-note" style="margin-top:10px">Demo account: <b>thandi@example.co.za</b> / any password. Any email you enter will sign in too.</p>
        </form>

        <form id="form-register" hidden>
          <label class="field"><span>Full name</span><input id="rg-name" autocomplete="name" placeholder="Thandi Mokoena" required /></label>
          <label class="field"><span>Email address</span><input id="rg-email" type="email" autocomplete="email" placeholder="you@example.co.za" required /></label>
          <label class="field"><span>Mobile number</span><input id="rg-phone" type="tel" autocomplete="tel" placeholder="082 000 0000" /></label>
          <label class="field"><span>Create password</span><input id="rg-pass" type="password" autocomplete="new-password" placeholder="••••••••" /></label>
          <button class="btn btn-primary" type="submit" style="width:100%">Create account</button>
          <p class="form-note" style="margin-top:10px">By joining you agree to our <a href="/terms/ols-tncs" style="color:#003359;text-decoration:underline">Terms &amp; Conditions</a>.</p>
        </form>
      </section>
      <aside class="auth-panel">
        <h2>Why join Smart Shopper?</h2>
        <ul class="auth-perks">
          <li>💙 <div><b>Instant savings</b><br />Smart Shopper prices on thousands of products.</div></li>
          <li>🚚 <div><b>Free delivery</b><br />Free delivery on every order — no minimum spend, same-day slots included.</div></li>
          <li>🏬 <div><b>Click &amp; Collect</b><br />Ready in 2 hours at your nearest store.</div></li>
          <li>🧾 <div><b>Track your orders</b><br />Reorder in one tap from your order history.</div></li>
        </ul>
      </aside>
    </div>
  </main>`;

  const mount = () => {
    const msg = document.getElementById('msg-login');
    const setMsg = (ok, text) => {
      msg.className = 'form-msg ' + (ok ? 'ok' : 'err');
      msg.textContent = text;
    };
    document.querySelectorAll('.auth-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('.auth-tabs button').forEach((x) => x.classList.toggle('on', x === b));
        const isLogin = b.dataset.tab === 'login';
        document.getElementById('form-login').hidden = !isLogin;
        document.getElementById('form-register').hidden = isLogin;
        msg.className = 'form-msg';
        msg.textContent = '';
      })
    );
    document.getElementById('form-login').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('li-email').value;
      const pass = document.getElementById('li-pass').value;
      const r = auth.login(email, pass);
      if (!r.ok) return setMsg(false, r.message);
      setMsg(true, 'Login successful — welcome back, ' + r.user.name.split(' ')[0] + '!');
      toast('Login successful', true);
      setTimeout(() => (location.href = '/account'), 700);
    });
    document.getElementById('form-register').addEventListener('submit', (e) => {
      e.preventDefault();
      const r = auth.register({
        name: document.getElementById('rg-name').value,
        email: document.getElementById('rg-email').value,
        phone: document.getElementById('rg-phone').value,
        password: document.getElementById('rg-pass').value,
      });
      if (!r.ok) return setMsg(false, r.message);
      setMsg(true, 'Account created — you are signed in.');
      toast('Registration successful', true);
      setTimeout(() => (location.href = '/account'), 700);
    });
  };
  return { html, cats, mount };
}

/* ================= account ================= */
export async function account() {
  const cats = await getCategories();
  const user = auth.current();
  if (!user) {
    return { html: `<main id="main" class="container"><div class="empty" style="margin:40px 0">Please <a href="/login" style="color:#003359;text-decoration:underline">sign in</a> to view your account.</div></main>`, cats };
  }
  const orders = listOrders();
  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'My account' }])}
    <div class="account-wrap">
      <section class="account-card">
        <h2>Hello, ${esc(user.name)}</h2>
        <p style="margin:0 0 6px">${esc(user.email)}${user.phone ? ' · ' + esc(user.phone) : ''}</p>
        <p style="margin:0;color:#767676;font-size:13px">Smart Shopper member since ${esc(user.joined || '2019')}</p>
        <p style="margin-top:16px"><button class="btn btn-ghost" id="logout" type="button">Sign out</button></p>
      </section>
      <section class="account-card">
        <h2>Your orders</h2>
        ${
          orders.length
            ? orders
                .map(
                  (o) => `<div class="order-line">
                    <div><b>${esc(o.order_number)}</b><br /><small style="color:#767676">${esc(o.date)} · ${o.items} item${o.items === 1 ? '' : 's'}</small></div>
                    <div style="text-align:right"><b>${money(o.total / 100)}</b><br /><a href="/order/${encodeURIComponent(o.order_number)}" style="color:#003359;text-decoration:underline;font-size:13px">View</a></div>
                  </div>`
                )
                .join('')
            : '<p style="color:#767676">No orders yet. <a href="/" style="color:#003359;text-decoration:underline">Start shopping</a>.</p>'
        }
      </section>
      <section class="account-card">
        <h2>Delivery details</h2>
        <p style="color:#767676;font-size:14px">No saved addresses yet. Add one at checkout — free delivery, same-day slots and Click &amp; Collect are available on every order.</p>
      </section>
    </div>
  </main>`;
  const mount = () => {
    document.getElementById('logout')?.addEventListener('click', () => {
      auth.logout();
      location.href = '/';
    });
  };
  return { html, cats, mount };
}

/* ================= terms / content ================= */
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const tokensOf = (s) =>
  String(s)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && t !== 'and' && !/^\d+$/.test(t));

/** 原始站点里的 SEO 分类别名（/baby、/food-cupboard…）→ 我们的分类码 */
function aliasToCategory(alias, cats) {
  const want = tokensOf(alias);
  if (!want.length) return '';
  let best = null;
  for (const t of cats.tops || []) {
    const have = tokensOf(t.code);
    const score = want.filter((w) => have.includes(w)).length;
    if (score > 0 && (!best || score > best.score || (score === best.score && t.code.length < best.code.length))) {
      best = { score, code: t.code };
    }
  }
  if (!best) return '';
  const need = Math.min(2, want.length);
  return best.score >= need ? best.code : '';
}

/** 把原站正文里的内链改写到本站真实存在的路由，避免点进去 404 / 回首页 */
function rewriteContentLinks(html, cats, contentKeys) {
  const keep = /^\/(c|p|search|terms|cart|login|account|orders|online-specials|checkout)(\/|\?|$)/;
  return html.replace(/href="([^"]*)"/g, (all, href) => {
    if (!href || href.startsWith('#') || href.startsWith('//') || /^(https?|mailto|tel):/i.test(href)) return all;

    const [pathPart, queryPart] = href.split('?');
    const clean = '/' + pathPart.replace(/^\/+/, '').replace(/\/+$/, '');
    const withQuery = queryPart ? '?' + queryPart : '';
    if (clean === '/' || keep.test(clean)) return all;

    const prod = clean.match(/\/p\/([^/]+)$/);
    if (prod) return `href="/p/${prod[1]}${withQuery}"`;

    const single = clean.replace(/^\//, '');
    const key = slugify(single.replace(/\//g, '-'));
    if (contentKeys && contentKeys.has(key)) return `href="/terms/${key}"`;

    if (!single.includes('/')) {
      const cat = aliasToCategory(single, cats);
      if (cat) return `href="/c/${encodeURIComponent(cat)}"`;
    }
    const q = single.replace(/[/-]+/g, ' ').trim();
    return `href="/search?q=${encodeURIComponent(q)}"`;
  });
}

export async function terms(code) {
  const cats = await getCategories();
  const local = localPolicy(code);

  let title = '';
  let body = '';
  let notice = '';

  if (local) {
    title = local.title;
    body = local.html;
  } else {
    const content = await getContent().catch(() => []);
    const page = content.find((c) => c.code === code) || content[0];
    if (!page) {
      return { html: `<main id="main" class="container"><div class="empty" style="margin:40px 0">Page not found. <a href="/">Back to home</a></div></main>`, cats };
    }
    title = page.title;
    const safe = String(page.html || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on\w+="[^"]*"/gi, '');
    body = rewriteContentLinks(safe, cats, new Set(content.map((c) => c.code)));

    /* 抓来的历史文本里若有"配送费/最低消费"的表述，在本站口径下加一条置顶说明 */
    const plain = body.replace(/<[^>]+>/g, ' ');
    if (/delivery (fee|charge)|re-delivery fee|minimum (order|basket|spend)/i.test(plain)) {
      notice = `<div class="policy-notice">
        <strong>Delivery is free on every order at this store.</strong>
        No minimum spend, no delivery fee, no service fee.
        Any delivery charge or minimum-spend reference in the document below comes from the original
        Pick n Pay text for other services and does not apply to orders placed here —
        see our <a href="${SHIPPING.policyUrl}">Delivery &amp; Shipping Policy</a>.
      </div>`;
    }
  }

  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: title }])}
    <div class="content-wrap">
      <h1>${esc(title)}</h1>
      ${notice}
      ${body}
    </div>
  </main>`;
  return { html, cats };
}

/* ================= 404 ================= */export async function notFound(path) {
  const cats = await getCategories();
  const tops = (cats.tops || []).slice(0, 12);
  const html = `
  <main id="main" class="container">
    ${breadcrumbs([{ label: 'Home', href: '/' }, { label: 'Page not found' }])}
    <div class="content-wrap" style="text-align:center">
      <div style="font-size:64px;font-weight:800;color:#003359;line-height:1">404</div>
      <h1 style="margin-top:8px">We couldn't find that page</h1>
      <p style="color:#575757">The link <code>${esc(path)}</code> doesn't exist on this store. Try the search box, or jump straight into an aisle.</p>
      <form id="nf-search" style="display:flex;gap:8px;max-width:520px;margin:18px auto 8px">
        <input id="nf-q" type="search" placeholder="Search products or brands"
               style="flex:1;border:1px solid #cfcfcf;border-radius:24px;padding:12px 16px;font-size:15px" />
        <button class="btn btn-primary" type="submit">Search</button>
      </form>
      <div class="grid" style="margin-top:22px;text-align:left">
        ${tops
          .map(
            (t) => `<a class="card" href="/c/${encodeURIComponent(t.code)}" style="align-items:center;text-align:center;padding:16px 10px">
              <b style="font-size:14px;color:#2b2b2b">${esc(t.name)}</b>
              <small style="color:#767676;font-size:12px">${t.count} products</small>
            </a>`
          )
          .join('')}
      </div>
      <p style="margin-top:20px"><a href="/" style="color:#003359;text-decoration:underline">Back to home</a> · <a href="/terms/faqs" style="color:#003359;text-decoration:underline">FAQs</a></p>
    </div>
  </main>`;
  const mount = () => {
    document.getElementById('nf-search')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('nf-q').value.trim();
      if (q) location.href = '/search?q=' + encodeURIComponent(q);
    });
  };
  return { html, cats, mount };
}
