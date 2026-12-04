export const visibleStatuses = new Set(['approved', 'resolved']);

export function toggleVisibleStatus(status) {
  return visibleStatuses.has(status) ? 'rejected' : 'approved';
}

export function toggleResolvedStatus(status) {
  return status === 'resolved' ? 'approved' : 'resolved';
}

export function canToggleResolvedStatus(item) {
  return !item.deleted_at && visibleStatuses.has(item.status);
}

export function groupCommentsByFeedback(comments) {
  const groups = new Map();
  for (const comment of comments) {
    const group = groups.get(comment.feedback_id) ?? [];
    group.push(comment);
    groups.set(comment.feedback_id, group);
  }
  return groups;
}

export function moderationPriority(item, comments = []) {
  if (comments.some(comment => !comment.deleted_at && comment.status === 'pending')) return 0;
  return {
    pending: 0,
    approved: 1,
    resolved: 2,
    rejected: 3
  }[item.status] ?? 4;
}

export function filterModerationItems(
  items,
  filters = new Set(),
  commentsByFeedback = new Map()
) {
  return items.filter(item => {
    const comments = commentsByFeedback.get(item.id) ?? [];
    const hasAnonymous = item.is_anonymous || comments.some(comment => comment.is_anonymous);
    const hasPending = item.status === 'pending'
      || comments.some(comment => !comment.deleted_at && comment.status === 'pending');
    const hasHidden = item.status === 'rejected'
      || comments.some(comment => !comment.deleted_at && comment.status === 'rejected');
    if (filters.has('anonymous') && !hasAnonymous) return false;
    if (filters.has('pending') && !hasPending) return false;
    if (filters.has('hidden') && !hasHidden) return false;
    return true;
  });
}

export function sortModerationItems(items, commentsByFeedback, key, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1;
  const commentCount = item =>
    (commentsByFeedback.get(item.id) ?? []).filter(comment => !comment.deleted_at).length;
  const value = item => {
    if (key === 'pending') {
      return moderationPriority(item, commentsByFeedback.get(item.id)) === 0 ? 1 : 0;
    }
    if (key === 'processing') return item.status === 'approved' ? 1 : 0;
    if (key === 'comments') return commentCount(item);
    return new Date(item.created_at).valueOf();
  };
  return [...items].sort((a, b) => {
    const delta = (value(a) - value(b)) * factor;
    return delta || new Date(b.created_at) - new Date(a.created_at);
  });
}

export function paginateItems(items, page, pageSize = 10) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  return {
    items: items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    page: currentPage,
    pageCount
  };
}

export function sortTourUsers(items, key, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1;
  const collator = new Intl.Collator('vi', { sensitivity: 'base' });
  const value = item => {
    if (key === 'name') return item.displayName;
    if (key === 'sessions') return item.totalSessions;
    if (key === 'duration') return item.totalDurationSeconds;
    if (key === 'distance') return item.totalDistanceMeters;
    return item.authenticated ? 1 : 0;
  };
  return [...items].sort((a, b) => {
    const aValue = value(a);
    const bValue = value(b);
    const delta = typeof aValue === 'string'
      ? collator.compare(aValue, bValue)
      : aValue === bValue
        ? 0
        : aValue < bValue
          ? -1
          : 1;
    return delta * factor
      || collator.compare(a.displayName, b.displayName)
      || b.lastSeenAt.localeCompare(a.lastSeenAt);
  });
}

export function adminAuthorName(item, emailById = new Map()) {
  const displayName = item.author?.display_name || 'Người dùng Vi Vu';
  const email = emailById.get(item.author_id);
  if (!item.is_anonymous) return email ? `${displayName} (${email})` : displayName;
  const alias = item.author?.anonymous_name?.trim();
  const identity = alias ? `Ẩn danh · ${alias}` : 'Ẩn danh';
  return email ? `${identity} (${email})` : identity;
}
