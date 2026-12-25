import { paginateItems } from './admin-domain.js';
import {
  countReviewStatus,
  filterKnowledgeAdmin,
  foldVietnamese,
  getBulkApprovalCandidates,
  localFactsCopyText,
  parseLocalFactBatch,
  validateArticleDraft,
  validateLocalFactBatch,
  validateLocalFactDraft,
  validateQuizDraft
} from './knowledge-domain.js';
import { supabaseConfig } from './supabase-config.js';
import { supabaseErrorMessage } from './supabase-error.js';
import { toast } from './toast.js';

const statusLabels = { pending: 'Chờ duyệt', approved: 'Đã duyệt', retired: 'Ngưng dùng' };
const filters = [['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['retired', 'Ngưng dùng'], ['', 'Tất cả']];
const articleColumns = 'id,title,topic,body,place_ids,sources,review_status,reviewed_at,updated_at';
const quizColumns = 'id,article_id,question,choices,answer,explanation,review_status,reviewed_at,updated_at';
const letters = ['A', 'B', 'C', 'D'];
const missLimit = 50;
const noteMaxLength = 1000;
// Mirrors notesMaxChars in supabase/functions/chat-bot: older notes beyond this stop reaching the prompt.
const notesPromptBudget = 8000;

const icons = {
  check: '<path d="m5 12 5 5 9-10"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13 7 4 4"/>',
  checks: '<path d="m2 12 5 5 9-10M12 16l1 1 9-10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/>',
  spark: '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
  note: '<path d="M5 4h14v12l-4 4H5Z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/>'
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
    localFacts: [],
    localFactError: '',
    factQuery: '',
    factDraft: '',
    factPage: 1,
    factPageSize: 8,
    editingFact: null,
    factRewrites: new Map(),
    misses: [],
    missError: '',
    missesOpen: false,
    selectedMisses: new Set(),
    missNote: '',
    notes: [],
    noteError: '',
    notesOpen: false,
    noteDraft: '',
    interactions: [],
    interactionError: '',
    interactionLoading: false,
    interactionFilter: 'all',
    interactionDays: 30,
    interactionCursors: [null],
    interactionHasMore: false,
    interactionTotal: 0,
    error: '',
    status: 'pending',
    query: '',
    page: 1,
    pageSize: 10,
    open: new Set(),
    editing: null,
    busy: false,
    bulkConfirming: false,
    llmChecking: false,
    llmCheck: null
  };

  async function load() {
    const [articles, quiz, localFacts, misses, notes, interactionError] = await Promise.all([
      client.from('knowledge_articles').select(articleColumns).order('id'),
      client.from('knowledge_quiz').select(quizColumns).order('id'),
      loadAllLocalFacts(),
      client.from('knowledge_bot_misses').select('id,question,place_id,created_at')
        .is('resolved_at', null).order('created_at', { ascending: false }).limit(missLimit),
      client.from('knowledge_bot_notes').select('id,body,created_at')
        .order('created_at', { ascending: false }).limit(100),
      loadInteractionPage({ reset: true, render: false })
    ]);
    const error = articles.error || quiz.error;
    state.error = error ? supabaseErrorMessage(error) : '';
    state.articles = articles.data ?? [];
    state.quiz = quiz.data ?? [];
    state.localFacts = localFacts.data ?? [];
    state.localFactError = localFacts.error ? supabaseErrorMessage(localFacts.error) : '';
    state.misses = misses.data ?? [];
    state.missError = misses.error ? supabaseErrorMessage(misses.error) : '';
    const openIds = new Set(state.misses.map(miss => miss.id));
    state.selectedMisses = new Set([...state.selectedMisses].filter(id => openIds.has(id)));
    state.notes = notes.data ?? [];
    state.noteError = notes.error ? supabaseErrorMessage(notes.error) : '';
    onChange();
    return [state.error, interactionError].filter(Boolean).join(' · ');
  }

  async function loadInteractionPage({ reset = false, next = false, previous = false, render = true } = {}) {
    if (state.interactionLoading) return '';
    let cursors = [...state.interactionCursors];
    if (reset) cursors = [null];
    else if (next) {
      const last = state.interactions.at(-1);
      if (!last) return '';
      cursors.push(last.id);
    } else if (previous && cursors.length > 1) cursors.pop();
    else if (previous) return '';

    state.interactionLoading = true;
    if (render) renderInteractions();
    const result = await client.rpc('admin_sen_interactions', {
      day_count: state.interactionDays,
      before_interaction_id: cursors.at(-1),
      page_size: 20,
      answer_filter: state.interactionFilter
    });
    state.interactionLoading = false;
    state.interactionCursors = cursors;
    state.interactionError = result.error ? supabaseErrorMessage(result.error) : '';
    if (!result.error) {
      state.interactions = result.data ?? [];
      state.interactionHasMore = Boolean(state.interactions[0]?.has_more);
      if (cursors.length === 1) state.interactionTotal = state.interactions[0]?.total_count ?? 0;
    }
    if (render) renderInteractions();
    return state.interactionError;
  }

  async function loadAllLocalFacts() {
    const rows = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const result = await client.from('knowledge_local_facts')
        .select('id,body,created_at,updated_at')
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (result.error) return { data: rows, error: result.error };
      rows.push(...(result.data ?? []));
      if ((result.data ?? []).length < pageSize) return { data: rows, error: null };
    }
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
      <div class="knowledge-llm-check" data-knowledge-llm></div>
      <div data-knowledge-interactions></div>
      <div data-knowledge-local-facts></div>
      <div data-knowledge-misses></div>
      <div data-knowledge-list></div>`;
    renderLlmCheck();
    renderList();
  }

  function renderLlmCheck() {
    const box = container.querySelector('[data-knowledge-llm]');
    if (!box) return;
    const result = state.llmCheck;
    const line = (ok, label, detail) =>
      `<li class="${ok ? 'is-ok' : 'is-error'}"><strong>${ok ? '✓' : '✕'} ${escapeHtml(label)}</strong> ${escapeHtml(detail)}</li>`;
    let details = '';
    if (result?.error) details = `<ul>${line(false, 'Lỗi', result.error)}</ul>`;
    else if (result) {
      const { llm, embedding } = result;
      details = `<ul>
        ${line(llm.ok, `LLM · ${result.provider} · ${result.model ?? 'chưa có model'}${result.api ? ` · ${result.api}` : ''}`,
          llm.ok
            ? `${llm.ms} ms${llm.webSources ? ` · ${llm.webSources} nguồn web` : ''} — “${llm.answer}”`
            : llm.error)}
        ${embedding.enabled
          ? line(embedding.ok, 'Embedding OpenAI', embedding.ok ? `${embedding.ms} ms` : embedding.error)
          : '<li><strong>– Embedding</strong> tắt (chỉ bật khi dùng OpenAI); @Sen tìm bằng full-text.</li>'}
      </ul>`;
    }
    box.innerHTML = `
      ${button(state.llmChecking ? 'Đang gọi LLM…' : 'Kiểm tra kết nối LLM', 'pulse',
        'data-knowledge-llm-check', 'secondary', state.llmChecking)}
      ${details}`;
  }

  async function readFunctionError(error) {
    const body = await error?.context?.json?.().catch(() => null);
    return body?.error || error?.message || 'Không gọi được function chat-bot.';
  }

  async function checkLlm() {
    if (state.llmChecking) return;
    state.llmChecking = true;
    renderLlmCheck();
    try {
      const { data, error } = await client.functions.invoke('chat-bot', { body: { action: 'llm-check' } });
      state.llmCheck = error ? { error: await readFunctionError(error) } : data;
    } catch (error) {
      state.llmCheck = { error: error?.message || String(error) };
    } finally {
      state.llmChecking = false;
      renderLlmCheck();
    }
    const result = state.llmCheck;
    if (result.error) toast.error(`Chưa kiểm tra được LLM: ${result.error}`);
    else if (result.llm.ok && (!result.embedding.enabled || result.embedding.ok)) {
      toast.success(`Kết nối LLM ổn rồi (${result.llm.ms} ms). Sen sẵn sàng!`);
    } else toast.warning('Kết nối LLM chưa ổn, xem chi tiết ngay dưới nút.');
  }

  function renderMisses() {
    const box = container.querySelector('[data-knowledge-misses]');
    if (!box) return;
    box.innerHTML = `${missesMarkup()}${notesMarkup()}`;
    syncMissSelection();
  }

  function renderInteractions() {
    const box = container.querySelector('[data-knowledge-interactions]');
    if (!box) return;
    const page = state.interactionCursors.length;
    const countLabel = state.interactionTotal
      ? `${state.interactionTotal} câu phù hợp · Trang ${page}`
      : `Trang ${page}`;
    const sourceLinks = sources => (Array.isArray(sources) ? sources : [])
      .filter(source => /^https:\/\//.test(source?.url ?? ''))
      .slice(0, 5)
      .map(source => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">
        ${escapeHtml(source.publisher || source.title || 'Nguồn đối chiếu')}</a>`)
      .join('');
    const rows = state.interactions.map(item => {
      const status = !item.answer
        ? ['pending', 'Chưa hoàn tất']
        : item.answered
          ? ['sourced', 'Có tư liệu']
          : ['fallback', 'Cần tối ưu'];
      const method = [
        item.via_gemini ? 'Gemini' : item.generated ? 'LLM' : 'Trả lời dự phòng',
        item.generated ? 'AI sinh nội dung' : null
      ].filter(Boolean).join(' · ');
      const links = sourceLinks(item.sources);
      const who = item.email && item.email !== item.display_name
        ? `${item.display_name} · ${item.email}`
        : item.display_name;
      return `
        <article class="knowledge-interaction">
          <div class="knowledge-interaction-head">
            <div>
              <strong>${escapeHtml(item.question)}</strong>
              <small>${escapeHtml(who)} · ${date(item.created_at)}${item.place_name
                ? ` · Đang xem ${escapeHtml(item.place_name)}` : ''}</small>
            </div>
            <span class="knowledge-interaction-status is-${status[0]}">${status[1]}</span>
          </div>
          ${item.answer
            ? `<div class="knowledge-interaction-answer">
                <span>Sen trả lời</span>
                <p>${escapeHtml(item.answer)}</p>
              </div>`
            : '<p class="knowledge-interaction-pending">Nhật ký đã nhận câu hỏi nhưng chưa lưu được câu trả lời.</p>'}
          <div class="knowledge-interaction-meta">
            <span>${escapeHtml(method)}</span>
            ${links ? `<span class="knowledge-interaction-sources">${links}</span>` : ''}
          </div>
        </article>`;
    }).join('');
    box.innerHTML = `
      <section class="knowledge-interactions" aria-labelledby="knowledge-interactions-title">
        <div class="knowledge-interaction-toolbar">
          <div>
            <strong id="knowledge-interactions-title">Câu hỏi khách gửi @Sen</strong>
            <p>Đọc lại câu hỏi và câu trả lời để biết Sen nên bổ sung tư liệu hay ghi chú ở đâu.</p>
          </div>
          <div class="knowledge-interaction-filters">
            <label>Thời gian
              <select data-sen-interaction-days ${state.interactionLoading ? 'disabled' : ''}>
                ${[[30, '30 ngày'], [90, '90 ngày'], [365, '1 năm'], [3660, 'Toàn bộ']]
                  .map(([value, label]) => `<option value="${value}" ${state.interactionDays === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <label>Câu trả lời
              <select data-sen-interaction-filter ${state.interactionLoading ? 'disabled' : ''}>
                ${[
                  ['all', 'Tất cả'],
                  ['sourced', 'Có tư liệu'],
                  ['fallback', 'Cần tối ưu'],
                  ['pending', 'Chưa hoàn tất']
                ].map(([value, label]) => `<option value="${value}" ${state.interactionFilter === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
          </div>
        </div>
        ${state.interactionLoading ? '<p class="knowledge-summary">Đang tải câu hỏi…</p>'
          : state.interactionError
            ? `<p class="knowledge-local-error">Chưa tải được nhật ký Sen: ${escapeHtml(state.interactionError)}</p>`
            : `<div class="knowledge-interaction-list">${rows || '<p class="empty">Chưa có câu hỏi phù hợp.</p>'}</div>
              <div class="knowledge-interaction-pagination">
                <span>${countLabel}</span>
                <div>
                  ${button('Trước', 'undo', 'data-sen-interaction-prev', 'secondary',
                    state.interactionCursors.length <= 1)}
                  ${button('Câu cũ hơn', 'search', 'data-sen-interaction-next', 'secondary',
                    !state.interactionHasMore)}
                </div>
              </div>`}
      </section>`;
  }

  function missesMarkup() {
    if (state.missError) {
      return `<p class="knowledge-summary">Chưa tải được câu hỏi @Sen chưa trả lời: ${escapeHtml(state.missError)}</p>`;
    }
    if (!state.misses.length) return '';
    const count = state.misses.length >= missLimit ? `${missLimit}+` : state.misses.length;
    return `
      <details class="knowledge-misses" data-knowledge-misses-details ${state.missesOpen ? 'open' : ''}>
        <summary>@Sen chưa trả lời được ${count} câu hỏi — viết thêm bài hoặc ghi chú cho Sen</summary>
        <label class="knowledge-miss-all">
          <input type="checkbox" data-knowledge-miss-all> Chọn tất cả
        </label>
        <ul>
          ${state.misses.map(miss => `<li>
            <label>
              <input type="checkbox" data-knowledge-miss-select="${miss.id}"
                ${state.selectedMisses.has(miss.id) ? 'checked' : ''}>
              <span>
                <strong>${escapeHtml(miss.question)}</strong>
                <small>${date(miss.created_at)}${miss.place_id ? ` · đang xem ${escapeHtml(miss.place_id)}` : ''}</small>
              </span>
            </label>
            ${button('Đã xử lý', 'check', `data-knowledge-miss="${miss.id}"`, 'secondary', state.busy)}
          </li>`).join('')}
        </ul>
        <form class="knowledge-note-form" data-knowledge-resolve-form>
          <label>
            <span>Ghi chú cho Sen (tùy chọn) — áp dụng cho mọi câu hỏi sau này, không chỉ các câu đã chọn</span>
            <textarea name="note" rows="2" maxlength="${noteMaxLength}" data-knowledge-miss-note
              placeholder="Ví dụ: Câu hỏi trêu đùa về đời tư của Sen thì đáp vui rằng Sen là trợ lý ảo, rồi gợi ý một điểm tham quan.">${escapeHtml(state.missNote)}</textarea>
          </label>
          <button type="submit" class="ui-button ui-button--primary ui-button--small" data-knowledge-resolve-selected
            disabled>${icon('checks')}<span data-knowledge-resolve-label>Xử lý câu đã chọn</span></button>
        </form>
      </details>`;
  }

  function notesMarkup() {
    if (state.noteError) {
      return `<p class="knowledge-summary">Chưa tải được ghi chú của Sen: ${escapeHtml(state.noteError)}</p>`;
    }
    const total = state.notes.reduce((sum, note) => sum + note.body.length, 0);
    return `
      <details class="knowledge-misses knowledge-notes" data-knowledge-notes-details ${state.notesOpen ? 'open' : ''}>
        <summary>Ghi chú chung cho @Sen (${state.notes.length}) — có hiệu lực ngay ở câu hỏi kế tiếp</summary>
        <p class="knowledge-note-hint">Sen đọc ghi chú như chỉ dẫn của ban quản trị. Đừng dán nguyên văn câu hỏi của khách vào đây.
          ${total > notesPromptBudget ? `Tổng ${total} ký tự, vượt ${notesPromptBudget}: ghi chú cũ nhất sẽ không tới được Sen.` : ''}</p>
        ${state.notes.length ? `<ul>
          ${state.notes.map(note => `<li>
            <span>
              <strong>${escapeHtml(note.body)}</strong>
              <small>${date(note.created_at)}</small>
            </span>
            ${button('Xóa', 'trash', `data-knowledge-note-delete="${note.id}"`, 'danger', state.busy)}
          </li>`).join('')}
        </ul>` : ''}
        <form class="knowledge-note-form" data-knowledge-note-form>
          <label>
            <span class="visually-hidden">Ghi chú mới</span>
            <textarea name="note" rows="2" maxlength="${noteMaxLength}" required data-knowledge-note-draft
              placeholder="Thêm ghi chú mới cho Sen…">${escapeHtml(state.noteDraft)}</textarea>
          </label>
          <button type="submit" class="ui-button ui-button--secondary ui-button--small"
            ${state.busy ? 'disabled' : ''}>${icon('note')}Thêm ghi chú</button>
        </form>
      </details>`;
  }

  function syncMissSelection() {
    const count = state.selectedMisses.size;
    const submit = container.querySelector('[data-knowledge-resolve-selected]');
    if (submit) submit.disabled = state.busy || !count;
    const label = container.querySelector('[data-knowledge-resolve-label]');
    if (label) label.textContent = count ? `Xử lý ${count} câu đã chọn` : 'Xử lý câu đã chọn';
    const all = container.querySelector('[data-knowledge-miss-all]');
    if (all) {
      all.checked = count > 0 && count === state.misses.length;
      all.indeterminate = count > 0 && count < state.misses.length;
    }
  }

  async function resolveMisses(ids, note) {
    await run(async () => {
      const { data, error } = await client.rpc('resolve_bot_misses', { miss_ids: ids, note_body: note || null });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      const resolved = new Set(ids);
      state.misses = state.misses.filter(miss => !resolved.has(miss.id));
      for (const id of ids) state.selectedMisses.delete(id);
      if (note) {
        state.missNote = '';
        state.noteDraft = '';
        if (result?.note_id) {
          state.notes = [{ id: result.note_id, body: note, created_at: new Date().toISOString() }, ...state.notes];
        }
      }
      const done = [];
      if (ids.length) done.push(`Đã xử lý ${result?.resolved_count ?? 0} câu hỏi`);
      if (result?.note_id) {
        done.push(ids.length ? 'Sen đọc ghi chú mới từ câu hỏi kế tiếp' : 'Đã thêm ghi chú, Sen đọc từ câu hỏi kế tiếp');
      }
      toast.success(`${done.join('. ')}.`);
    });
  }

  async function deleteNote(id) {
    if (!(await toast.confirmDelete('ghi chú này của Sen'))) return;
    await run(async () => {
      const { error } = await client.from('knowledge_bot_notes').delete().eq('id', id);
      if (error) throw error;
      state.notes = state.notes.filter(note => note.id !== id);
      toast.success('Đã xóa ghi chú. Sen không dùng nó nữa.');
    });
  }

  async function resolveMiss(id) {
    await run(async () => {
      const { error } = await client.from('knowledge_bot_misses')
        .update({ resolved_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
      state.misses = state.misses.filter(miss => miss.id !== id);
      state.selectedMisses.delete(id);
      toast.success('Đã đánh dấu xử lý câu hỏi này.');
    });
  }

  function renderLocalFacts() {
    const box = container.querySelector('[data-knowledge-local-facts]');
    if (!box) return;
    if (state.localFactError) {
      box.innerHTML = `<p class="knowledge-summary knowledge-local-error">Chưa tải được thông tin bản địa: ${escapeHtml(state.localFactError)}</p>`;
      return;
    }
    box.innerHTML = `
      <section class="knowledge-local-section" aria-labelledby="knowledge-local-title">
        <div class="knowledge-local-heading">
          <div>
            <strong id="knowledge-local-title">Thông tin bản địa cho @Sen</strong>
            <p>Mỗi dòng được lưu thành một câu riêng. Thêm, sửa hay xóa xong thì Sen dùng thay đổi ở câu hỏi kế tiếp.</p>
          </div>
          <div class="knowledge-local-tools">
            ${button('Chép tất cả', 'copy', 'data-knowledge-local-copy-all', 'secondary',
              !state.localFacts.length)}
            <label class="knowledge-search">
              ${icon('search')}
              <span class="visually-hidden">Tìm thông tin bản địa</span>
              <input type="search" data-knowledge-local-search placeholder="Tìm câu bản địa…"
                value="${escapeHtml(state.factQuery)}">
            </label>
          </div>
        </div>
        <form class="knowledge-local-add" data-knowledge-local-add>
          <label>
            <span class="visually-hidden">Thông tin bản địa mới</span>
            <textarea name="body" rows="3" required minlength="5" data-knowledge-fact-draft
              placeholder="Mỗi dòng một câu, có thể dán nhiều dòng.&#10;Ví dụ: Giếng Cốc trong làng gọi thân mật là giếng làng.&#10;Mùa sen nở, bà con thường ra hồ từ rất sớm.">${escapeHtml(state.factDraft)}</textarea>
          </label>
          <button type="submit" class="ui-button ui-button--primary ui-button--small"
            ${state.busy ? 'disabled' : ''}>${icon('note')}Lưu câu cho Sen</button>
        </form>
        <div data-knowledge-local-results></div>
      </section>`;
    renderLocalFactResults();
  }

  function renderLocalFactResults() {
    const box = container.querySelector('[data-knowledge-local-results]');
    if (!box) return;
    const needle = foldVietnamese(state.factQuery);
    const facts = state.localFacts.filter(fact => foldVietnamese(fact.body).includes(needle));
    const paged = paginateItems(facts, state.factPage, state.factPageSize);
    state.factPage = paged.page;
    box.innerHTML = `
      <div class="knowledge-local-list">
        ${paged.items.map(factMarkup).join('') || '<p class="empty">Chưa có câu bản địa nào phù hợp.</p>'}
      </div>
      ${paged.pageCount > 1 ? `
        <nav class="review-pagination" aria-label="Phân trang thông tin bản địa">
          <button type="button" data-knowledge-fact-page="${paged.page - 1}" ${paged.page === 1 ? 'disabled' : ''}>Trước</button>
          <span>${facts.length} câu · Trang ${paged.page} / ${paged.pageCount}</span>
          <button type="button" data-knowledge-fact-page="${paged.page + 1}" ${paged.page === paged.pageCount ? 'disabled' : ''}>Sau</button>
        </nav>` : `<p class="knowledge-local-count">${facts.length} câu bản địa</p>`}`;
  }

  function factMarkup(fact) {
    if (state.editingFact === fact.id) {
      return `
        <form class="knowledge-local-fact is-editing" data-knowledge-local-fact-form data-id="${fact.id}">
          <textarea name="body" rows="3" required minlength="5" maxlength="500">${escapeHtml(fact.body)}</textarea>
          <div class="knowledge-actions">
            <button type="submit" class="ui-button ui-button--primary ui-button--small">${icon('check')}Lưu câu</button>
            <button type="button" class="ui-button ui-button--ghost ui-button--small" data-knowledge-fact-cancel>Hủy</button>
          </div>
        </form>`;
    }
    const rewrite = state.factRewrites.get(fact.id);
    return `
      <article class="knowledge-local-fact">
        <p>${escapeHtml(fact.body)}</p>
        <div>
          <small>${date(fact.updated_at || fact.created_at)}</small>
          <div class="knowledge-actions">
            ${button('Chép', 'copy', `data-knowledge-local-copy="${fact.id}"`, 'secondary')}
            ${button(rewrite?.loading ? 'Đang viết lại…' : 'Viết lại AI', 'spark',
              `data-knowledge-fact-rewrite="${fact.id}"`, 'secondary', rewrite?.loading)}
            ${button('Sửa', 'edit', `data-knowledge-fact-edit="${fact.id}"`, 'ghost')}
            ${button('Xóa', 'trash', `data-knowledge-fact-delete="${fact.id}"`, 'danger')}
          </div>
        </div>
        ${rewrite ? `
          <section class="knowledge-local-rewrite" aria-live="polite" aria-label="So sánh câu gốc và câu AI viết lại">
            <div>
              <span>Câu hiện tại</span>
              <p>${escapeHtml(rewrite.original)}</p>
            </div>
            <div class="is-suggestion">
              <span>Đề xuất của AI</span>
              <p>${rewrite.rewrite ? escapeHtml(rewrite.rewrite)
                : rewrite.loading ? 'Sen đang thử diễn đạt lại…' : 'Chưa có phương án mới.'}</p>
            </div>
            ${rewrite.error ? `<p class="knowledge-local-rewrite-error">${escapeHtml(rewrite.error)}</p>` : ''}
            <div class="knowledge-local-rewrite-actions">
              ${button('Lưu câu mới', 'check', `data-knowledge-fact-rewrite-save="${fact.id}"`,
                'primary', rewrite.loading || !rewrite.rewrite)}
              ${button('Viết lại tiếp', 'spark', `data-knowledge-fact-rewrite-retry="${fact.id}"`,
                'secondary', rewrite.loading || !rewrite.rewrite)}
              ${button('Hủy', 'undo', `data-knowledge-fact-rewrite-cancel="${fact.id}"`, 'ghost', rewrite.loading)}
            </div>
          </section>` : ''}
      </article>`;
  }

  function renderList() {
    const list = container.querySelector('[data-knowledge-list]');
    if (!list) return;
    renderInteractions();
    renderLocalFacts();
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
            : `Chưa có tư liệu. Chạy npm run knowledge:seed:${supabaseConfig.profile} để nạp bản nháp.`}</p>`}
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

  async function addLocalFact(form) {
    const body = String(new FormData(form).get('body') ?? '');
    const errors = validateLocalFactBatch({ body });
    if (errors.length) {
      toast.warning(errors.join(' '));
      return;
    }
    await run(async () => {
      const facts = parseLocalFactBatch(body);
      const { data, error } = await client.from('knowledge_local_facts')
        .insert(facts.map(fact => ({ body: fact }))).select('id,body,created_at,updated_at');
      if (error) throw error;
      state.localFacts = [...(data ?? []), ...state.localFacts];
      state.factDraft = '';
      state.factPage = 1;
      toast.success(`Đã lưu ${data?.length ?? facts.length} câu bản địa. Sen dùng từ câu hỏi kế tiếp.`);
    });
  }

  async function updateLocalFact(form) {
    const id = Number(form.dataset.id);
    const body = String(new FormData(form).get('body') ?? '').trim();
    const errors = validateLocalFactDraft({ body });
    if (errors.length) {
      toast.warning(errors.join(' '));
      return;
    }
    await run(async () => {
      await updateLocalFactBody(id, body);
      toast.success('Đã cập nhật câu bản địa cho Sen.');
    });
  }

  async function updateLocalFactBody(id, body) {
    const { data, error } = await client.from('knowledge_local_facts')
      .update({ body }).eq('id', id).select('id,body,created_at,updated_at').single();
    if (error) throw error;
    const index = state.localFacts.findIndex(fact => fact.id === id);
    if (index >= 0) state.localFacts[index] = data;
    state.editingFact = null;
    state.factRewrites.delete(id);
    return data;
  }

  async function deleteLocalFact(id) {
    if (!(await toast.confirmDelete('câu bản địa này của Sen'))) return;
    await run(async () => {
      const { error } = await client.from('knowledge_local_facts').delete().eq('id', id);
      if (error) throw error;
      state.localFacts = state.localFacts.filter(fact => fact.id !== id);
      if (state.editingFact === id) state.editingFact = null;
      state.factRewrites.delete(id);
      toast.success('Đã xóa câu bản địa. Sen không dùng nó nữa.');
    });
  }

  async function copyLocalFacts(text, successMessage) {
    if (!text) {
      toast.warning('Chưa có câu bản địa để chép.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMessage);
    } catch (error) {
      console.error('Không chép được thông tin bản địa.', error);
      toast.error('Trình duyệt chưa cho chép vào clipboard. Bạn bôi đen nội dung rồi Ctrl + C nhé.');
    }
  }

  async function requestLocalFactRewrite(id) {
    const fact = state.localFacts.find(item => item.id === id);
    if (!fact) return;
    const current = state.factRewrites.get(id);
    const previous = current?.rewrite ?? '';
    state.factRewrites.set(id, {
      original: fact.body,
      rewrite: previous,
      error: '',
      loading: true
    });
    renderLocalFactResults();
    const { data, error } = await client.functions.invoke('chat-bot', {
      body: {
        action: 'rewrite-local-fact',
        body: fact.body,
        previous
      }
    });
    const active = state.factRewrites.get(id);
    if (!active) return;
    if (error) {
      const message = await readFunctionError(error);
      active.error = message;
      active.loading = false;
      renderLocalFactResults();
      toast.error(`Chưa viết lại được câu: ${message}`);
      return;
    }
    if (typeof data?.rewrite !== 'string' || !data.rewrite.trim()) {
      active.error = 'LLM chưa trả phương án hợp lệ.';
      active.loading = false;
      renderLocalFactResults();
      toast.error(active.error);
      return;
    }
    active.rewrite = data.rewrite.trim();
    active.loading = false;
    renderLocalFactResults();
    toast.success('Có bản viết lại để bạn đối chiếu rồi.');
  }

  async function saveLocalFactRewrite(id) {
    const rewrite = state.factRewrites.get(id)?.rewrite;
    const errors = validateLocalFactDraft({ body: rewrite });
    if (errors.length) {
      toast.warning(errors.join(' '));
      return;
    }
    await run(async () => {
      await updateLocalFactBody(id, rewrite);
      toast.success('Đã lưu câu viết lại. Sen dùng nội dung mới từ câu hỏi kế tiếp.');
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
    } else if (target.dataset.knowledgeLlmCheck !== undefined) {
      checkLlm();
    } else if (target.dataset.senInteractionPrev !== undefined) {
      loadInteractionPage({ previous: true });
    } else if (target.dataset.senInteractionNext !== undefined) {
      loadInteractionPage({ next: true });
    } else if (target.dataset.knowledgeMiss) {
      resolveMiss(Number(target.dataset.knowledgeMiss));
    } else if (target.dataset.knowledgeNoteDelete) {
      deleteNote(Number(target.dataset.knowledgeNoteDelete));
    } else if (target.dataset.knowledgeEdit) {
      state.editing = { kind: target.dataset.knowledgeEdit, id: target.dataset.id };
      renderList();
      container.querySelector('[data-knowledge-form] input')?.focus();
    } else if (target.dataset.knowledgeCancel !== undefined) {
      state.editing = null;
      renderList();
    } else if (target.dataset.knowledgeFactPage) {
      state.factPage = Number(target.dataset.knowledgeFactPage);
      renderFactsPage();
    } else if (target.dataset.knowledgeFactEdit) {
      state.editingFact = Number(target.dataset.knowledgeFactEdit);
      renderLocalFactResults();
      container.querySelector('[data-knowledge-local-fact-form] textarea')?.focus();
    } else if (target.dataset.knowledgeFactDelete) {
      deleteLocalFact(Number(target.dataset.knowledgeFactDelete));
    } else if (target.dataset.knowledgeFactCancel !== undefined) {
      state.editingFact = null;
      renderLocalFactResults();
    } else if (target.dataset.knowledgeLocalCopyAll !== undefined) {
      copyLocalFacts(
        localFactsCopyText(state.localFacts),
        `Đã chép ${state.localFacts.length} câu bản địa, sẵn sàng dán vào môi trường khác.`
      );
    } else if (target.dataset.knowledgeLocalCopy) {
      const fact = state.localFacts.find(item => item.id === Number(target.dataset.knowledgeLocalCopy));
      if (fact) copyLocalFacts(fact.body, 'Đã chép câu bản địa.');
    } else if (target.dataset.knowledgeFactRewrite) {
      requestLocalFactRewrite(Number(target.dataset.knowledgeFactRewrite));
    } else if (target.dataset.knowledgeFactRewriteRetry) {
      requestLocalFactRewrite(Number(target.dataset.knowledgeFactRewriteRetry));
    } else if (target.dataset.knowledgeFactRewriteSave) {
      saveLocalFactRewrite(Number(target.dataset.knowledgeFactRewriteSave));
    } else if (target.dataset.knowledgeFactRewriteCancel !== undefined) {
      state.factRewrites.delete(Number(target.dataset.knowledgeFactRewriteCancel));
      renderLocalFactResults();
    }
  });
  container.addEventListener('toggle', event => {
    if (event.target.dataset?.knowledgeMissesDetails !== undefined) {
      state.missesOpen = event.target.open;
      return;
    }
    if (event.target.dataset?.knowledgeNotesDetails !== undefined) {
      state.notesOpen = event.target.open;
      return;
    }
    const id = event.target.dataset?.quizDetails;
    if (!id) return;
    if (event.target.open) state.open.add(id);
    else state.open.delete(id);
  }, true);
  container.addEventListener('submit', event => {
    if (event.target.matches('[data-knowledge-resolve-form]')) {
      event.preventDefault();
      if (state.selectedMisses.size) resolveMisses([...state.selectedMisses], state.missNote.trim());
      return;
    }
    if (event.target.matches('[data-knowledge-note-form]')) {
      event.preventDefault();
      const note = state.noteDraft.trim();
      if (note) resolveMisses([], note);
      else toast.warning('Viết vài chữ cho ghi chú đã nhé.');
      return;
    }
    if (event.target.matches('[data-knowledge-local-add]')) {
      event.preventDefault();
      addLocalFact(event.target);
      return;
    }
    if (event.target.matches('[data-knowledge-local-fact-form]')) {
      event.preventDefault();
      updateLocalFact(event.target);
      return;
    }
    const form = event.target.closest('[data-knowledge-form]');
    if (!form) return;
    event.preventDefault();
    save(form);
  });
  container.addEventListener('change', event => {
    const input = event.target;
    if (input.matches('[data-sen-interaction-days]')) {
      state.interactionDays = Number(input.value);
      loadInteractionPage({ reset: true });
      return;
    }
    if (input.matches('[data-sen-interaction-filter]')) {
      state.interactionFilter = input.value;
      loadInteractionPage({ reset: true });
      return;
    }
    if (input.matches('[data-knowledge-miss-select]')) {
      const id = Number(input.dataset.knowledgeMissSelect);
      if (input.checked) state.selectedMisses.add(id);
      else state.selectedMisses.delete(id);
    } else if (input.matches('[data-knowledge-miss-all]')) {
      state.selectedMisses = new Set(input.checked ? state.misses.map(miss => miss.id) : []);
      container.querySelectorAll('[data-knowledge-miss-select]').forEach(box => { box.checked = input.checked; });
    } else return;
    syncMissSelection();
  });
  container.addEventListener('input', event => {
    if (event.target.matches('[data-knowledge-fact-draft]')) {
      state.factDraft = event.target.value;
      return;
    }
    if (event.target.matches('[data-knowledge-local-search]')) {
      state.factQuery = event.target.value;
      state.factPage = 1;
      renderLocalFactResults();
      return;
    }
    if (event.target.matches('[data-knowledge-miss-note]')) {
      state.missNote = event.target.value;
      return;
    }
    if (event.target.matches('[data-knowledge-note-draft]')) {
      state.noteDraft = event.target.value;
      return;
    }
    if (!event.target.matches('[data-knowledge-search]')) return;
    state.query = event.target.value;
    state.page = 1;
    renderList();
  });

  function renderFactsPage() {
    renderLocalFactResults();
    container.querySelector('[data-knowledge-local-facts]')?.scrollIntoView({ block: 'nearest' });
  }

  return { load, render, pendingCount };
}
