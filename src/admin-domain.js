export const visibleStatuses = new Set(['approved', 'resolved']);

export function toggleVisibleStatus(status) {
  return visibleStatuses.has(status) ? 'pending' : 'approved';
}

export function toggleHiddenStatus(status) {
  return status === 'rejected' ? 'pending' : 'rejected';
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

export function adminAuthorName(item, emailById = new Map()) {
  const displayName = item.author?.display_name || 'Người dùng Vi Vu';
  const email = emailById.get(item.author_id);
  if (!item.is_anonymous) return email ? `${displayName} (${email})` : displayName;
  const alias = item.anonymous_name?.trim();
  const identity = alias ? `Ẩn danh · ${alias}` : 'Ẩn danh';
  return email ? `${identity} (${email})` : identity;
}
