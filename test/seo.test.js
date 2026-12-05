import assert from 'node:assert/strict';
import test from 'node:test';
import {
  renderRobotsTxt,
  renderSitemapXml,
  transformSeoHtml
} from '../scripts/vite-seo.mjs';

const html = '<!doctype html><html lang="vi"><head><meta charset="UTF-8"><title>Cũ</title></head><body></body></html>';

test('thêm metadata công khai và structured data cho trang bản đồ', () => {
  const output = transformSeoHtml(
    html,
    '/index.html',
    'https://hinorashi.github.io/vivu/'
  );

  assert.match(output, /<title>Vi Vu Làng Sen 3D/);
  assert.match(output, /<meta name="description" content="Tham quan 3D/);
  assert.match(output, /rel="canonical" href="https:\/\/hinorashi\.github\.io\/vivu\/"/);
  assert.match(output, /property="og:image" content="https:\/\/hinorashi\.github\.io\/vivu\/app-icon-1024\.png"/);
  assert.match(output, /"@type":"WebApplication"/);
  assert.match(output, /name="robots" content="index, follow/);
});

test('khóa index cho trang quản trị và trang chuyển tiếp', () => {
  const admin = transformSeoHtml(html, '/admin.html');
  const redirect = transformSeoHtml(html, '/graph.html');

  assert.match(admin, /name="robots" content="noindex, nofollow, noarchive"/);
  assert.match(redirect, /name="robots" content="noindex, nofollow, noarchive"/);
  assert.match(redirect, /rel="canonical" href="https:\/\/hinorashi\.github\.io\/vivu\/graph\.html"/);
  assert.doesNotMatch(redirect, /hinorashi\.github\.io\/vivu\/admin\/graph\.html/);
});

test('đổi toàn bộ URL SEO khi cấu hình domain tương lai', () => {
  const siteUrl = 'https://namdan.net/';
  const output = transformSeoHtml(html, '/privacy.html?source=test', siteUrl);
  const sitemap = renderSitemapXml(siteUrl);
  const robots = renderRobotsTxt(siteUrl);

  assert.match(output, /rel="canonical" href="https:\/\/namdan\.net\/privacy\.html"/);
  assert.match(sitemap, /<loc>https:\/\/namdan\.net\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/namdan\.net\/changelog\.html<\/loc>/);
  assert.doesNotMatch(sitemap, /admin/);
  assert.match(robots, /Disallow: \/admin\.html/);
  assert.match(robots, /Disallow: \/admin\//);
  assert.match(robots, /Sitemap: https:\/\/namdan\.net\/sitemap\.xml/);
});

test('robots và sitemap giữ prefix của GitHub Pages project', () => {
  const robots = renderRobotsTxt();
  const sitemap = renderSitemapXml();

  assert.match(robots, /Disallow: \/vivu\/admin\.html/);
  assert.match(robots, /Disallow: \/vivu\/admin\//);
  assert.match(robots, /Sitemap: https:\/\/hinorashi\.github\.io\/vivu\/sitemap\.xml/);
  assert.match(sitemap, /<loc>https:\/\/hinorashi\.github\.io\/vivu\/<\/loc>/);
});

test('biến đổi HTML lặp lại không tạo trùng khối SEO', () => {
  const once = transformSeoHtml(html, '/index.html');
  const twice = transformSeoHtml(once, '/index.html');

  assert.equal(twice.match(/vivu:seo:start/g)?.length, 1);
  assert.equal(twice.match(/rel="canonical"/g)?.length, 1);
});
