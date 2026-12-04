import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultLabelPreferences,
  normalizeLabelPreferences,
  parseLabelPreferences,
  placeLabelsVisible
} from '../src/overlay-labels.js';

test('nhãn địa điểm theo tùy chọn trong mọi chế độ tham quan', () => {
  for (const mode of ['overview', 'walk', 'fly']) {
    assert.equal(placeLabelsVisible({ enabled: true, wide: false, mode }), true);
  }
  assert.equal(placeLabelsVisible({ enabled: false, wide: false, mode: 'walk' }), false);
  assert.equal(placeLabelsVisible({ enabled: true, wide: true, mode: 'overview' }), false);
});

test('mặc định nhãn địa điểm tắt, nhãn góp ý và tên du khách bật', () => {
  assert.deepEqual(
    { ...normalizeLabelPreferences(null) },
    { places: false, feedback: true, visitors: true }
  );
  assert.deepEqual(parseLabelPreferences(null).preferences, defaultLabelPreferences);
});

test('chuẩn hóa và bỏ qua giá trị preferences lỗi kiểu', () => {
  assert.deepEqual(
    { ...normalizeLabelPreferences({ places: true, feedback: 'false', extra: true }) },
    { places: true, feedback: true, visitors: true }
  );
  const result = parseLabelPreferences('{lỗi');
  assert.deepEqual(result.preferences, defaultLabelPreferences);
  assert.ok(result.error instanceof SyntaxError);
});
