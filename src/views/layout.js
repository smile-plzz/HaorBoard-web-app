import { html, raw, jsonLd as jsonLdScript } from './html.js';

const SITE_NAME = 'HaorBoard';
const DEFAULT_DESCRIPTION = 'Find a houseboat on the haor wetlands of Sunamganj and contact its operator directly by phone or WhatsApp.';
const FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..600&family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@500;600&display=swap';

const NAV = [
  { key: 'boats', href: '/boats', label: 'Boats' },
  { key: 'how', href: '/how-it-works', label: 'How it works' },
  { key: 'owners', href: '/list-your-boat', label: 'List your boat' }
];

const current = on => (on ? raw(' aria-current="page"') : '');

function accountLink(user) {
  if (!user) return { href: '/login', label: 'Sign in' };
  return { href: user.role === 'admin' ? '/admin' : '/operator', label: 'Dashboard' };
}

const brand = isHome => html`<a class="brand" href="/"${current(isHome)}><img class="brand__mark" src="/img/favicon.svg" alt="" width="36" height="36">${SITE_NAME}</a>`;

function header(user, active) {
  const account = accountLink(user);
  return html`<header class="site-header"><div class="container site-header__bar">
${brand(active === 'home')}
<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" data-nav-toggle>Menu</button>
<nav class="site-nav" id="site-nav" aria-label="Main"><ul class="site-nav__list">
${NAV.map(item => html`<li><a class="site-nav__link" href="${item.href}"${current(active === item.key)}>${item.label}</a></li>`)}
<li><a class="btn btn--secondary btn--sm" href="${account.href}">${account.label}</a></li>
</ul></nav>
</div></header>`;
}

function footer(user) {
  const account = accountLink(user);
  return html`<footer class="site-footer">
<div class="site-footer__horizon" aria-hidden="true"></div>
<div class="container site-footer__inner">
<div>${brand(false)}<p>Houseboats on the haors of Sunamganj. You contact each boat operator directly and arrange everything with them.</p><p>Listing details come from operators. Confirm the price, date and safety arrangements with them before you travel.</p></div>
<nav aria-labelledby="footer-explore"><h2 class="site-footer__title" id="footer-explore">Explore</h2><ul>
<li><a href="/boats">Boats</a></li>
<li><a href="/how-it-works">How it works</a></li>
<li><a href="/list-your-boat">List your boat</a></li>
</ul></nav>
<nav aria-labelledby="footer-about"><h2 class="site-footer__title" id="footer-about">HaorBoard</h2><ul>
<li><a href="/about">About</a></li>
<li><a href="/privacy">Privacy</a></li>
<li><a href="${account.href}">${account.label}</a></li>
</ul></nav>
</div></footer>`;
}

// Social previews need absolute URLs; resolve a site-relative image against the canonical URL.
function absolute(url, base) {
  if (!url) return '';
  try { return new URL(url, base || undefined).href; } catch { return url; }
}

/**
 * Full HTML document. See docs/API.md for the signature and docs/DESIGN.md for usage.
 * `body` is placed inside <main id="main">, so pages do not add their own <main>.
 */
export function layout({ title, description, canonical, ogImage, jsonLd, noindex, body, styles = [], scripts = [], user, active } = {}) {
  const fullTitle = !title ? SITE_NAME : String(title).includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const summary = description || DEFAULT_DESCRIPTION;
  const image = absolute(ogImage, canonical);
  const content = html`${body}`;
  const ownsMain = /<main[\s>]/i.test(content.value);

  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title>
<meta name="description" content="${summary}">
${noindex ? raw('<meta name="robots" content="noindex, nofollow">') : ''}
${canonical ? html`<link rel="canonical" href="${canonical}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${title || SITE_NAME}">
<meta property="og:description" content="${summary}">
${canonical ? html`<meta property="og:url" content="${canonical}">` : ''}
${image ? html`<meta property="og:image" content="${image}">` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta name="theme-color" content="#072a33">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${['/css/tokens.css', '/css/base.css', '/css/components.css', ...styles].map(href => html`<link rel="stylesheet" href="${href}">
`)}${jsonLd ? jsonLdScript(jsonLd) : ''}
<script type="module" src="/js/ui.js"></script>
${scripts.filter(src => src !== '/js/ui.js').map(src => html`<script type="module" src="${src}"></script>
`)}</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
${header(user, active)}
${ownsMain
    ? html`<div class="site-main" id="main" tabindex="-1">${content}</div>`
    : html`<main class="site-main" id="main" tabindex="-1">${content}</main>`}
${footer(user)}
<div class="toast-region" role="status" aria-live="polite"></div>
</body>
</html>`;
}
