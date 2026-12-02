export const visibleStatuses = new Set(['approved', 'resolved']);

export function toggleVisibleStatus(status) {
  return visibleStatuses.has(status) ? 'rejected' : 'approved';
}

export function toggleResolvedStatus(status) {
  return status === 'resolved' ? 'approved' : 'resolved';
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

export function adminAuthorName(item, emailById = new Map()) {
  const displayName = item.author?.display_name || 'Người dùng Vi Vu';
  const email = emailById.get(item.author_id);
  if (!item.is_anonymous) return email ? `${displayName} (${email})` : displayName;
  const alias = item.anonymous_name?.trim();
  const identity = alias ? `Ẩn danh · ${alias}` : 'Ẩn danh';
  return email ? `${identity} (${email})` : identity;
}
