import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminAuthorName,
  groupCommentsByFeedback,
  toggleHiddenStatus,
  toggleResolvedStatus,
  toggleVisibleStatus
} from '../src/admin-domain.js';

test('admin visibility and resolution controls toggle both ways', () => {
  assert.equal(toggleVisibleStatus('pending'), 'approved');
  assert.equal(toggleVisibleStatus('approved'), 'pending');
  assert.equal(toggleVisibleStatus('resolved'), 'pending');
  assert.equal(toggleHiddenStatus('approved'), 'rejected');
  assert.equal(toggleHiddenStatus('rejected'), 'pending');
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
