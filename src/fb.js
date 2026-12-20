/* Meta Pixel — 标准事件封装。ID 到手后只需替换 FB_PIXEL_ID。 */
export const FB_PIXEL_ID = '__FB_PIXEL_ID__';

let ready = false;
const queue = [];

function loadPixel() {
  if (ready) return;
  ready = true;
  /* eslint-disable */
  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v;
    s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

  if (FB_PIXEL_ID && !String(FB_PIXEL_ID).startsWith('__')) {
    window.fbq('init', FB_PIXEL_ID);
    window.fbq('track', 'PageView');
  } else {
    // 没有像素 ID 前不 init，避免控制台出现 Invalid PixelID
    if (window.__PNP_DEBUG_FB__) console.warn('[fb] pixel id not configured yet');
  }
  while (queue.length) window.fbq(...queue.shift());
  /* eslint-enable */
}

export function loadPixelOnce() {
  loadPixel();
}

export function track(event, params) {
  loadPixel();
  const payload = params ? { ...params } : undefined;
  if (window.fbq) window.fbq('track', event, payload);
  else queue.push(['track', event, payload]);
  if (window.__PNP_DEBUG_FB__) console.log('[fb]', event, payload);
}

export function trackCustom(event, params) {
  loadPixel();
  if (window.fbq) window.fbq('trackCustom', event, params || {});
}

export function money(amount) {
  return Number(amount || 0).toFixed(2);
}
