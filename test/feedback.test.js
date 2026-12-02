import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FeedbackValidationError,
  moderateFeedback,
  publicAuthorName,
  publicFeedbackTarget,
  validateFeedback
} from '../src/feedback-domain.js';

const common = {
  scope: 'system',
  visibility: 'public',
  title: 'Bổ sung hướng dẫn',
  content: 'Cần thêm hướng dẫn rõ hơn cho người mới tham quan.',
  anonymous: false
};

test('validates a public system feedback', () => {
  assert.deepEqual(validateFeedback(common), {
    ...common,
    category: 'general',
    placeId: null,
    latitude: null,
    longitude: null
  });
});

test('requires a place and valid map coordinates', () => {
  assert.throws(() => validateFeedback({ ...common, scope: 'place' }), error =>
    error instanceof FeedbackValidationError && error.field === 'placeId');
  const outside = validateFeedback.bind(null, {
    ...common,
    scope: 'location',
    latitude: 10,
    longitude: 100
  });
  assert.throws(outside, error =>
    error instanceof FeedbackValidationError && error.field === 'location');
});

test('keeps a valid location as a public target', () => {
  const feedback = validateFeedback({
    ...common,
    scope: 'location',
    latitude: 18.674,
    longitude: 105.555
  });
  assert.equal(publicFeedbackTarget(feedback), '18.674000,105.555000');
});

test('flags unsafe language for admin review', () => {
  assert.equal(moderateFeedback('Nội dung bình thường.').flagged, false);
  assert.deepEqual(moderateFeedback('đm đồ ngốc').reasons, ['tục tĩu', 'xúc phạm']);
});

test('public author labels show email but keep anonymous identity private', () => {
  assert.equal(publicAuthorName({
    is_anonymous: false,
    author_name: 'Người tham quan',
    author_email: 'reader@example.com',
    author: { display_name: 'Không được dùng khi đã snapshot' }
  }), 'Người tham quan (reader@example.com)');
  assert.equal(publicAuthorName({
    is_anonymous: true,
    anonymous_name: 'Bí danh 1',
    author_name: 'Tên thật',
    author_email: 'real@example.com',
    author: { display_name: 'Tên thật' }
  }), 'Bí danh 1 (ẩn danh)');
});
