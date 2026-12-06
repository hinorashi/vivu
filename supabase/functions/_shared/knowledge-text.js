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

export function fallbackAnswer(question, articles) {
  if (!searchTerms(question).length) {
    return 'Sen đây! Bạn gõ “@Sen” kèm câu hỏi về Làng Sen, Hoàng Trù hay thời niên thiếu của Bác nhé.';
  }
  const article = articles.find(item => isConfidentMatch(question, item));
  if (!article) {
    return 'Sen chưa tìm thấy tư liệu đã duyệt cho câu này. Bạn thử hỏi về giếng Cốc, nhà cụ Nguyễn Sinh Sắc hay Hoàng Trù nhé!';
  }
  return `Theo tư liệu “${article.title}”: ${firstSentences(article.body, 2)}`;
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
