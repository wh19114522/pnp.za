import { getCategories } from './data.js';
import { headerHTML, footerHTML, toast, wireHeader } from './ui.js';
import { cart } from './cart.js';
import { auth } from './auth.js';
import * as pages from './pages.js';
import { registry } from './pages.js';
import { orderPage } from './orderView.js';
import { track, loadPixelOnce } from './fb.js';
import { money, effPrice } from './utils.js';

const app = document.getElementById('app');
let cats = { tops: [] };

/* ---------------- router ---------------- */
function parseRoute() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(location.search);

  if (path === '/' ) return { name: 'home' };
  if (path === '/search') return { name: 'search', query };
  if (path === '/online-specials' || path === '/specials') return { name: 'specials', query };
  if (path === '/cart') return { name: 'cart' };
  if (path === '/login') return { name: 'login' };
  if (path === '/account') return { name: 'account' };
  const c = path.match(/^\/c\/([^/]+)$/);
  if (c) return { name: 'category', code: decodeURIComponent(c[1]), query };
  const o = path.match(/^\/order\/([^/]+)$/);
  if (o) return { name: 'order', num: decodeURIComponent(o[1]) };
  const p = path.match(/^(?:\/.*?)?\/p\/([^/]+)$/);
  if (p) return { name: 'product', code: decodeURIComponent(p[1]), query };
  const t = path.match(/^\/terms\/([^/]+)$/);
  if (t) return { name: 'terms', code: decodeURIComponent(t[1]) };
  const b = path.match(/^\/b\/(.+)$/);
  if (b) return { name: 'brand', brand: decodeURIComponent(b[1]) };
  return { name: 'notfound' };
}

async function render() {
  const route = parseRoute();
  let page;
  try {
    if (route.name === 'home') page = await pages.home();
    else if (route.name === 'category') page = await pages.category(route.code, route.query);
    else if (route.name === 'product') page = await pages.product(route.code, route.query);
    else if (route.name === 'search') page = await pages.search(route.query);
    else if (route.name === 'specials') page = await pages.specials(route.query || new URLSearchParams());
    else if (route.name === 'cart') page = await pages.cartPage();
    else if (route.name === 'login') page = await pages.login();
    else if (route.name === 'account') page = await pages.account();
    else if (route.name === 'terms') page = await pages.terms(route.code);
    else if (route.name === 'notfound') page = await pages.notFound(decodeURI(location.pathname) + location.search);
    else if (route.name === 'order') page = { html: orderPage(route.num) };
    else if (route.name === 'brand') page = await pages.search(new URLSearchParams({ brand: route.brand }));
  } catch (err) {
    console.error(err);
    page = { html: `<main id="main" class="container"><div class="empty" style="margin:40px 0">Something went wrong loading this page. <a href="/">Back to home</a></div></main>` };
  }

  app.innerHTML = `${headerHTML(cats, location.pathname)}<div id="view">${page.html || ''}</div>${footerHTML()}`;
  wireHeader();
  if (page.mount) page.mount();
  initAccordions();
  initCarousels();
  initHero();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

  if (route.name === 'product' && registry.has(route.code)) {
    const p = registry.get(route.code);
    track('ViewContent', {
      content_ids: [p.c],
      content_name: p.n,
      content_type: 'product',
      value: Number(p.pv || 0),
      currency: 'ZAR',
    });
  }
  if (route.name === 'search' && route.query.get('q')) {
    track('Search', { search_string: route.query.get('q') });
  }
}

/* ---------------- global interaction ---------------- */
document.addEventListener('click', (e) => {
  const pageBtn = e.target.closest('[data-page][data-href]');
  if (pageBtn) {
    location.href = pageBtn.dataset.href;
    return;
  }

  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const code = btn.dataset.code;
  if (!act || !code) return;

  const product = registry.get(code) || { c: code, n: 'Item', pv: 0, mx: 99 };

  if (act === 'add') {
    let qty = 1;
    if (btn.dataset.qtyFrom) {
      const input = document.getElementById(btn.dataset.qtyFrom);
      qty = Math.max(1, Number(input?.value || 1));
    }
    const payPrice = effPrice(product);
    cart.add({ ...product, pv: payPrice }, qty, product.slug || '');
    toast('Added to basket · ' + (product.n || '').slice(0, 32), true);
    track('AddToCart', {
      content_ids: [code],
      content_name: product.n,
      content_type: 'product',
      value: payPrice * qty,
      currency: 'ZAR',
    });
    // 局部刷新卡片/按钮状态
    refreshCard(code);
    return;
  }

  if (act === 'inc' || act === 'dec') {
    const cur = cart.qtyOf(code) || Number(document.getElementById('pdp-qty')?.value || 0) || 0;
    const next = act === 'inc' ? cur + 1 : cur - 1;
    if (act === 'dec' && cur <= 1 && document.getElementById('pdp-qty')) {
      document.getElementById('pdp-qty').value = 1;
      return;
    }
    if (location.pathname === '/cart') {
      cart.setQty(code, next);
      render();
    } else if (cart.qtyOf(code)) {
      cart.setQty(code, next);
      refreshCard(code);
    } else {
      const input = document.getElementById('pdp-qty');
      if (input) input.value = Math.max(1, next);
    }
    return;
  }

  if (act === 'remove') {
    cart.remove(code);
    render();
    return;
  }

  if (act === 'fav') {
    toast('Saved to your favourites', true);
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-act="setqty"]');
  if (!el) return;
  cart.setQty(el.dataset.code, Number(el.value || 1));
  if (location.pathname === '/cart') render();
  else refreshCard(el.dataset.code);
});

function refreshCard(code) {
  document.querySelectorAll(`[data-code="${CSS.escape(code)}"]`).forEach((card) => {
    const qty = cart.qtyOf(code);
    const holder = card.querySelector('.card-add, .card-qty');
    if (!holder) return;
    if (qty) {
      holder.outerHTML = `<div class="card-qty"><button type="button" data-act="dec" data-code="${code}" aria-label="Decrease">−</button><span>${qty}</span><button type="button" data-act="inc" data-code="${code}" aria-label="Increase">+</button></div>`;
    } else {
      holder.outerHTML = `<button class="card-add" type="button" data-act="add" data-code="${code}">Add to cart</button>`;
    }
  });
  const badge = document.getElementById('cart-count');
  if (badge) badge.textContent = cart.count();
}

/* ---------------- widgets ---------------- */
function initAccordions() {
  document.querySelectorAll('.acc > button').forEach((b) => {
    if (b.__wired) return;
    b.__wired = true;
    b.addEventListener('click', () => {
      const panel = b.nextElementSibling;
      if (panel) panel.hidden = !panel.hidden;
    });
  });
}

function initCarousels() {
  document.querySelectorAll('.carousel').forEach((car) => {
    const track = car.querySelector('.carousel-track');
    car.querySelectorAll('.carousel-nav').forEach((b) => {
      if (b.__wired) return;
      b.__wired = true;
      b.addEventListener('click', () => {
        const step = track.firstElementChild ? track.firstElementChild.getBoundingClientRect().width + 14 : 220;
        track.scrollBy({ left: step * 2 * Number(b.dataset.dir), behavior: 'smooth' });
      });
    });
  });
}

function initHero() {
  const slides = document.querySelectorAll('.hero-slide');
  if (slides.length < 2) return;
  const dots = document.querySelectorAll('.hero-dot');
  const counter = document.getElementById('hero-count');
  let i = 0;
  const show = (n) => {
    i = (n + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle('on', k === i));
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    if (counter) counter.textContent = i + 1 + ' / ' + slides.length;
  };
  clearInterval(window.__heroTimer);
  window.__heroTimer = setInterval(() => show(i + 1), 6000);
  dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
}

/* ---------------- entry popup (1h countdown) ---------------- */
const POPUP_KEY = 'pnp.popup.v1';

function maybePopup() {
  let state = null;
  try { state = JSON.parse(localStorage.getItem(POPUP_KEY) || 'null'); } catch {}
  const now = Date.now();
  if (state && state.dismissedAt && now - state.dismissedAt < 12 * 3600 * 1000) return;
  if (state && state.endsAt && state.endsAt < now && state.dismissedAt) return;

  const endsAt = state && state.endsAt && state.endsAt > now ? state.endsAt : now + 3600 * 1000;
  try { localStorage.setItem(POPUP_KEY, JSON.stringify({ endsAt, dismissedAt: state?.dismissedAt || 0 })); } catch {}

  const root = document.getElementById('popup-root');
  root.innerHTML = `
    <div class="popup-backdrop" id="popup-bd">
      <div class="popup" role="dialog" aria-modal="true" aria-label="Welcome offer">
        <button class="popup-close" id="popup-close" aria-label="Close">✕</button>
        <div class="popup-art">
          <span class="kicker" style="background:#ffe000;color:#111;font-weight:800;font-size:11px;letter-spacing:.08em;text-transform:uppercase;padding:5px 12px;border-radius:999px;width:fit-content">Online exclusive</span>
          <div class="big">FREE delivery<br />+ same-day slots</div>
          <div class="small">No minimum spend — every order is delivered free. Click &amp; Collect in 2 hours at your nearest Pick n Pay.</div>
          <div style="font-size:13px;color:#cfe6f7">Offer ends in</div>
          <div class="countdown" id="cd">
            <div class="cell"><b data-u="h">01</b><small>hrs</small></div>
            <div class="cell"><b data-u="m">00</b><small>min</small></div>
            <div class="cell"><b data-u="s">00</b><small>sec</small></div>
          </div>
        </div>
        <div class="popup-body">
          <h2>Get your groceries today</h2>
          <ul>
            <li><b>Free delivery</b> on every order</li>
            <li><b>Same-day delivery</b> if you order before 12:00</li>
            <li><b>Click &amp; Collect</b> ready in 2 hours</li>
            <li>Smart Shopper savings across all aisles</li>
          </ul>
          <a class="btn btn-primary" href="/online-specials" id="popup-cta">Shop the deals →</a>
          <p class="form-note" style="margin:0">26 000+ products at Pick n Pay prices.</p>
        </div>
      </div>
    </div>`;

  const close = () => {
    const s = { endsAt, dismissedAt: Date.now() };
    try { localStorage.setItem(POPUP_KEY, JSON.stringify(s)); } catch {}
    root.innerHTML = '';
    clearInterval(timer);
  };
  const timer = setInterval(() => {
    const left = Math.max(0, endsAt - Date.now());
    const h = Math.floor(left / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    const s = Math.floor((left % 60000) / 1000);
    const set = (u, v) => {
      const el = root.querySelector(`[data-u="${u}"]`);
      if (el) el.textContent = String(v).padStart(2, '0');
    };
    set('h', h); set('m', m); set('s', s);
    if (left <= 0) close();
  }, 1000);

  root.querySelector('#popup-close').addEventListener('click', close);
  root.querySelector('#popup-bd').addEventListener('click', (e) => {
    if (e.target.id === 'popup-bd') close();
  });
  root.querySelector('#popup-cta').addEventListener('click', close);
}

/* ---------------- boot ---------------- */
async function boot() {
  loadPixelOnce();
  try {
    cats = await getCategories();
  } catch (e) {
    console.error('categories failed', e);
  }
  await render();

  document.addEventListener('auth:change', () => {
    if (location.pathname.startsWith('/login')) return; // 登录页自己显示成功提示，不重绘
    render();
  });
  window.addEventListener('popstate', () => render());
  setTimeout(maybePopup, 1500);
}

boot();

/* SPA 内部链接拦截：同源且非静态资源时用 pushState */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a) return;
  if (a.target === '_blank' || a.hasAttribute('download')) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = a.getAttribute('href') || '';
  if (!href.startsWith('/') || href.startsWith('//')) return;
  if (/^\/(bp|api|data|media|assets|src)\//.test(href)) return;
  if (/\.(json|svg|png|jpe?g|webp|css|js|html)$/i.test(href.split('?')[0])) return;
  if (href.startsWith('/checkout')) return; // 独立页（带 connector，必须整页加载）
  e.preventDefault();
  history.pushState({}, '', href);
  render();
});
