import { foldVietnamese } from '../supabase/functions/_shared/knowledge-text.js';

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

export function chatMentionQuery(value, caret) {
  const text = String(value ?? '');
  const before = text.slice(0, caret);
  const match = before.match(/(^|[\s([{])@([^\n@]{0,36})$/u);
  if (!match) return null;
  return {
    start: before.length - match[2].length - 1,
    end: before.length,
    query: match[2].trimStart()
  };
}

export function chatMentionCandidates(members, query, {
  currentUserId = null,
  botName = 'Sen'
} = {}) {
  const needle = foldVietnamese(query);
  const candidates = [
    { user_id: null, display_name: botName, is_bot: true },
    ...(Array.isArray(members) ? members : [])
  ];
  const seen = new Set();
  return candidates.filter(member => {
    const key = member.user_id ?? 'bot';
    const name = String(member.display_name ?? '').trim();
    if (!name || member.user_id === currentUserId || seen.has(key)) return false;
    if (!member.is_bot && foldVietnamese(name) === foldVietnamese(botName)) return false;
    seen.add(key);
    return !needle || foldVietnamese(name).includes(needle);
  }).slice(0, 8);
}

export function insertChatMention(value, trigger, member) {
  const label = `@${member.display_name}`;
  const nextValue = `${value.slice(0, trigger.start)}${label} ${value.slice(trigger.end)}`;
  return {
    value: nextValue,
    caret: trigger.start + label.length + 1,
    selection: {
      user_id: member.user_id,
      start: trigger.start,
      end: trigger.start + label.length
    }
  };
}

export function shiftChatMentions(previous, next, mentions) {
  let start = 0;
  const maxPrefix = Math.min(previous.length, next.length);
  while (start < maxPrefix && previous[start] === next[start]) start += 1;
  let previousEnd = previous.length;
  let nextEnd = next.length;
  while (
    previousEnd > start
    && nextEnd > start
    && previous[previousEnd - 1] === next[nextEnd - 1]
  ) {
    previousEnd -= 1;
    nextEnd -= 1;
  }
  const change = nextEnd - previousEnd;
  return mentions.flatMap(mention => {
    if (mention.end <= start) return [mention];
    if (mention.start >= previousEnd) {
      return [{ ...mention, start: mention.start + change, end: mention.end + change }];
    }
    return [];
  });
}

export function serializeChatMentions(value, mentions) {
  const raw = String(value ?? '');
  const leadingWhitespace = raw.length - raw.trimStart().length;
  const body = raw.trim();
  const endLimit = raw.trimEnd().length;
  const serialized = [];
  for (const mention of mentions) {
    if (
      !Number.isInteger(mention.start)
      || !Number.isInteger(mention.end)
      || mention.start < leadingWhitespace
      || mention.end > endLimit
      || mention.end <= mention.start
      || raw.slice(mention.start, mention.end)[0] !== '@'
    ) continue;
    const adjustedStart = mention.start - leadingWhitespace;
    serialized.push({
      user_id: mention.user_id ?? null,
      start: [...body.slice(0, adjustedStart)].length,
      length: [...raw.slice(mention.start, mention.end)].length
    });
  }
  const botPattern = /(^|[^\p{L}\p{N}_@])(@sen)(?![\p{L}\p{N}_])/giu;
  for (const match of body.matchAll(botPattern)) {
    const codeUnitStart = match.index + match[1].length;
    const start = [...body.slice(0, codeUnitStart)].length;
    if (!serialized.some(item => item.start === start)) {
      serialized.push({ user_id: null, start, length: 4 });
    }
  }
  return serialized.sort((a, b) => a.start - b.start);
}

export function chatMentionSegments(body, mentions) {
  const characters = [...String(body ?? '')];
  const ranges = (Array.isArray(mentions) ? mentions : [])
    .map(mention => ({
      userId: mention.user_id ?? null,
      start: Number(mention.start),
      end: Number(mention.start) + Number(mention.length)
    }))
    .filter(mention => Number.isInteger(mention.start)
      && Number.isInteger(mention.end)
      && mention.start >= 0
      && mention.end > mention.start
      && mention.end <= characters.length)
    .sort((a, b) => a.start - b.start);
  const result = [];
  let cursor = 0;
  for (const mention of ranges) {
    if (mention.start < cursor) continue;
    if (mention.start > cursor) result.push({
      text: characters.slice(cursor, mention.start).join(''),
      isMention: false
    });
    result.push({
      text: characters.slice(mention.start, mention.end).join(''),
      isMention: true,
      userId: mention.userId
    });
    cursor = mention.end;
  }
  if (cursor < characters.length) result.push({
    text: characters.slice(cursor).join(''),
    isMention: false
  });
  return result;
}

export function chatMentionsUser(mentions, userId) {
  return Boolean(userId) && Array.isArray(mentions)
    && mentions.some(mention => mention.user_id === userId);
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
