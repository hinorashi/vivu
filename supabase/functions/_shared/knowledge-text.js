// Shared by the browser bundle, Node scripts/tests and the chat-bot Edge Function.
export const botName = 'Sen';
export const botMentionPattern = /(^|[^\p{L}\p{N}_@])@sen(?![\p{L}\p{N}_])/iu;

const stopWords = new Set(`a ai alo anh ban bao bay cac cai cam chao cho chi co cua da dang day den
de do duoc em gi gioi ha hay hello hi hoi khi khong la len lam ma minh mot nao nay nhe nhi nho nhu
nhung o oi on roi sao sen ta the thi thieu toi tu va ve vay vi voi xin`.split(/\s+/));

export function foldVietnamese(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function mentionsBot(body) {
  return botMentionPattern.test(String(body ?? ''));
}

export function botQuestion(body) {
  return String(body ?? '')
    .replace(new RegExp(botMentionPattern.source, 'giu'), '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;!?-]+/, '')
    .trim();
}

export function searchTerms(question) {
  return [...new Set(foldVietnamese(question).split(' ')
    .filter(word => word.length > 1 && !stopWords.has(word)))];
}

// Enough overlap to quote an article verbatim when no language model is available.
export function isConfidentMatch(question, article) {
  const terms = searchTerms(question);
  if (!terms.length) return false;
  const haystack = new Set(foldVietnamese(`${article.title} ${article.body}`).split(' '));
  const hits = terms.filter(term => haystack.has(term)).length;
  return hits >= Math.min(2, terms.length) && hits * 2 >= terms.length;
}

const firstSentences = (text, count) => (String(text).match(/[^.!?…]+[.!?…]+["”)]*/g) ?? [text])
  .slice(0, count).map(sentence => sentence.trim()).join(' ');

/**
 * @param {string} question
 * @param {{ title: string, body: string, place_ids?: string[] }[]} articles
 * @param {{ place?: { id: string } | null, history?: { role: string, text: string }[] }} [context]
 */
export function fallbackAnswer(question, articles, { place = null, history = [] } = {}) {
  if (!searchTerms(question).length) {
    const linked = place && articles.find(article => (article.place_ids ?? []).includes(place.id));
    if (linked) return `Theo tư liệu “${linked.title}”: ${firstSentences(linked.body, 2)}`;
    return 'Sen đây! Bạn gõ “@Sen” kèm câu hỏi về Làng Sen, Hoàng Trù hay thời niên thiếu của Bác nhé.';
  }
  const previous = [...history].reverse().find(turn => turn.role === 'user')?.text;
  const article = articles.find(item => isConfidentMatch(question, item))
    ?? (previous ? articles.find(item => isConfidentMatch(`${previous} ${question}`, item)) : undefined);
  if (!article) {
    return 'Sen chưa tìm thấy tư liệu đã duyệt cho câu này. Bạn thử hỏi về giếng Cốc, nhà cụ Nguyễn Sinh Sắc hay Hoàng Trù nhé!';
  }
  return `Theo tư liệu “${article.title}”: ${firstSentences(article.body, 2)}`;
}

// Place context is sent by the browser, so keep only a short id/name pair before it reaches a prompt.
export function normalizeBotPlace(input) {
  const id = typeof input?.id === 'string' ? input.id.trim() : '';
  if (!/^[a-z0-9][a-z0-9/._-]{0,79}$/i.test(id)) return null;
  const name = String(input.name ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim();
  return { id, name: [...name].slice(0, 80).join('') || id };
}

// Below this size every approved article fits in the prompt, so retrieval can no longer miss one.
export function fitsFullContext(articles, maxChars) {
  return articles.reduce((sum, article) => sum + article.title.length + article.body.length, 0) <= maxChars;
}

// Place-linked articles go first so the model sees them early and the fallback can quote them.
/**
 * @template {{ place_ids?: string[] }} T
 * @param {T[]} articles
 * @param {{ id: string } | null} place
 * @returns {T[]}
 */
export function prioritizePlaceArticles(articles, place) {
  if (!place) return articles;
  const linked = article => (article.place_ids ?? []).includes(place.id);
  return [...articles.filter(linked), ...articles.filter(article => !linked(article))];
}

// Follow-ups such as "còn ông ấy thì sao?" borrow terms from the previous question for retrieval.
/**
 * @param {string} question
 * @param {{ role: string, text: string }[]} [history]
 */
export function followUpSearchText(question, history = []) {
  const previous = [...history].reverse().find(turn => turn.role === 'user')?.text ?? '';
  return [...new Set([...searchTerms(question), ...searchTerms(previous)])].join(' ');
}

/**
 * @param {{
 *   question: string,
 *   articles: { title: string, body: string }[],
 *   history?: { role: string, text: string }[],
 *   place?: { id: string, name: string } | null
 * }} input
 */
export function buildBotInput({ question, articles, history = [], place = null }) {
  const context = articles
    .map((article, index) => `[${index + 1}] ${article.title}\n${article.body}`)
    .join('\n\n');
  const parts = [`TƯ LIỆU:\n${context}`];
  if (history.length) {
    parts.push(`HỘI THOẠI TRƯỚC (chỉ để hiểu câu hỏi, không phải tư liệu):\n${history
      .map(turn => `${turn.role === 'user' ? 'Khách' : botName}: ${turn.text}`).join('\n')}`);
  }
  if (place) parts.push(`ĐIỂM KHÁCH ĐANG XEM: ${place.name}`);
  parts.push(`CÂU HỎI: ${question}`);
  return parts.join('\n\n');
}

// Providers without strict JSON mode may wrap the object in a code fence or add a sentence around it.
/**
 * @param {string | undefined | null} text
 * @param {number} articleCount
 * @returns {{ answer: string, used: number[] } | null}
 */
export function parseBotAnswer(text, articleCount) {
  const raw = String(text ?? '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const answer = typeof parsed?.answer === 'string' ? parsed.answer.trim() : '';
  if (!answer) return null;
  const used = [...new Set(Array.isArray(parsed.used) ? parsed.used : [])]
    .filter(index => Number.isInteger(index) && index >= 1 && index <= articleCount);
  return { answer, used };
}

export function uniqueSources(articles, limit = 3) {
  const seen = new Set();
  const sources = [];
  for (const article of articles) {
    for (const source of article.sources ?? []) {
      if (!source?.url || seen.has(source.url)) continue;
      seen.add(source.url);
      sources.push({ title: source.title, publisher: source.publisher, url: source.url });
      if (sources.length === limit) return sources;
    }
  }
  return sources;
}
