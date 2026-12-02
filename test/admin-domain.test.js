import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminAuthorName,
  groupCommentsByFeedback,
  moderationPriority,
  toggleResolvedStatus,
  toggleVisibleStatus
} from '../src/admin-domain.js';

test('admin visibility and resolution controls toggle both ways', () => {
  assert.equal(toggleVisibleStatus('pending'), 'approved');
  assert.equal(toggleVisibleStatus('approved'), 'rejected');
  assert.equal(toggleVisibleStatus('resolved'), 'rejected');
  assert.equal(toggleVisibleStatus('rejected'), 'approved');
  assert.equal(toggleResolvedStatus('approved'), 'resolved');
  assert.equal(toggleResolvedStatus('resolved'), 'approved');
});

test('comments are grouped by their feedback thread', () => {
  const groups = groupCommentsByFeedback([
    { id: 'one', feedback_id: 'thread-a' },
    { id: 'two', feedback_id: 'thread-b' },
    { id: 'three', feedback_id: 'thread-a' }
  ]);
  assert.deepEqual(groups.get('thread-a').map(item => item.id), ['one', 'three']);
  assert.deepEqual(groups.get('thread-b').map(item => item.id), ['two']);
});

test('moderation queue prioritizes pending before processing feedback', () => {
  const statuses = ['resolved', 'approved', 'rejected', 'pending'];
  assert.deepEqual(
    statuses.sort((a, b) => moderationPriority({ status: a }) - moderationPriority({ status: b })),
    ['pending', 'approved', 'resolved', 'rejected']
  );
  assert.equal(
    moderationPriority({ status: 'resolved' }, [{ status: 'pending' }]),
    0
  );
});

test('admin author label reveals identity behind an anonymous alias', () => {
  const emailById = new Map([['user-1', 'reader@example.com']]);
  assert.equal(
    adminAuthorName({
      author_id: 'user-1',
      is_anonymous: true,
      anonymous_name: 'Người qua đường',
      author: { display_name: 'Reader' }
    }, emailById),
    'Ẩn danh · Người qua đường (reader@example.com)'
  );
});
