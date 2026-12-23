import { paginateItems } from './admin-domain.js';
import {
  countReviewStatus,
  filterKnowledgeAdmin,
  getBulkApprovalCandidates,
  validateArticleDraft,
  validateQuizDraft
} from './knowledge-domain.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';

const statusLabels = { pending: 'Chờ duyệt', approved: 'Đã duyệt', retired: 'Ngưng dùng' };
const filters = [['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['retired', 'Ngưng dùng'], ['', 'Tất cả']];
const articleColumns = 'id,title,topic,body,place_ids,sources,review_status,reviewed_at,updated_at';
const quizColumns = 'id,article_id,question,choices,answer,explanation,review_status,reviewed_at,updated_at';
const letters = ['A', 'B', 'C', 'D'];
const missLimit = 50;

const icons = {
  check: '<path d="m5 12 5 5 9-10"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13 7 4 4"/>',
  checks: '<path d="m2 12 5 5 9-10M12 16l1 1 9-10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>'
};
const icon = name => `<svg class="admin-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');
const date = value => (value ? new Date(value).toLocaleString('vi-VN') : '');
const button = (label, iconName, data, variant = 'secondary', disabled = false) =>
  `<button type="button" class="ui-button ui-button--${variant} ui-button--small" ${data} ${disabled ? 'disabled' : ''}>${icon(iconName)}${label}</button>`;

// Reviews quiz/story drafts stored in Supabase. RLS limits reads and edits to admins;
// triggers stamp the reviewer, rebuild search text and drop stale embeddings.
export function createKnowledgeAdmin({ client, container, onChange = () => {} }) {
  const state = {
    articles: [],
    quiz: [],
    misses: [],
    missError: '',
    missesOpen: false,
    error: '',
    status: 'pending',
    query: '',
    page: 1,
    pageSize: 10,
    open: new Set(),
    editing: null,
    busy: false,
    bulkConfirming: false
  };

  async function load() {
    const [articles, quiz, misses] = await Promise.all([
      client.from('knowledge_articles').select(articleColumns).order('id'),
      client.from('knowledge_quiz').select(quizColumns).order('id'),
      client.from('knowledge_bot_misses').select('id,question,place_id,created_at')
        .is('resolved_at', null).order('created_at', { ascending: false }).limit(missLimit)
    ]);
    const error = articles.error || quiz.error;
    state.error = error ? supabaseErrorMessage(error) : '';
    state.articles = articles.data ?? [];
    state.quiz = quiz.data ?? [];
    state.misses = misses.data ?? [];
    state.missError = misses.error ? supabaseErrorMessage(misses.error) : '';
    onChange();
    return state.error;
  }

  const pendingCount = () => [...state.articles, ...state.quiz]
    .filter(item => item.review_status === 'pending').length;

  function render() {
    container.innerHTML = `
      <div class="review-filterbar knowledge-filterbar">
        <div class="review-filter-group" role="group" aria-label="Lọc theo trạng thái">
          <span>Trạng thái</span>
          ${filters.map(([key, label]) => `<button type="button" data-knowledge-filter="${key}"
            aria-pressed="${state.status === key}">${label}</button>`).join('')}
        </div>
        <label class="knowledge-search">
          ${icon('search')}
          <span class="visually-hidden">Tìm tư liệu</span>
          <input type="search" data-knowledge-search placeholder="Tìm tiêu đề, nội dung, câu hỏi…"
            value="${escapeHtml(state.query)}">
        </label>
      </div>
      <div class="knowledge-review-summary">
        <p class="knowledge-summary" data-knowledge-summary></p>
        <div class="knowledge-bulk-all" data-knowledge-bulk-all></div>
      </div>
      <div data-knowledge-misses></div>
      <div data-knowledge-list></div>`;
    renderList();
  }

  function renderMisses() {
    const box = container.querySelector('[data-knowledge-misses]');
    if (!box) return;
    if (state.missError || !state.misses.length) {
      box.innerHTML = state.missError
        ? `<p class="knowledge-summary">Chưa tải được câu hỏi @Sen chưa trả lời: ${escapeHtml(state.missError)}</p>`
        : '';
      return;
    }
    const count = state.misses.length >= missLimit ? `${missLimit}+` : state.misses.length;
    box.innerHTML = `
      <details class="knowledge-misses" data-knowledge-misses-details ${state.missesOpen ? 'open' : ''}>
        <summary>@Sen chưa trả lời được ${count} câu hỏi — gợi ý bài nên viết thêm</summary>
        <ul>
          ${state.misses.map(miss => `<li>
            <div>
              <strong>${escapeHtml(miss.question)}</strong>
              <small>${date(miss.created_at)}${miss.place_id ? ` · đang xem ${escapeHtml(miss.place_id)}` : ''}</small>
            </div>
            ${button('Đã xử lý', 'check', `data-knowledge-miss="${miss.id}"`, 'secondary', state.busy)}
          </li>`).join('')}
        </ul>
      </details>`;
  }

  async function resolveMiss(id) {
    await run(async () => {
      const { error } = await client.from('knowledge_bot_misses')
        .update({ resolved_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
      state.misses = state.misses.filter(miss => miss.id !== id);
      toast.success('Đã đánh dấu xử lý câu hỏi này.');
    });
  }

  function renderList() {
    const list = container.querySelector('[data-knowledge-list]');
    if (!list) return;
    renderMisses();
    const articleCounts = countReviewStatus(state.articles);
    const quizCounts = countReviewStatus(state.quiz);
    container.querySelector('[data-knowledge-summary]').textContent =
      `Bài: ${articleCounts.pending} chờ duyệt · ${articleCounts.approved} đã duyệt · ${articleCounts.retired} ngưng dùng. `
      + `Câu đố: ${quizCounts.pending} chờ duyệt · ${quizCounts.approved} đã duyệt · ${quizCounts.retired} ngưng dùng. `
      + 'Chỉ nội dung đã duyệt mới tới @Sen và hướng dẫn viên.';
    const candidates = getBulkApprovalCandidates(state.articles, state.quiz);
    const bulkCount = candidates.articleIds.length + candidates.quizIds.length;
    container.querySelector('[data-knowledge-bulk-all]').innerHTML = bulkCount && !state.editing
      ? `${button(`Duyệt tất cả (${bulkCount})`, 'checks', 'data-knowledge-approve-all', 'primary',
        state.busy || state.bulkConfirming)}
        <span>${candidates.articleIds.length} bài · ${candidates.quizIds.length} câu đố đủ điều kiện</span>`
      : '';
    if (state.error) {
      list.innerHTML = `<p class="empty">Không tải được tư liệu: ${escapeHtml(state.error)}</p>`;
      return;
    }
    const groups = filterKnowledgeAdmin(state.articles, state.quiz, { status: state.status, query: state.query });
    const paged = paginateItems(groups, state.page, state.pageSize);
    state.page = paged.page;
    list.innerHTML = `
      <div class="review-list-toolbar"><span>${groups.length} bài phù hợp · Trang ${paged.page}/${paged.pageCount}</span></div>
      <div class="review-list">
        ${paged.items.map(articleMarkup).join('')
          || `<p class="empty">${state.articles.length
            ? 'Không có tư liệu phù hợp bộ lọc.'
            : 'Chưa có tư liệu. Chạy npm run knowledge:seed:dev để nạp bản nháp.'}</p>`}
      </div>
      ${paged.pageCount > 1 ? `
        <nav class="review-pagination" aria-label="Phân trang tư liệu">
          <button type="button" data-knowledge-page="${paged.page - 1}" ${paged.page === 1 ? 'disabled' : ''}>Trước</button>
          <span>Trang ${paged.page} / ${paged.pageCount}</span>
          <button type="button" data-knowledge-page="${paged.page + 1}" ${paged.page === paged.pageCount ? 'disabled' : ''}>Sau</button>
        </nav>` : ''}`;
  }

  function statusActions(kind, item) {
    const data = status => `data-knowledge-status="${status}" data-kind="${kind}" data-id="${escapeHtml(item.id)}"`;
    const actions = [];
    if (item.review_status !== 'approved') actions.push(button('Duyệt', 'check', data('approved'), 'primary'));
    if (item.review_status === 'approved') actions.push(button('Bỏ duyệt', 'undo', data('pending')));
    if (item.review_status === 'retired') actions.push(button('Đưa về chờ duyệt', 'undo', data('pending')));
    else actions.push(button('Ngưng dùng', 'archive', data('retired'), 'danger'));
    actions.push(button('Sửa', 'edit', `data-knowledge-edit="${kind}" data-id="${escapeHtml(item.id)}"`, 'ghost'));
    return actions.join('');
  }

  function isEditing(kind, id) {
    return state.editing?.kind === kind && state.editing.id === id;
  }

  function articleMarkup({ article, quiz }) {
    const pendingQuiz = quiz.filter(question => question.review_status === 'pending').length;
    const open = state.open.has(article.id) || quiz.some(question => isEditing('quiz', question.id));
    return `
      <article class="review-card knowledge-card" data-article="${escapeHtml(article.id)}">
        <div class="review-title-row">
          <h2>${escapeHtml(article.title)}</h2>
          <div class="review-card-controls knowledge-actions">
            ${isEditing('article', article.id) ? '' : statusActions('article', article)}
          </div>
        </div>
        <div class="review-card-summary">
          <span class="status knowledge-status-${article.review_status}">${statusLabels[article.review_status]}</span>
          <span>${escapeHtml(article.topic)}</span>
          <code>${escapeHtml(article.id)}</code>
          ${article.reviewed_at ? `<span>Duyệt lúc ${escapeHtml(date(article.reviewed_at))}</span>` : ''}
        </div>
        <div class="review-card-body">
          ${isEditing('article', article.id) ? articleForm(article) : `<p>${escapeHtml(article.body)}</p>`}
          <ul class="knowledge-sources" aria-label="Nguồn đối chiếu">
            ${(article.sources ?? []).filter(source => /^https:\/\//.test(source?.url ?? '')).map(source => `
              <li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(source.title)}">
                ${icon('link')}${escapeHtml(source.publisher || source.title)}</a></li>`).join('')}
          </ul>
          <details class="knowledge-quiz" data-quiz-details="${escapeHtml(article.id)}" ${open ? 'open' : ''}>
            <summary>
              <span>${quiz.length} câu đố${pendingQuiz ? ` · ${pendingQuiz} chờ duyệt` : ''}</span>
            </summary>
            ${article.review_status === 'approved' && pendingQuiz
              ? `<div class="knowledge-bulk">${button(`Duyệt ${pendingQuiz} câu đố chờ`, 'checks',
                `data-knowledge-approve-quiz="${escapeHtml(article.id)}"`, 'primary')}</div>`
              : article.review_status !== 'approved' && pendingQuiz
                ? '<p class="knowledge-hint">Duyệt bài trước, rồi mới duyệt được câu đố của bài.</p>'
                : ''}
            <ol class="knowledge-quiz-list">${quiz.map(questionMarkup).join('')}</ol>
          </details>
        </div>
      </article>`;
  }

  function questionMarkup(question) {
    if (isEditing('quiz', question.id)) return `<li class="knowledge-question">${quizForm(question)}</li>`;
    return `
      <li class="knowledge-question">
        <div class="knowledge-question-head">
          <strong>${escapeHtml(question.question)}</strong>
          <span class="status knowledge-status-${question.review_status}">${statusLabels[question.review_status]}</span>
        </div>
        <ol class="knowledge-choices" type="A">
          ${question.choices.map((choice, index) => `<li class="${index === question.answer ? 'is-answer' : ''}">
            ${escapeHtml(choice)}${index === question.answer ? ' <b>(đáp án)</b>' : ''}</li>`).join('')}
        </ol>
        <p class="knowledge-explanation">${escapeHtml(question.explanation)}</p>
        <div class="knowledge-actions">${statusActions('quiz', question)}</div>
      </li>`;
  }

  function articleForm(article) {
    return `
      <form class="knowledge-form" data-knowledge-form="article" data-id="${escapeHtml(article.id)}">
        <label>Tiêu đề <small>(3–120 ký tự)</small>
          <input name="title" required minlength="3" maxlength="120" value="${escapeHtml(article.title)}"></label>
        <label>Nội dung <small>(80–1200 ký tự)</small>
          <textarea name="body" required minlength="80" maxlength="1200" rows="8">${escapeHtml(article.body)}</textarea></label>
        ${formActions()}
      </form>`;
  }

  function quizForm(question) {
    return `
      <form class="knowledge-form" data-knowledge-form="quiz" data-id="${escapeHtml(question.id)}">
        <label>Câu hỏi <small>(5–200 ký tự)</small>
          <input name="question" required minlength="5" maxlength="200" value="${escapeHtml(question.question)}"></label>
        <fieldset>
          <legend>Lựa chọn · chọn nút tròn ở đáp án đúng</legend>
          ${question.choices.map((choice, index) => `
            <div class="knowledge-choice-input">
              <input type="radio" name="answer" value="${index}" aria-label="Đáp án đúng là ${letters[index]}"
                ${index === question.answer ? 'checked' : ''}>
              <label>${letters[index]}
                <input name="choice-${index}" required maxlength="120" value="${escapeHtml(choice)}"></label>
            </div>`).join('')}
        </fieldset>
        <label>Giải thích <small>(5–300 ký tự)</small>
          <textarea name="explanation" required minlength="5" maxlength="300" rows="3">${escapeHtml(question.explanation)}</textarea></label>
        ${formActions()}
      </form>`;
  }

  function formActions() {
    return `<div class="knowledge-actions">
      <button type="submit" class="ui-button ui-button--primary ui-button--small">${icon('check')}Lưu</button>
      <button type="button" class="ui-button ui-button--ghost ui-button--small" data-knowledge-cancel>Hủy</button>
    </div>
    <p class="knowledge-hint">Sửa nội dung đã duyệt sẽ ghi bạn là người duyệt mới.</p>`;
  }

  const table = kind => (kind === 'article' ? 'knowledge_articles' : 'knowledge_quiz');
  const items = kind => (kind === 'article' ? state.articles : state.quiz);
  const columns = kind => (kind === 'article' ? articleColumns : quizColumns);

  async function update(kind, id, values) {
    const { data, error } = await client.from(table(kind)).update(values).eq('id', id)
      .select(columns(kind)).single();
    if (error) throw error;
    const list = items(kind);
    list[list.findIndex(item => item.id === id)] = data;
    return data;
  }

  async function run(task) {
    if (state.busy) return;
    state.busy = true;
    container.setAttribute('aria-busy', 'true');
    try {
      await task();
    } catch (error) {
      toast.error(supabaseErrorMessage(error));
    } finally {
      state.busy = false;
      container.removeAttribute('aria-busy');
      onChange();
      renderList();
    }
  }

  async function setStatus(kind, id, status) {
    const item = items(kind).find(entry => entry.id === id);
    if (!item) return;
    if (status === 'retired' && !(await toast.confirm(
      `Ngưng dùng ${kind === 'article' ? 'bài' : 'câu đố'} này? Có thể đưa về chờ duyệt sau.`,
      { confirmLabel: 'Ngưng dùng', cancelLabel: 'Giữ lại' }
    ))) return;
    await run(async () => {
      await update(kind, id, { review_status: status });
      const subject = kind === 'article' ? 'bài' : 'câu đố';
      toast.success(status === 'approved'
        ? `Đã duyệt ${subject}. @Sen và hướng dẫn viên dùng được ngay.`
        : status === 'retired' ? `Đã ngưng dùng ${subject}.` : `Đã đưa ${subject} về chờ duyệt.`);
    });
  }

  async function approveQuiz(articleId) {
    const pending = state.quiz.filter(question =>
      question.article_id === articleId && question.review_status === 'pending');
    if (!pending.length) return;
    await run(async () => {
      const { data, error } = await client.from('knowledge_quiz').update({ review_status: 'approved' })
        .in('id', pending.map(question => question.id)).select(quizColumns);
      if (error) throw error;
      for (const row of data ?? []) state.quiz[state.quiz.findIndex(item => item.id === row.id)] = row;
      toast.success(`Đã duyệt ${data?.length ?? 0} câu đố.`);
    });
  }

  async function approveAll() {
    if (state.busy || state.bulkConfirming) return;
    const candidates = getBulkApprovalCandidates(state.articles, state.quiz);
    if (!candidates.articleIds.length && !candidates.quizIds.length) return;
    state.bulkConfirming = true;
    renderList();
    let approved;
    try {
      approved = await toast.confirm(
        `Duyệt ${candidates.articleIds.length} bài và ${candidates.quizIds.length} câu đố đang chờ? `
          + 'Bài sẽ được duyệt trước; câu đố thuộc bài đã hoặc vừa được duyệt sẽ được duyệt tiếp. '
          + 'Câu đố thuộc bài ngưng dùng vẫn giữ nguyên.',
        { confirmLabel: 'Duyệt tất cả', cancelLabel: 'Xem lại' }
      );
    } finally {
      state.bulkConfirming = false;
      renderList();
    }
    if (!approved) return;

    await run(async () => {
      let articleCount = 0;
      if (candidates.articleIds.length) {
        const { data, error } = await client.from('knowledge_articles')
          .update({ review_status: 'approved' })
          .in('id', candidates.articleIds).eq('review_status', 'pending').select(articleColumns);
        if (error) throw error;
        for (const row of data ?? []) state.articles[state.articles.findIndex(item => item.id === row.id)] = row;
        articleCount = data?.length ?? 0;
      }

      const approvedArticleIds = new Set(state.articles
        .filter(article => article.review_status === 'approved').map(article => article.id));
      const quizIds = state.quiz.filter(question => question.review_status === 'pending'
        && approvedArticleIds.has(question.article_id)).map(question => question.id);
      let quizCount = 0;
      if (quizIds.length) {
        const { data, error } = await client.from('knowledge_quiz').update({ review_status: 'approved' })
          .in('id', quizIds).eq('review_status', 'pending').select(quizColumns);
        if (error) {
          if (articleCount) {
            toast.error(`Đã duyệt ${articleCount} bài, nhưng chưa duyệt được câu đố: ${supabaseErrorMessage(error)}`);
            return;
          }
          throw error;
        }
        for (const row of data ?? []) state.quiz[state.quiz.findIndex(item => item.id === row.id)] = row;
        quizCount = data?.length ?? 0;
      }
      toast.success(`Đã duyệt ${articleCount} bài và ${quizCount} câu đố.`);
    });
  }

  async function save(form) {
    const kind = form.dataset.knowledgeForm;
    const id = form.dataset.id;
    const fields = new FormData(form);
    const values = kind === 'article'
      ? { title: String(fields.get('title')).trim(), body: String(fields.get('body')).trim() }
      : {
          question: String(fields.get('question')).trim(),
          choices: letters.map((_, index) => String(fields.get(`choice-${index}`)).trim()),
          answer: Number(fields.get('answer')),
          explanation: String(fields.get('explanation')).trim()
        };
    const errors = kind === 'article' ? validateArticleDraft(values) : validateQuizDraft(values);
    if (errors.length) {
      toast.warning(errors.join(' '));
      return;
    }
    await run(async () => {
      await update(kind, id, values);
      state.editing = null;
      toast.success('Đã lưu thay đổi.');
    });
  }

  container.addEventListener('click', event => {
    const target = event.target.closest('button, summary');
    if (!target || !container.contains(target)) return;
    if (target.dataset.knowledgeFilter !== undefined) {
      state.status = target.dataset.knowledgeFilter;
      state.page = 1;
      container.querySelectorAll('[data-knowledge-filter]').forEach(item =>
        item.setAttribute('aria-pressed', String(item === target)));
      renderList();
    } else if (target.dataset.knowledgePage) {
      state.page = Number(target.dataset.knowledgePage);
      renderList();
      container.scrollIntoView({ block: 'start' });
    } else if (target.dataset.knowledgeStatus) {
      setStatus(target.dataset.kind, target.dataset.id, target.dataset.knowledgeStatus);
    } else if (target.dataset.knowledgeApproveQuiz) {
      approveQuiz(target.dataset.knowledgeApproveQuiz);
    } else if (target.dataset.knowledgeApproveAll !== undefined) {
      approveAll();
    } else if (target.dataset.knowledgeMiss) {
      resolveMiss(Number(target.dataset.knowledgeMiss));
    } else if (target.dataset.knowledgeEdit) {
      state.editing = { kind: target.dataset.knowledgeEdit, id: target.dataset.id };
      renderList();
      container.querySelector('[data-knowledge-form] input')?.focus();
    } else if (target.dataset.knowledgeCancel !== undefined) {
      state.editing = null;
      renderList();
    }
  });
  container.addEventListener('toggle', event => {
    if (event.target.dataset?.knowledgeMissesDetails !== undefined) {
      state.missesOpen = event.target.open;
      return;
    }
    const id = event.target.dataset?.quizDetails;
    if (!id) return;
    if (event.target.open) state.open.add(id);
    else state.open.delete(id);
  }, true);
  container.addEventListener('submit', event => {
    const form = event.target.closest('[data-knowledge-form]');
    if (!form) return;
    event.preventDefault();
    save(form);
  });
  container.addEventListener('input', event => {
    if (!event.target.matches('[data-knowledge-search]')) return;
    state.query = event.target.value;
    state.page = 1;
    renderList();
  });

  return { load, render, pendingCount };
}
