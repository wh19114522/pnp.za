/**
 * 商品详情代取 + 归一化（Pages Function 与本地预览共用）
 * 注意：以 _ 开头的文件不会被 Cloudflare Pages 当作路由。
 */
const UPSTREAM = 'https://www.pnp.co.za/pnphybris/v2/pnp-spa/products/';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36';

export function normalizeProduct(p) {
  const info =
    p?.productDetailsDisplayInfoResponse?.productDetailDisplayInfos?.[0]?.displayInfoFields || [];

  const fields = info
    .map((f) => ({
      name: f.name,
      type: f.displayType,
      values: (f.values || []).map((v) => v.value).filter(Boolean),
    }))
    .filter((f) => f.values.length);

  const nutrition = [];
  let servingSize = '';
  for (const c of p?.classifications || []) {
    if (!String(c.code || '').startsWith('Silo/nutrition_info/')) continue;
    const pick = (k) => {
      const f = (c.features || []).find((x) => x.name === k);
      const v = f && f.featureValues && f.featureValues[0];
      return (v && v.value) || '';
    };
    const per100 = pick('per_100');
    const perServing = pick('per_serving');
    const serving = pick('serving_size');
    if (!per100 && !perServing) continue;
    if (!servingSize && serving) servingSize = serving;
    nutrition.push({ name: c.name, per100, perServing });
  }

  return {
    ok: true,
    code: p.code,
    name: p.name,
    brand: (p.brand && (p.brand.name || String(p.brand))) || (p.baseProduct && p.baseProduct.brand) || '',
    breadcrumb: (p.categories || []).map((c) => ({ code: c.code, name: c.name })),
    fields,
    nutrition,
    servingSize,
    images: galleryImages(p),
    promotions: (p.potentialPromotions || []).map((x) => ({
      text: x.promotionTextMessage || '',
      type: x.promotionDisplayType || '',
      start: x.startDate || '',
      end: x.endDate || '',
    })),
  };
}

/** 图集：与 PDP 一致（主图 + 附加图，取大图尺寸，去重） */
function galleryImages(p) {
  const all = (p.images || []).filter((i) => /PRIMARY|GALLERY/i.test(i.imageType || ''));
  const byType = new Map();
  for (const i of all) {
    const key = i.imageType === 'PRIMARY' ? 'P0' : 'G' + (i.galleryIndex != null ? i.galleryIndex : i.url);
    const prev = byType.get(key);
    const rank = (u) => (/zoom|_515Wx515H|_800Wx800H/i.test(u) ? 3 : /product|_400Wx400H/i.test(u) ? 2 : 1);
    if (!prev || rank(i.url) > rank(prev)) byType.set(key, i.url);
  }
  return [...new Set([...byType.values()])];
}

export async function fetchProduct(code) {
  const target = `${UPSTREAM}${encodeURIComponent(code)}?fields=FULL&storeCode=WC21&lang=en&curr=ZAR`;
  const r = await fetch(target, {
    headers: { Accept: 'application/json', 'User-Agent': UA, 'Accept-Language': 'en-ZA,en;q=0.9' },
    cf: { cacheTtl: 3600, cacheEverything: true },
  });
  if (!r.ok) throw new Error('upstream_' + r.status);
  return normalizeProduct(await r.json());
}
