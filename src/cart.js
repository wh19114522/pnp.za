const KEY = 'pnp.cart.v1';
const listeners = new Set();

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

let items = read();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
  listeners.forEach((fn) => fn(items));
  document.dispatchEvent(new CustomEvent('cart:change', { detail: items }));
}

export const cart = {
  all: () => items.slice(),
  count: () => items.reduce((a, i) => a + i.qty, 0),
  subtotal: () => items.reduce((a, i) => a + i.price * i.qty, 0),
  savings: () => items.reduce((a, i) => a + Math.max(0, (i.old - i.price) || 0) * i.qty, 0),
  qtyOf(code) {
    const it = items.find((i) => i.code === code);
    return it ? it.qty : 0;
  },
  add(product, qty = 1, slug = '') {
    const max = product.mx && product.mx > 0 ? product.mx : 99;
    const found = items.find((i) => i.code === product.c);
    if (found) {
      found.qty = Math.min(max, found.qty + qty);
    } else {
      items.push({
        code: product.c,
        slug,
        name: product.n,
        price: product.pv,
        old: product.ov || 0,
        img: (product.im && (product.im.t || product.im.p)) || '',
        max,
        qty: Math.min(max, Math.max(1, qty)),
      });
    }
    persist();
    return cart.count();
  },
  setQty(code, qty) {
    const it = items.find((i) => i.code === code);
    if (!it) return;
    const n = Math.max(0, Math.min(it.max || 99, Math.round(qty || 0)));
    if (n === 0) items = items.filter((i) => i.code !== code);
    else it.qty = n;
    persist();
  },
  remove(code) {
    items = items.filter((i) => i.code !== code);
    persist();
  },
  clear() {
    items = [];
    persist();
  },
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
