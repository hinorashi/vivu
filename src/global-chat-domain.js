export const chatMessageLimit = 1000;

export function shouldSendChatOnEnter({ key, shiftKey, isComposing }) {
  return key === 'Enter' && !shiftKey && !isComposing;
}

export function shouldCloseChatOnOutsidePointer({
  panelHidden,
  inPanel,
  inToggle,
  inConfirmation
}) {
  return !panelHidden && !inPanel && !inToggle && !inConfirmation;
}

export function signedInChatUserId(session) {
  return session && !session.user.is_anonymous ? session.user.id : null;
}

export function chatIdentityChanged(previousSession, nextSession) {
  return signedInChatUserId(previousSession) !== signedInChatUserId(nextSession);
}

export function chatHistoryMinutes(value = '30') {
  const text = String(value).trim();
  const minutes = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(minutes) || minutes > 1440) {
    throw new Error('CHAT_HISTORY_MINUTES phải là số nguyên từ 0 đến 1440.');
  }
  return minutes;
}

export function validateChatMessage(value) {
  const body = String(value ?? '').trim();
  if (!body || [...body].length > chatMessageLimit) {
    throw new Error(`Tin nhắn cần từ 1 đến ${chatMessageLimit} ký tự nhé.`);
  }
  return body;
}

export function chatHistoryNotice(minutes) {
  return minutes === 0
    ? 'Bạn chỉ thấy được tin nhắn từ lúc tham gia.'
    : `Bạn có thể xem lại được tin nhắn trong ${minutes} phút trước khi tham gia và tin mới từ bây giờ.`;
}

export function chatGuestNotice(minutes) {
  return minutes === 0
    ? 'Bạn đang xem tin mới nhất. Đăng nhập để gửi lời chào và cùng chuyện trò nhé!'
    : `Bạn đang xem tin trong ${minutes} phút gần đây. Đăng nhập để gửi lời chào và cùng chuyện trò nhé!`;
}

export function canDeleteChatMessage({ kind, userId }, { currentUserId, isAdmin }) {
  if (!currentUserId) return false;
  if (kind === 'bot') return Boolean(isAdmin);
  return kind === 'message' && (isAdmin || userId === currentUserId);
}

export function botQuotaMessage(retryAt, now = new Date()) {
  const minutes = Math.max(1, Math.ceil((Date.parse(retryAt) - now.getTime()) / 60000));
  return Number.isFinite(minutes)
    ? `Sen cần nghỉ chút xíu. Bạn hỏi tiếp sau khoảng ${minutes} phút nữa nhé!`
    : 'Sen cần nghỉ chút xíu. Bạn hỏi tiếp sau ít phút nữa nhé!';
}
