import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminAuthorName,
  canToggleResolvedStatus,
  groupCommentsByFeedback,
  filterModerationItems,
  moderationPriority,
  paginateItems,
  sortModerationItems,
  sortTourUsers,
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

test('admin resolution control is unavailable for deleted feedback', () => {
  assert.equal(canToggleResolvedStatus({ status: 'approved', deleted_at: null }), true);
  assert.equal(canToggleResolvedStatus({ status: 'resolved', deleted_at: null }), true);
  assert.equal(canToggleResolvedStatus({ status: 'resolved', deleted_at: '2026-12-03' }), false);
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

test('moderation filters sort trending and paginate stable pages', () => {
  const groups = new Map([
    ['one', [{ id: 'a' }, { id: 'b' }]],
    ['two', [{ id: 'c' }]]
  ]);
  const items = [
    { id: 'one', status: 'approved', is_anonymous: true, created_at: '2026-12-01' },
    { id: 'two', status: 'pending', is_anonymous: false, created_at: '2026-12-02' }
  ];
  assert.deepEqual(
    filterModerationItems(items, new Set(['anonymous']), groups).map(item => item.id),
    ['one']
  );
  assert.deepEqual(
    filterModerationItems(items, new Set(['pending']), groups).map(item => item.id),
    ['two']
  );
  assert.deepEqual(
    filterModerationItems(
      [...items, { id: 'hidden', status: 'rejected', created_at: '2026-12-03' }],
      new Set(['hidden']),
      groups
    ).map(item => item.id),
    ['hidden']
  );
  assert.deepEqual(
    sortModerationItems(items, groups, 'comments', 'desc').map(item => item.id),
    ['one', 'two']
  );
  assert.deepEqual(
    paginateItems(items, 2, 1),
    { items: [items[1]], page: 2, pageCount: 2 }
  );
});

test('admin author labels show names without exposing email', () => {
  assert.equal(
    adminAuthorName({
      is_anonymous: false,
      author: { display_name: 'Reader', email: 'reader@example.com' }
    }),
    'Reader'
  );
  assert.equal(
    adminAuthorName({
      author_id: 'user-1',
      is_anonymous: true,
      author: {
        display_name: 'Reader',
        anonymous_name: 'Người qua đường',
        email: 'reader@example.com'
      }
    }),
    'Người qua đường (ẩn danh)'
  );
});

test('tour users sort numeric totals and names in either direction', () => {
  const users = [
    {
      displayName: 'Bình',
      totalSessions: 2n,
      totalDurationSeconds: 120,
      totalDistanceMeters: 800,
      authenticated: true,
      lastSeenAt: '2026-12-03'
    },
    {
      displayName: 'An',
      totalSessions: 3n,
      totalDurationSeconds: 60,
      totalDistanceMeters: 500,
      authenticated: false,
      lastSeenAt: '2026-12-04'
    }
  ];
  assert.deepEqual(
    sortTourUsers(users, 'sessions', 'desc').map(item => item.displayName),
    ['An', 'Bình']
  );
  assert.deepEqual(
    sortTourUsers(users, 'duration', 'asc').map(item => item.displayName),
    ['An', 'Bình']
  );
  assert.deepEqual(
    sortTourUsers(users, 'name', 'asc').map(item => item.displayName),
    ['An', 'Bình']
  );
  assert.deepEqual(
    sortTourUsers(users, 'account', 'desc').map(item => item.displayName),
    ['Bình', 'An']
  );
});
