import assert from 'node:assert/strict';
import test from 'node:test';
import {
  transformPageShellHtml
} from '../scripts/vite-page-shell.mjs';

function documentWithMarkers() {
  return `<!doctype html>
<body class="document-page">
  <!-- vivu:page-header -->
  <main>Trang tài liệu</main>
  <!-- vivu:page-footer -->
</body>`;
}

test('chèn layout dùng chung và đánh dấu trang hiện tại', () => {
  const html = transformPageShellHtml(
    documentWithMarkers(),
    '/privacy.html?preview=1',
    '1.2.3'
  );

  assert.match(html, /<header class="site-header">/);
  assert.match(html, /href="\.\/privacy\.html" aria-current="page"/);
  assert.match(html, /<footer class="site-footer">/);
  assert.match(html, /data-app-version>1\.2\.3</);
  assert.doesNotMatch(html, /vivu:page-/);
});

test('giữ nguyên các trang không thuộc layout tài liệu', () => {
  const html = documentWithMarkers();

  assert.equal(transformPageShellHtml(html, '/index.html', '1.2.3'), html);
});

test('báo lỗi khi trang tài liệu thiếu marker layout', () => {
  assert.throws(
    () => transformPageShellHtml('<main>Thiếu shell</main>', '/terms.html', '1.2.3'),
    /Thiếu marker layout/
  );
});
