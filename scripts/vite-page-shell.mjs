const pages = {
  '/privacy.html': 'privacy',
  '/terms.html': 'terms',
  '/data-deletion.html': 'data-deletion',
  '/changelog.html': 'changelog'
};

const headerMarker = '<!-- vivu:page-header -->';
const footerMarker = '<!-- vivu:page-footer -->';

const navigationItems = [
  ['home', './', 'Bản đồ'],
  ['changelog', './changelog.html', 'Nhật ký'],
  ['privacy', './privacy.html', 'Quyền riêng tư'],
  ['terms', './terms.html', 'Điều khoản']
];

function currentAttribute(page, itemPage) {
  return page === itemPage ? ' aria-current="page"' : '';
}

export function renderPageHeader(page) {
  const links = navigationItems
    .map(([itemPage, href, label]) => (
      `<a href="${href}"${currentAttribute(page, itemPage)}>${label}</a>`
    ))
    .join('\n        ');

  return `<header class="site-header">
      <a class="site-brand" href="./" aria-label="Về bản đồ Vi Vu Làng Sen">
        <img src="./lotus.svg" width="34" height="34" alt="">
        <span>Vi Vu <i>·</i> Làng Sen</span>
      </a>
      <nav class="site-nav" aria-label="Điều hướng chính">
        ${links}
      </nav>
    </header>`;
}

export function renderPageFooter(page, version) {
  const links = [
    ...navigationItems,
    ['data-deletion', './data-deletion.html', 'Xóa dữ liệu']
  ]
    .map(([itemPage, href, label]) => (
      `<a href="${href}"${currentAttribute(page, itemPage)}>${label}</a>`
    ))
    .join('\n          ');

  return `<footer class="site-footer">
      <div class="site-footer-inner">
        <div class="site-footer-brand">
          <strong>Vi Vu · Làng Sen</strong>
          <span>Tham quan nhẹ nhàng, đi đúng đường nhé.</span>
        </div>
        <nav class="site-footer-nav" aria-label="Liên kết chân trang">
          ${links}
        </nav>
        <p class="site-footer-meta">Phiên bản <span data-app-version>${version}</span></p>
      </div>
    </footer>`;
}

export function transformPageShellHtml(html, pathname, version) {
  const cleanPath = new URL(pathname, 'https://vivu.local').pathname;
  const page = pages[cleanPath];
  if (!page) return html;

  if (!html.includes(headerMarker) || !html.includes(footerMarker)) {
    throw new Error(`Thiếu marker layout dùng chung trong ${cleanPath}.`);
  }

  return html
    .replace(headerMarker, renderPageHeader(page))
    .replace(footerMarker, renderPageFooter(page, version));
}

export function pageShellPlugin(version) {
  return {
    name: 'vivu-page-shell',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        return transformPageShellHtml(html, context.path, version);
      }
    }
  };
}
