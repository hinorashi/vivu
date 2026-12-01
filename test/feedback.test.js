import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FeedbackValidationError,
  moderateFeedback,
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
    suggestion: '',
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

test('keeps an optional suggestion and limits its length', () => {
  const feedback = validateFeedback({ ...common, suggestion: 'Nên bổ sung nguồn đo thực địa.' });
  assert.equal(feedback.suggestion, 'Nên bổ sung nguồn đo thực địa.');
  assert.throws(
    () => validateFeedback({ ...common, suggestion: 'a'.repeat(2001) }),
    error => error instanceof FeedbackValidationError && error.field === 'suggestion'
  );
});
