# Storefront — 1:1 电商站复刻（本地快照）

纯静态站（Vite 构建）+ Cloudflare Pages Functions，结账页按 `建站结账页契约.md` 接管。

- 商品数据：26 413 个唯一 SKU / 29 879 条分类记录（24 个顶层分类，抓取自上游公开 OCC 接口）
- 图片：**同源代理** `/img/<host>/<path>`（浏览器不直连任何第三方 CDN，见「安全与隐私」）
- 结账：`/checkout` 由 `public/bp/` connector 接管卡片输入与验证弹层
- 像素：`src/fb.js`，Pixel ID 占位符 `__FB_PIXEL_ID__`，替换即生效

## 目录

```
index.html            首页/分类/商品/搜索/购物车/登录/账号/条款（SPA 壳）
checkout.html         /checkout（契约结账页，独立 HTML）
order.html            /order/<单号> 成功页
src/                  app / pages / ui / data / cart / auth / fb / checkout / order / utils + styles.css
public/bp/            connector 包（原样，不修改其配置）
public/data/          categories / p/*.json / home / search-index / content / p-map / related / hero / brands
public/_headers       CSP / Referrer-Policy / 缓存等响应头
public/_redirects     已移除（SPA 兜底在 functions/[[path]].js）
functions/            api/* 业务接口、img/* 图片同源代理、[[path]] SPA 兜底
scripts/              crawl.mjs（采集）、post.mjs、compact.mjs、crawl-brands.mjs、serve.mjs（本地预览）
```

## 仓库与部署

| 项 | 值 |
|---|---|
| 远端仓库 | `https://github.com/wh19114522/pnp.za`（分支 `main`） |
| Cloudflare Pages 项目 | `pnp-co-za-412`（域名 `https://pnp-co-za-412.pages.dev`） |
| Build command | `npm run build` |
| Output directory | `dist` |
| 环境变量 | `NODE_VERSION=22` |
| Functions | 仓库根 `functions/`（`/api/*`、`/img/*`、SPA 兜底） |

> 换仓库后需在 Pages → Settings → Build & deployments 重新连接 `wh19114522/pnp.za`（GitHub App 需授权该账号），
> 项目名不变则 `pnp-co-za-412.pages.dev` 域名不变。

`/checkout` 由 `functions/checkout.js` 返回 200（无 Location），CSP 见 `public/_headers`。

## 像素

1. 打开 `src/fb.js`，把 `export const FB_PIXEL_ID = '__FB_PIXEL_ID__'` 换成真实数字 ID。
2. 事件：全站 `PageView`、商品页 `ViewContent`、加购 `AddToCart`、结账页 `InitiateCheckout`、
   **验证弹层弹起时 `Purchase`**（监听 connector 的 `bp:modal-open`，用 `order_number` 去重）。
3. CSP 已放行 `https://connect.facebook.net`（script）与 `https://www.facebook.com`（connect）。

## 数据重跑

```bash
npm run crawl     # 抓分类树 + 全量商品 + 首页轮播(banner 图) + 条款正文
npm run post:crawl   # 生成 p-map.json / related.json
node scripts/crawl-brands.mjs   # 品牌映射（分类 Brand facet → 按品牌拉商品码，输出 brands.json）
node scripts/compact.mjs   # 瘦身：去 CDN 前缀、截断描述、写入品牌字段 + 重建 search-index
```

`brands.json` 缺失时品牌相关功能自动降级（搜索页不显示 Brand 分组、PDP 品牌名等接口返回再补）。

## 搜索页（对齐原站）

`Results for "q" (N)` · `Filter by`（Department / Price / Offers / Brand）· `Sort by: Best Match`，
筛选全部走 URL：`?cat=…` `?price=…` `?promo=1` `?brand=…`。品牌页 `/b/<BRAND>` 复用同一列表。

## 本地预览

```bash
npm run build
node scripts/serve.mjs 4173    # 模拟 Pages 的 _redirects / _headers / /api
```

## 配送口径（全站免运）

唯一来源：`src/shipping.js`（`SHIPPING` / `DELIVERY_METHODS`）。

- 全站免运、**无最低消费、无配送费/服务费/小额附加费**；标准、当日达、Click & Collect 全部 R0.00。
- 页面落点：顶部通栏、头部配送框、首页三张 banner、商品详情页 `Delivery` 事实行与"Delivery & returns"段、
  购物车合计、结账页三种配送方式与汇总栏、订单成功页、登录权益、进站弹窗。
- 运输政策：`/terms/delivery-policy`（本站自有页，`src/policies.js`），已进页脚与结账页页脚。
- 抓取来的历史条款（T&C / asap! / Money / Smart Shopper / Returns / FAQ）若提到配送费或最低消费，
  渲染时自动置顶一条说明并把链接指向该政策页，避免与原站旧文本冲突。

## 安全与隐私（盗链 / Referer）

- `public/_headers`：`Referrer-Policy: no-referrer`（跨域、含点击跳转、脚本/图片请求都不再发送 Referer）。
- 所有第三方图片改走同源代理 `GET /img/<host>/<path>`（`functions/img/[[path]].js`，白名单三台上游主机，
  边缘缓存 7 天）。浏览器只请求本站，第三方 CDN 日志里看不到本站域名。
- 渲染层：`src/utils.js` 的 `CDN`/`proxify()` 统一改写；卡片、详情页、条款页、购物车、结账摘要的 `<img>` 都带
  `referrerpolicy="no-referrer"` 兜底；CSP `img-src 'self' data:` 已禁止外域图片。
- 无 `<link rel="preconnect">`、无外链 CSS/字体（Open Sans 自托管）、无 `og:image`。
- 仅存的外部依赖是 Meta 像素（`connect.facebook.net`），为满足广告回传需求保留；`no-referrer` 下不发送本站域名。
- 页脚社媒链接为点击跳转，已加 `rel="noreferrer noopener"`。

## 媒体存储（Cloudflare R2）

所有商品图／banner／条款图标都存放在 R2 桶 `za-pop`，浏览器仍然请求本站 `/img/<host>/<path>`：

| 环节 | 实现 |
|---|---|
| 上传 | `scripts/media-sync.mjs`（`manifest` 生成清单 → `run` 下载原站图并 PUT 到 R2，断点续跑） |
| 凭证 | 环境变量 `R2_ENDPOINT` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`，或本地 `.scratch/r2.env.json`（**不入库**） |
| 读取 | `functions/img/[[path]].js`：先读 R2 绑定 `MEDIA`，未命中再回源并**写穿**进 R2 |
| 绑定 | Pages → Settings → **Functions → R2 bucket bindings**：变量名 `MEDIA`，桶 `za-pop` |

```bash
node scripts/media-sync.mjs manifest     # 从 public/data 收集 2.6 万条 key
node scripts/media-sync.mjs run          # 下载 + 上传（可反复跑，已传的自动跳过）
node scripts/r2.mjs ls "" 20             # 桶内对象
node scripts/r2.mjs head "<key>"         # 单对象检查（含 content-type）
```

桶不需要开公共访问（保持私有），所有读取都走 `/img/*` Function。

## 404 体检

```bash
node scripts/check404.mjs http://127.0.0.1:4173      # 本地
node scripts/check404.mjs https://你的域名            # 线上（部署后跑这个）
```

覆盖：数据文件、24 个分类 chunk、16 个条款页、路由、HTML 引用的 JS/CSS、
CDN 商品主图抽样（约 260 张）、条款页图片、`p-map` 对 home/related/search-index 的覆盖。

## 路由与兜底（重要）

**不要**在 `_redirects` 里写 `/*  /index.html  200`：在 Cloudflare Pages 上它会把
`/bp/*`、`/data/*`、`/assets/*` 一起改写成 HTML，connector 和商品数据会全线失效。

**也不要**把 200 重写的目标写成 `*.html`：Pages 会把 `/x.html` 308 到 `/x`，
重写目标又是 `.html` 时就成了无限重定向（Firefox：「此页面不能正确地重定向」）。

现在的形态：

| 路径 | 实现 |
|---|---|
| `/checkout` | `checkout/index.html`（目录形式）+ `functions/checkout.js` 直接返回 200、无 `Location`（契约 §9-1） |
| `/checkout/` | 同上，目录索引 200 |
| `/order/<单号>` | SPA 路由（不再有 `order.html`） |
| 其它页面路由 | `functions/[[path]].js`：先 `next()` 走静态资源，页面类路径 404 才回 `index.html`（200、URL 不变、沿用 `_headers` 的 CSP） |
| 不存在的路径 | 同上 → 前端渲染 404 视图（`/no-such-page` 可见） |

## 契约自检（本地已过）

- `curl -I /checkout` → 200，无 Location，CSP 的 `frame-src` 含面板域名（见 `public/_headers`）
- `#bp-card-number / #bp-card-expiry / #bp-card-cvc` 都是普通 `input type="text"`
- `window.__BP_CART__` 原地 mutate，`total` 为整数分，`total_amount === #bp-total` 文本
- `#bp-error` 常驻、`#bp-submit` 不加 `disabled`、页面无 `<base>`、无 Service Worker
- `/api/checkout` 永远 200 + JSON，单号原样复用，幂等
