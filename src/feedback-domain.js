import vietnameseBadWords from '../bad-words-filter/vi.json' with { type: 'json' };

export const feedbackScopes = [
  { id: 'system', label: 'Góp ý tổng thể', description: 'Góp ý về trải nghiệm, giao diện hoặc nội dung chung của Vi Vu.' },
  { id: 'place', label: 'Địa điểm Vi Vu', description: 'Phản hồi một điểm đã có trong chuyến tham quan.' },
  { id: 'location', label: 'Vị trí trên bản đồ', description: 'Báo một vị trí chưa được phục dựng hoặc cần bổ sung.' }
];

export const feedbackVisibilities = [
  { id: 'public', label: 'Đăng công khai trên Vi Vu' },
  { id: 'private', label: 'Chỉ gửi riêng cho quản trị viên' }
];

export const feedbackCategories = [
  { id: 'general', label: 'Góp ý chung' },
  { id: 'suggestion', label: 'Đề xuất' },
  { id: 'missing', label: 'Thiếu địa điểm' },
  { id: 'position', label: 'Sai vị trí' },
  { id: 'model', label: 'Sai mô hình' },
  { id: 'source', label: 'Nguồn tham khảo' },
  { id: 'bug', label: 'Lỗi sử dụng' }
];

export const feedbackLimits = Object.freeze({
  titleMin: 3,
  titleMax: 120,
  bodyMin: 10,
  bodyMax: 3000
});

export function feedbackPinBounceDuration(rawSeconds) {
  if (rawSeconds === undefined || rawSeconds === null || String(rawSeconds).trim() === '') return 2000;
  const seconds = Number(rawSeconds);
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new Error('VITE_FEEDBACK_PIN_BOUNCE_SECONDS phải là số giây lớn hơn hoặc bằng 0.');
  }
  return seconds * 1000;
}

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const badWordSource = [...new Set(vietnameseBadWords.map(item =>
  String(item).trim().toLocaleLowerCase('vi')
).filter(Boolean))]
  .sort((a, b) => b.length - a.length)
  .map(term => {
    const chars = [...term].map(char => /\s/u.test(char)
      ? '[\\s._*-]*'
      : `${escapeRegExp(char)}[\\s._*-]*`
    );
    return chars.join('');
  })
  .join('|');
const badWordsPattern = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${badWordSource})(?![\\p{L}\\p{N}])`,
  'iu'
);

export class FeedbackValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = 'FeedbackValidationError';
    this.field = field;
  }
}

export function moderateFeedback(content, badWords = badWordsPattern) {
  const value = String(content ?? '');
  const matches = badWords.test(value)
    ? ['ngôn từ không phù hợp']
    : [];
  const links = value.match(/https?:\/\/|www\./giu)?.length ?? 0;
  if (links > 1 || (
    /(https?:\/\/|www\.|t\.me\/|zalo\.me\/|zalo|telegram|inbox|mua ngay|khuyến mãi|giảm giá|kiếm tiền|vay tiền)/iu.test(value)
    && /((?:\+?84|0)[\d .-]{8,}|[\w.%+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|www\.)/iu.test(value)
  )) {
    matches.push('nghi spam/quảng cáo');
  }
  if (value.length >= 8 && (
    (value.length >= 40 && !/\s/u.test(value))
    || /(.)\1{5,}/u.test(value)
    || /(?:^|\s)(?:asdf|qwer|zxcv|lkjh|hjkl)[a-z0-9]*(?:$|\s)/iu.test(value)
    || /[!?.,;:_~-]{6,}/u.test(value)
    || !/\p{L}/u.test(value)
  )) {
    matches.push('nội dung vô nghĩa');
  }
  return { flagged: matches.length > 0, reasons: [...new Set(matches)] };
}

export function validateFeedback(input) {
  const scope = String(input.scope ?? '');
  if (!feedbackScopes.some(item => item.id === scope)) {
    throw new FeedbackValidationError('scope', 'Chưa chọn loại phản hồi hợp lệ.');
  }
  const visibility = String(input.visibility ?? '');
  if (!feedbackVisibilities.some(item => item.id === visibility)) {
    throw new FeedbackValidationError('visibility', 'Chưa chọn cách gửi phản hồi.');
  }
  const category = String(input.category ?? 'general');
  if (!feedbackCategories.some(item => item.id === category)) {
    throw new FeedbackValidationError('category', 'Chưa chọn nhóm phản hồi hợp lệ.');
  }

  const title = String(input.title ?? '').trim();
  const content = String(input.content ?? '').trim();
  if (title.length < feedbackLimits.titleMin || title.length > feedbackLimits.titleMax) {
    throw new FeedbackValidationError(
      'title',
      `Tiêu đề phải có từ ${feedbackLimits.titleMin} đến ${feedbackLimits.titleMax} ký tự.`
    );
  }
  if (content.length < feedbackLimits.bodyMin || content.length > feedbackLimits.bodyMax) {
    throw new FeedbackValidationError(
      'content',
      `Nội dung phải có từ ${feedbackLimits.bodyMin} đến ${feedbackLimits.bodyMax} ký tự.`
    );
  }

  const feedback = {
    scope,
    visibility,
    category,
    title,
    content,
    anonymous: Boolean(input.anonymous),
    placeId: null,
    latitude: null,
    longitude: null
  };

  if (scope === 'place') {
    feedback.placeId = String(input.placeId ?? '').trim();
    if (!feedback.placeId) {
      throw new FeedbackValidationError('placeId', 'Chưa chọn địa điểm phản hồi.');
    }
  }

  if (scope === 'location') {
    const latitude = Number(input.latitude);
    const longitude = Number(input.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < 18.66 || latitude > 18.70
      || longitude < 105.54 || longitude > 105.58) {
      throw new FeedbackValidationError('location', 'Hãy chọn một vị trí nằm trong phạm vi bản đồ Vi Vu.');
    }
    feedback.latitude = latitude;
    feedback.longitude = longitude;
  }

  return feedback;
}

export function publicFeedbackTarget(feedback) {
  if (feedback.scope === 'system') return '';
  if (feedback.scope === 'place') return feedback.placeId;
  return `${Number(feedback.latitude).toFixed(6)},${Number(feedback.longitude).toFixed(6)}`;
}

export function publicAuthorName(item) {
  if (item.is_anonymous) {
    const alias = (item.author
      ? item.author.anonymous_name
      : item.anonymous_name)?.trim();
    return alias ? `${alias} (ẩn danh)` : 'Người dùng ẩn danh';
  }
  const name = item.author?.display_name?.trim()
    || item.author_name?.trim()
    || 'Người dùng Vi Vu';
  const email = item.author_email?.trim();
  return email ? `${name} (${email})` : name;
}

export function providerDisplayName(metadata = {}, email = '') {
  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const familyName = clean(metadata.family_name || metadata.last_name || metadata.surname);
  const givenName = clean(metadata.given_name || metadata.first_name);
  const structuredName = clean([familyName, givenName].filter(Boolean).join(' '));
  const providerName = structuredName
    || clean(metadata.full_name)
    || clean(metadata.name)
    || clean(email).split('@')[0];
  return providerName || 'bạn';
}

export function mergeVisibleFeedback(publicItems, ownItems) {
  const items = new Map(
    publicItems.filter(item => !item.deleted_at).map(item => [item.id, item])
  );
  for (const item of ownItems) {
    if (!item.deleted_at
      && ['pending', 'approved', 'resolved'].includes(item.status)
      && !items.has(item.id)) {
      items.set(item.id, item);
    }
  }
  return [...items.values()].sort((a, b) =>
    new Date(b.created_at).valueOf() - new Date(a.created_at).valueOf());
}

export function feedbackMarkerVisible(item, viewerId) {
  if (!item || item.deleted_at || item.scope === 'system' || item.status === 'rejected') return false;
  if (item.status === 'pending') return Boolean(viewerId && item.author_id === viewerId);
  if (['approved', 'resolved'].includes(item.status)) {
    return item.visibility !== 'private' || Boolean(viewerId && item.author_id === viewerId);
  }
  return false;
}

export function feedbackSubmissionMessage(status, visibility) {
  if (visibility === 'private') return 'Đã gửi riêng cho quản trị viên.';
  return status === 'approved'
    ? 'Đã đăng công khai. Cảm ơn bạn đã góp ý.'
    : 'Đã gửi và đang chờ duyệt. Cảm ơn bạn đã góp ý.';
}

export function commentSubmissionMessage(status) {
  return status === 'approved'
    ? 'Đã đăng bình luận.'
    : 'Đã gửi bình luận và đang chờ duyệt.';
}
