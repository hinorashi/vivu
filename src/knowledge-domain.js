import { foldVietnamese } from '../supabase/functions/_shared/knowledge-text.js';

export {
  botName,
  botQuestion,
  fallbackAnswer,
  foldVietnamese,
  mentionsBot,
  searchTerms
} from '../supabase/functions/_shared/knowledge-text.js';

export const reviewStatuses = Object.freeze(['pending', 'approved', 'retired']);
export const quizRoundSize = 5;

const sameIds = values => new Set(values).size === values.length;
const text = (value, min, max) => typeof value === 'string'
  && value.trim().length >= min && [...value].length <= max;
const mojibake = /Ã.|Â.|Ä.|á».|áº./;

export function validateArticleDraft({ title, body }) {
  const errors = [];
  if (!text(title, 3, 120)) errors.push('Tiêu đề cần 3–120 ký tự.');
  if (!text(body, 80, 1200)) errors.push('Nội dung cần 80–1200 ký tự.');
  return errors;
}

export function validateQuizDraft({ question, choices, answer, explanation }) {
  const errors = [];
  if (!text(question, 5, 200)) errors.push('Câu hỏi cần 5–200 ký tự.');
  const trimmed = Array.isArray(choices) ? choices.map(choice => String(choice ?? '').trim()) : [];
  if (trimmed.length !== 4 || !trimmed.every(choice => text(choice, 1, 120)) || new Set(trimmed).size !== 4) {
    errors.push('Cần đúng 4 lựa chọn khác nhau, mỗi lựa chọn 1–120 ký tự.');
  }
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) errors.push('Hãy chọn đáp án đúng.');
  if (!text(explanation, 5, 300)) errors.push('Giải thích cần 5–300 ký tự.');
  return errors;
}

export function validateLocalFactDraft({ body }) {
  if (!text(body, 5, 500) || /[\r\n]/.test(String(body))) {
    return ['Mỗi thông tin bản địa cần một câu 5–500 ký tự, không xuống dòng.'];
  }
  return [];
}

export const localFactBatchLimit = 50;

export function parseLocalFactBatch(value) {
  return String(value ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function validateLocalFactBatch({ body }) {
  const facts = parseLocalFactBatch(body);
  if (!facts.length) return ['Nhập ít nhất một câu thông tin bản địa.'];
  if (facts.length > localFactBatchLimit) {
    return [`Mỗi lần thêm tối đa ${localFactBatchLimit} câu bản địa.`];
  }
  for (const [index, fact] of facts.entries()) {
    const errors = validateLocalFactDraft({ body: fact });
    if (errors.length) return [`Dòng ${index + 1}: ${errors[0]}`];
  }
  return [];
}

export function validateKnowledge({ sources, articles, quiz }) {
  const errors = [];
  const sourceIds = new Set(sources.map(source => source.id));
  const articleIds = new Set(articles.map(article => article.id));

  if (!sameIds(sources.map(source => source.id))) errors.push('Trùng id nguồn.');
  if (!sameIds(articles.map(article => article.id))) errors.push('Trùng id bài viết.');
  if (!sameIds(quiz.map(question => question.id))) errors.push('Trùng id câu đố.');

  for (const source of sources) {
    if (!text(source.title, 3, 300) || !text(source.publisher, 3, 200)) {
      errors.push(`Nguồn ${source.id} thiếu tiêu đề hoặc đơn vị đăng.`);
    }
    if (!/^https:\/\//.test(source.url ?? '')) errors.push(`Nguồn ${source.id} cần URL https.`);
  }

  for (const item of [...articles, ...quiz]) {
    if (!reviewStatuses.includes(item.review?.status)) {
      errors.push(`${item.id} có trạng thái duyệt không hợp lệ.`);
    } else if (item.review.status === 'approved' && (!item.review.reviewer || !item.review.reviewed_at)) {
      errors.push(`${item.id} đã duyệt nhưng thiếu người duyệt hoặc thời điểm duyệt.`);
    }
    if (mojibake.test(JSON.stringify(item))) errors.push(`${item.id} có chuỗi lỗi mã hóa.`);
  }

  for (const article of articles) {
    if (!/^[a-z0-9-]+$/.test(article.id)) errors.push(`Id bài ${article.id} không hợp lệ.`);
    for (const error of validateArticleDraft(article)) errors.push(`Bài ${article.id}: ${error}`);
    if (!Array.isArray(article.place_ids)) errors.push(`Bài ${article.id} cần place_ids.`);
    if (!article.source_ids?.length) errors.push(`Bài ${article.id} chưa có nguồn.`);
    for (const sourceId of article.source_ids ?? []) {
      if (!sourceIds.has(sourceId)) errors.push(`Bài ${article.id} dẫn nguồn lạ ${sourceId}.`);
    }
  }

  for (const question of quiz) {
    if (!articleIds.has(question.article_id)) {
      errors.push(`Câu ${question.id} trỏ tới bài lạ ${question.article_id}.`);
    }
    for (const error of validateQuizDraft(question)) errors.push(`Câu ${question.id}: ${error}`);
  }
  return errors;
}

const https = value => typeof value === 'string' && /^https:\/\//.test(value);

// The guide RPC returns approved items without answers; drop anything malformed before rendering.
export function normalizeGuideContent(data) {
  const articles = (Array.isArray(data?.articles) ? data.articles : [])
    .filter(article => article && typeof article.id === 'string'
      && typeof article.title === 'string' && typeof article.body === 'string')
    .map(article => ({
      id: article.id,
      title: article.title,
      body: article.body,
      place_ids: Array.isArray(article.place_ids) ? article.place_ids : [],
      sources: (Array.isArray(article.sources) ? article.sources : [])
        .filter(source => source && https(source.url))
        .map(source => ({
          title: String(source.title ?? source.url),
          publisher: String(source.publisher ?? source.title ?? source.url),
          url: source.url
        }))
    }));
  const articleIds = new Set(articles.map(article => article.id));
  const quiz = (Array.isArray(data?.quiz) ? data.quiz : [])
    .filter(question => question && typeof question.id === 'string'
      && articleIds.has(question.article_id) && typeof question.question === 'string'
      && Array.isArray(question.choices) && question.choices.length === 4)
    .map(({ id, article_id, question, choices }) => ({ id, article_id, question, choices: choices.map(String) }));
  return { articles, quiz };
}

export function countReviewStatus(items) {
  const counts = Object.fromEntries(reviewStatuses.map(status => [status, 0]));
  for (const item of items) if (item.review_status in counts) counts[item.review_status] += 1;
  return counts;
}

export function getBulkApprovalCandidates(articles, quiz) {
  const reviewableArticleIds = new Set(articles
    .filter(article => article.review_status === 'pending' || article.review_status === 'approved')
    .map(article => article.id));
  return {
    articleIds: articles.filter(article => article.review_status === 'pending').map(article => article.id),
    quizIds: quiz.filter(question => question.review_status === 'pending'
      && reviewableArticleIds.has(question.article_id)).map(question => question.id)
  };
}

// An article is listed under a status when it or one of its questions has that status,
// so pending questions of an approved article still show up in the review queue.
export function filterKnowledgeAdmin(articles, quiz, { status = 'pending', query = '' } = {}) {
  const needle = foldVietnamese(query).trim();
  const quizByArticle = new Map();
  for (const question of quiz) {
    if (!quizByArticle.has(question.article_id)) quizByArticle.set(question.article_id, []);
    quizByArticle.get(question.article_id).push(question);
  }
  return articles
    .map(article => ({ article, quiz: quizByArticle.get(article.id) ?? [] }))
    .filter(({ article, quiz: questions }) => (!status
      || article.review_status === status || questions.some(question => question.review_status === status)))
    .filter(({ article, quiz: questions }) => !needle || foldVietnamese([
      article.id, article.title, article.topic, article.body,
      ...questions.flatMap(question => [question.question, ...question.choices])
    ].join(' ')).includes(needle));
}

export function pickQuizRound(quiz, { count = quizRoundSize, random = Math.random } = {}) {
  const pool = [...quiz];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

export function quizResultMessage(correct, total) {
  if (total === 0) return 'Chưa có câu đố nào sẵn sàng.';
  if (correct === total) return `Tuyệt vời! Đúng cả ${total}/${total} câu. Bạn đúng là “thổ địa” Làng Sen!`;
  if (correct * 2 >= total) return `Giỏi lắm! Bạn đúng ${correct}/${total} câu. Thêm một vòng nữa nhé?`;
  return `Bạn đúng ${correct}/${total} câu. Nghe hướng dẫn viên kể thêm rồi thử lại nha!`;
}
