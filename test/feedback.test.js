import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commentSubmissionMessage,
  FeedbackValidationError,
  feedbackCategories,
  feedbackMarkerVisible,
  feedbackPinBounceDuration,
  feedbackSubmissionMessage,
  mergeVisibleFeedback,
  moderateFeedback,
  providerDisplayName,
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

test('reads the feedback pin bounce duration and defaults to two seconds', () => {
  assert.equal(feedbackPinBounceDuration(), 2000);
  assert.equal(feedbackPinBounceDuration(''), 2000);
  assert.equal(feedbackPinBounceDuration('2.5'), 2500);
  assert.equal(feedbackPinBounceDuration('0'), 0);
  assert.throws(() => feedbackPinBounceDuration('-1'), /VITE_FEEDBACK_PIN_BOUNCE_SECONDS/);
  assert.throws(() => feedbackPinBounceDuration('sau'), /VITE_FEEDBACK_PIN_BOUNCE_SECONDS/);
});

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
  assert.deepEqual(moderateFeedback('đm đồ ngốc').reasons, ['ngôn từ không phù hợp']);
  assert.deepEqual(moderateFeedback('Tiên sư bố làm vậy').reasons, ['ngôn từ không phù hợp']);
  assert.deepEqual(moderateFeedback('Bạn đ.m thật').reasons, ['ngôn từ không phù hợp']);
  assert.equal(moderateFeedback('Cục gạch ở cổng bị lệch.').flagged, false);
});

test('flags local spam and gibberish signals without blocking normal Vietnamese', () => {
  assert.deepEqual(
    moderateFeedback('Mua ngay qua Zalo 0901234567 https://spam.example').reasons,
    ['nghi spam/quảng cáo']
  );
  assert.deepEqual(moderateFeedback('asdfqwerzxcv').reasons, ['nội dung vô nghĩa']);
  assert.equal(moderateFeedback('Lối này hơi hẹp, nên bổ sung biển chỉ dẫn.').flagged, false);
  assert.equal(moderateFeedback('Hay quá!').flagged, false);
});

test('public author labels show email but keep anonymous identity private', () => {
  assert.equal(publicAuthorName({
    is_anonymous: false,
    author_name: 'Người tham quan',
    author_email: 'reader@example.com',
    author: { display_name: 'Tên hiện tại' }
  }), 'Tên hiện tại (reader@example.com)');
  assert.equal(publicAuthorName({
    is_anonymous: true,
    anonymous_name: 'Bí danh 1',
    author_name: 'Tên thật',
    author_email: 'real@example.com',
    author: { display_name: 'Tên thật', anonymous_name: 'Bí danh mới' }
  }), 'Bí danh mới (ẩn danh)');
  assert.equal(publicAuthorName({
    is_anonymous: true,
    anonymous_name: 'Bí danh cũ',
    author: { display_name: 'Tên thật', anonymous_name: null }
  }), 'Người dùng ẩn danh');
  assert.equal(publicAuthorName({ is_anonymous: true }), 'Người dùng ẩn danh');
});

test('merges visible feedback owned by the current user without duplicates', () => {
  const approved = { id: 'public', status: 'approved', created_at: '2026-12-01' };
  const pending = { id: 'own', status: 'pending', created_at: '2026-12-02' };
  const duplicate = { id: 'public', status: 'pending', created_at: '2026-12-03' };
  const ownPrivate = { id: 'private', status: 'resolved', visibility: 'private', created_at: '2026-12-04' };
  const deletedPublic = {
    id: 'deleted-public',
    status: 'resolved',
    deleted_at: '2026-12-04',
    created_at: '2026-12-04'
  };
  const deletedOwn = {
    id: 'deleted-own',
    status: 'pending',
    deleted_at: '2026-12-05',
    created_at: '2026-12-05'
  };
  assert.deepEqual(
    mergeVisibleFeedback(
      [approved, deletedPublic],
      [ownPrivate, pending, duplicate, deletedOwn, { id: 'ignored', status: 'rejected' }]
    ).map(item => item.id),
    ['private', 'own', 'public']
  );
  assert.ok(feedbackCategories.some(item => item.id === 'suggestion' && item.label === 'Đề xuất'));
});

test('feedback markers follow viewer access through the moderation lifecycle', () => {
  const location = { scope: 'location', visibility: 'public', author_id: 'author' };
  assert.equal(feedbackMarkerVisible({ ...location, status: 'pending' }, 'author'), true);
  assert.equal(feedbackMarkerVisible({ ...location, status: 'pending' }, 'other'), false);
  assert.equal(feedbackMarkerVisible({ ...location, status: 'approved' }, 'other'), true);
  assert.equal(feedbackMarkerVisible({ ...location, status: 'resolved' }, null), true);
  assert.equal(feedbackMarkerVisible({
    ...location,
    visibility: 'private',
    status: 'approved'
  }, 'author'), true);
  assert.equal(feedbackMarkerVisible({
    ...location,
    visibility: 'private',
    status: 'approved'
  }, 'other'), false);
  assert.equal(feedbackMarkerVisible({ ...location, status: 'rejected' }, 'author'), false);
  assert.equal(feedbackMarkerVisible({
    ...location,
    status: 'approved',
    deleted_at: '2026-12-01'
  }, 'author'), false);
});

test('orders structured provider names for Vietnamese display and validates length limits', () => {
  assert.equal(providerDisplayName(
    { full_name: 'Quan Nguyen', given_name: 'Quan', family_name: 'Nguyen' },
    'quannt247@gmail.com'
  ), 'Nguyen Quan');
  assert.throws(
    () => validateFeedback({ ...common, title: 'x'.repeat(121) }),
    error => error instanceof FeedbackValidationError && error.field === 'title'
  );
  assert.throws(
    () => validateFeedback({ ...common, content: 'x'.repeat(3001) }),
    error => error instanceof FeedbackValidationError && error.field === 'content'
  );
});

test('submission receipts distinguish auto-approved and pending content', () => {
  assert.equal(
    feedbackSubmissionMessage('approved', 'public'),
    'Đã đăng công khai. Cảm ơn bạn đã góp ý.'
  );
  assert.equal(
    feedbackSubmissionMessage('pending', 'public'),
    'Đã gửi và đang chờ duyệt. Cảm ơn bạn đã góp ý.'
  );
  assert.equal(feedbackSubmissionMessage('approved', 'private'), 'Đã gửi riêng cho quản trị viên.');
  assert.equal(commentSubmissionMessage('approved'), 'Đã đăng bình luận.');
  assert.equal(commentSubmissionMessage('pending'), 'Đã gửi bình luận và đang chờ duyệt.');
});
