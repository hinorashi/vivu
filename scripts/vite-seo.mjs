import { readFileSync } from 'node:fs';

export const DEFAULT_SITE_URL = 'https://hinorashi.github.io/vivu/';

const appIcon = readFileSync(
  new URL('../assets/app-icon-1024.png', import.meta.url)
);

const pages = new Map([
  ['/index.html', {
    path: '',
    title: 'Vi Vu Làng Sen 3D | Tham quan Khu di tích Kim Liên',
    description: 'Tham quan 3D Khu di tích Kim Liên, Làng Sen: xem toàn cảnh, đi bộ, bay, khám phá địa điểm và nguồn đối chiếu ngay trên bản đồ.',
    schema: true
  }],
  ['/changelog.html', {
    path: 'changelog.html',
    title: 'Nhật ký thay đổi | Vi Vu Làng Sen',
    description: 'Theo dõi các tính năng, cải tiến và lỗi đã được sửa trong Vi Vu Làng Sen — trải nghiệm tham quan 3D cộng đồng.',
    schema: false
  }],
  ['/privacy.html', {
    path: 'privacy.html',
    title: 'Chính sách quyền riêng tư | Vi Vu Làng Sen',
    description: 'Tìm hiểu cách Vi Vu Làng Sen xử lý tài khoản, góp ý, trò chuyện, thống kê truy cập và quyền kiểm soát dữ liệu người dùng.',
    schema: false
  }],
  ['/terms.html', {
    path: 'terms.html',
    title: 'Điều khoản sử dụng | Vi Vu Làng Sen',
    description: 'Điều khoản sử dụng Vi Vu Làng Sen, bản đồ 3D tham quan và đóng góp thông tin về Khu di tích Kim Liên.',
    schema: false
  }],
  ['/data-deletion.html', {
    path: 'data-deletion.html',
    title: 'Xóa dữ liệu người dùng | Vi Vu Làng Sen',
    description: 'Hướng dẫn đăng nhập và yêu cầu xóa tài khoản, góp ý, bình luận và dữ liệu trò chuyện thuộc tài khoản Vi Vu.',
    schema: false
  }],
  ['/graph.html', {
    path: 'graph.html',
    title: 'Graph nguồn | Vi Vu Làng Sen',
    description: 'Trang chuyển tiếp tới graph nguồn tham chiếu của Vi Vu Làng Sen.',
    noindex: true
  }],
  ['/admin.html', {
    path: 'admin.html',
    title: 'Quản trị góp ý | Vi Vu Làng Sen',
    description: 'Khu vực quản trị góp ý cộng đồng của Vi Vu Làng Sen.',
    noindex: true
  }],
  ['/admin/graph.html', {
    path: 'admin/graph.html',
    title: 'Graph nguồn quản trị | Vi Vu Làng Sen',
    description: 'Khu vực quản trị graph nguồn tham chiếu của Vi Vu Làng Sen.',
    noindex: true
  }]
]);

export function normalizeSiteUrl(value = DEFAULT_SITE_URL) {
  const url = new URL(String(value).trim());
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('VITE_SITE_URL chỉ hỗ trợ giao thức HTTP hoặc HTTPS.');
  }
  url.search = '';
  url.hash = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function cleanPath(pathname) {
  return new URL(pathname, 'https://vivu.local').pathname;
}

function absoluteUrl(siteUrl, path) {
  return new URL(path, normalizeSiteUrl(siteUrl)).href;
}

function renderStructuredData(canonicalUrl, siteUrl, page) {
  const image = absoluteUrl(siteUrl, 'app-icon-1024.png');
  const websiteId = `${canonicalUrl}#website`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: canonicalUrl,
        name: 'Vi Vu Làng Sen',
        description: page.description,
        inLanguage: 'vi'
      },
      {
        '@type': 'WebApplication',
        '@id': `${canonicalUrl}#application`,
        url: canonicalUrl,
        name: 'Vi Vu Làng Sen',
        description: page.description,
        image,
        applicationCategory: 'TravelApplication',
        operatingSystem: 'Web',
        browserRequirements: 'Requires JavaScript and WebGL.',
        isAccessibleForFree: true,
        inLanguage: 'vi'
      }
    ]
  };

  return `<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}

function renderSeoTags(page, siteUrl) {
  const canonicalUrl = absoluteUrl(siteUrl, page.path);
  const image = absoluteUrl(siteUrl, 'app-icon-1024.png');
  const robots = page.noindex
    ? 'noindex, nofollow, noarchive'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const schema = page.schema
    ? `\n    ${renderStructuredData(canonicalUrl, siteUrl, page)}`
    : '';

  return `<!-- vivu:seo:start -->
    <meta name="description" content="${escapeHtml(page.description)}">
    <meta name="robots" content="${robots}">
    <link rel="canonical" href="${canonicalUrl}">
    <meta property="og:locale" content="vi_VN">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Vi Vu Làng Sen">
    <meta property="og:title" content="${escapeHtml(page.title)}">
    <meta property="og:description" content="${escapeHtml(page.description)}">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:alt" content="Biểu tượng hoa sen của Vi Vu Làng Sen">
    <meta name="twitter:card" content="summary">
    <meta name="twitter:title" content="${escapeHtml(page.title)}">
    <meta name="twitter:description" content="${escapeHtml(page.description)}">
    <meta name="twitter:image" content="${image}">${schema}
    <!-- vivu:seo:end -->`;
}

export function transformSeoHtml(html, pathname, siteUrl = DEFAULT_SITE_URL) {
  const page = pages.get(cleanPath(pathname));
  if (!page) return html;

  const title = `<title>${escapeHtml(page.title)}</title>`;
  const tags = renderSeoTags(page, siteUrl);
  let output = html
    .replace(/<!-- vivu:seo:start -->[\s\S]*?<!-- vivu:seo:end -->\s*/g, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>\s*/gi, '');

  output = /<title\b[^>]*>[\s\S]*?<\/title>/.test(output)
    ? output.replace(/<title\b[^>]*>[\s\S]*?<\/title>/, title)
    : output.replace('<head>', `<head>\n    ${title}`);

  return output.replace('</head>', `${tags}\n  </head>`);
}

export function renderSitemapXml(siteUrl = DEFAULT_SITE_URL) {
  const urls = [...pages.values()]
    .filter(page => !page.noindex)
    .map(page => `  <url><loc>${escapeHtml(absoluteUrl(siteUrl, page.path))}</loc></url>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderRobotsTxt(siteUrl = DEFAULT_SITE_URL) {
  const normalizedUrl = normalizeSiteUrl(siteUrl);
  const basePath = new URL(normalizedUrl).pathname.replace(/\/$/, '');
  const adminFile = `${basePath}/admin.html`;
  const adminPath = `${basePath}/admin/`;

  return [
    'User-agent: *',
    'Allow: /',
    `Disallow: ${adminFile}`,
    `Disallow: ${adminPath}`,
    '',
    `Sitemap: ${absoluteUrl(normalizedUrl, 'sitemap.xml')}`,
    ''
  ].join('\n');
}

export function seoPlugin(siteUrl = DEFAULT_SITE_URL) {
  const normalizedUrl = normalizeSiteUrl(siteUrl);

  return {
    name: 'vivu-seo',
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        return transformSeoHtml(html, context.path, normalizedUrl);
      }
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: renderRobotsTxt(normalizedUrl)
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: renderSitemapXml(normalizedUrl)
      });
      this.emitFile({
        type: 'asset',
        fileName: 'app-icon-1024.png',
        source: appIcon
      });
    }
  };
}
