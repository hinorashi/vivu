import * as T from 'three';
import './guide-npc.css';
import { guideStations } from './people-layout.js';
import { onAxis } from './village-layout.js';
import {
  normalizeGuideContent,
  pickQuizRound,
  quizResultMessage,
  quizRoundSize
} from './knowledge-domain.js';
import { supabaseConfig } from './supabase-config.js';
import { toast } from './toast.js';

export const guideTalkDistance = 90;

// Plain PostgREST call keeps supabase-js out of this lazy chunk.
async function callRpc(name, body = {}) {
  const { url, key, schema } = supabaseConfig;
  if (!url || !key) throw new Error('Chưa cấu hình Supabase.');
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      'Accept-Profile': schema,
      'Content-Profile': schema
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`RPC ${name} lỗi ${response.status}.`);
  return response.json();
}
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
const icon = id => {
  const span = element('span');
  span.innerHTML = `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  return span.firstElementChild;
};
const shuffle = items => pickQuizRound(items, { count: items.length });

// Lazy-loaded overlay: a talk button above the first guide plus a story/quiz dialog.
// Only approved content is served; quiz answers are checked server-side one question at a time.
export async function createGuideNpc({
  map,
  container,
  visitIdentity = null,
  analyticsReady = Promise.resolve(false)
}) {
  let content;
  try {
    content = normalizeGuideContent(await callRpc('knowledge_guide_content'));
  } catch (error) {
    console.warn('Không tải được tư liệu hướng dẫn viên.', error);
    return null;
  }
  const { articles, quiz } = content;
  if (!articles.length) return null;

  const [t, side] = guideStations[0];
  const [x, z] = onAxis(t, side);
  const anchor = new T.Vector3(x, map.heightAt(x, z) + 2.3, z);
  const projected = new T.Vector3();

  const button = element('button', 'marker guide-marker');
  button.type = 'button';
  button.hidden = true;
  button.title = 'Nghe hướng dẫn viên kể chuyện và giải đố về Quê Bác';
  button.setAttribute('aria-haspopup', 'dialog');
  button.append(icon('chat-icon'), element('span', '', 'Hỏi hướng dẫn viên'));
  container.append(button);

  const dialog = element('dialog', 'guide-dialog');
  dialog.setAttribute('aria-labelledby', 'guide-dialog-title');
  const header = element('div', 'guide-dialog-header');
  const heading = element('div');
  const eyebrow = element('div', 'eyebrow');
  eyebrow.append(element('i'), ' HƯỚNG DẪN VIÊN LÀNG SEN');
  const title = element('h2', '', 'Nghe kể chuyện Quê Bác');
  title.id = 'guide-dialog-title';
  heading.append(eyebrow, title);
  const close = element('button', 'ui-button ui-button--secondary ui-button--icon');
  close.type = 'button';
  close.setAttribute('aria-label', 'Đóng hướng dẫn viên');
  close.title = 'Đóng (Esc)';
  close.append(icon('close-icon'));
  header.append(heading, close);

  const tabs = element('div', 'guide-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Hoạt động cùng hướng dẫn viên');
  const panels = {};
  const tabButtons = {};
  for (const [key, label] of [['story', 'Nghe kể'], ['quiz', 'Giải đố']]) {
    const tab = element('button', 'ui-button ui-button--ghost ui-button--small', label);
    tab.type = 'button';
    tab.id = `guide-tab-${key}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `guide-panel-${key}`);
    tab.addEventListener('click', () => selectTab(key));
    tabs.append(tab);
    tabButtons[key] = tab;
    const panel = element('section', 'guide-panel');
    panel.id = `guide-panel-${key}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panels[key] = panel;
  }
  if (!quiz.length) tabButtons.quiz.hidden = true;
  const note = element('p', 'guide-note',
    'Hướng dẫn viên là nhân vật minh họa. Nội dung tóm tắt từ nguồn chính thống, có ghi nguồn bên dưới mỗi chuyện.');
  dialog.append(header, tabs, panels.story, panels.quiz, note);
  document.body.append(dialog);

  let storyOrder = shuffle(articles);
  let storyIndex = 0;
  let round = [];
  let questionIndex = 0;
  let correct = 0;
  let activeAttempt = null;
  let trackingWarningShown = false;

  function warnTrackingError(error) {
    console.warn('Không lưu được kết quả giải đố.', error);
    if (trackingWarningShown) return;
    trackingWarningShown = true;
    toast.warning('Vòng giải đố vẫn chơi được nhưng chưa lưu số câu đúng. Mạng đang chưa ổn định.');
  }

  async function startTrackedAttempt(questionCount) {
    if (!visitIdentity) return null;
    const attemptKey = crypto.randomUUID();
    try {
      if (!(await analyticsReady)) return null;
      const started = await callRpc('start_guide_quiz_attempt', {
        visitor_key: visitIdentity.visitorKey,
        session_key: visitIdentity.sessionKey,
        attempt_key: attemptKey,
        question_total: questionCount
      });
      if (started !== true) throw new Error('Máy chủ không nhận lượt giải đố.');
      return attemptKey;
    } catch (error) {
      warnTrackingError(error);
      return null;
    }
  }

  function selectTab(key) {
    for (const [name, tab] of Object.entries(tabButtons)) {
      const active = name === key;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[name].hidden = !active;
    }
    title.textContent = key === 'story' ? 'Nghe kể chuyện Quê Bác' : 'Giải đố Quê Bác';
    if (key === 'quiz' && !round.length) startRound();
  }

  function renderStory() {
    const article = storyOrder[storyIndex];
    const heading3 = element('h3', '', article.title);
    const sources = element('ul', 'guide-sources');
    sources.setAttribute('aria-label', 'Nguồn tư liệu');
    for (const source of article.sources) {
      const link = element('a', '', source.publisher);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = source.title;
      const item = element('li');
      item.append(link);
      sources.append(item);
    }
    const next = element('button', 'ui-button ui-button--secondary', 'Kể chuyện khác');
    next.type = 'button';
    next.prepend(icon('next-icon'));
    next.addEventListener('click', () => {
      storyIndex += 1;
      if (storyIndex >= storyOrder.length) {
        storyOrder = shuffle(articles);
        storyIndex = 0;
      }
      renderStory();
      next.focus();
    });
    const actions = element('div', 'guide-actions');
    actions.append(element('span', 'guide-progress', `${storyIndex + 1}/${storyOrder.length}`), next);
    panels.story.replaceChildren(heading3, element('p', 'guide-story', article.body), sources, actions);
    return next;
  }

  function startRound() {
    round = pickQuizRound(quiz, { count: Math.min(quizRoundSize, quiz.length) });
    questionIndex = 0;
    correct = 0;
    activeAttempt = startTrackedAttempt(round.length);
    renderQuestion();
  }

  function renderQuestion() {
    const question = round[questionIndex];
    const progress = element('p', 'guide-progress', `Câu ${questionIndex + 1}/${round.length} · Đúng ${correct}`);
    const heading3 = element('h3', '', question.question);
    const choices = element('div', 'guide-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', 'Các phương án');
    const feedback = element('p', 'guide-feedback');
    feedback.setAttribute('aria-live', 'polite');
    const next = element('button', 'ui-button ui-button--primary',
      questionIndex + 1 < round.length ? 'Câu tiếp theo' : 'Xem kết quả');
    next.type = 'button';
    next.hidden = true;
    const buttons = question.choices.map((choice, index) => {
      const option = element('button', 'ui-button ui-button--secondary guide-choice', choice);
      option.type = 'button';
      option.addEventListener('click', async () => {
        for (const other of buttons) other.disabled = true;
        let result;
        try {
          const attemptKey = await activeAttempt;
          if (attemptKey) {
            try {
              result = await callRpc('answer_guide_quiz_question', {
                visitor_key: visitIdentity.visitorKey,
                session_key: visitIdentity.sessionKey,
                attempt_key: attemptKey,
                question_id: question.id,
                choice: index
              });
            } catch (error) {
              warnTrackingError(error);
              activeAttempt = null;
            }
          }
          result ??= await callRpc('knowledge_quiz_check', {
            question_id: question.id,
            choice: index
          });
          if (!result || typeof result.correct !== 'boolean') throw new Error('Câu đố không còn khả dụng.');
        } catch (error) {
          console.warn('Không chấm được câu đố.', error);
          toast.error('Chưa chấm được câu này. Thử lại sau chút nhé!');
          for (const other of buttons) other.disabled = false;
          option.focus();
          return;
        }
        if (round[questionIndex] !== question) return;
        const right = result.correct;
        if (right) correct += 1;
        buttons[result.answer]?.classList.add('is-correct');
        if (!right) option.classList.add('is-wrong');
        feedback.textContent = `${right ? 'Chính xác!' : 'Chưa đúng rồi.'} ${result.explanation ?? ''}`.trim();
        progress.textContent = `Câu ${questionIndex + 1}/${round.length} · Đúng ${correct}`;
        next.hidden = false;
        next.focus();
      });
      choices.append(option);
      return option;
    });
    next.addEventListener('click', () => {
      questionIndex += 1;
      if (questionIndex < round.length) renderQuestion();
      else renderResult();
    });
    const actions = element('div', 'guide-actions');
    actions.append(next);
    panels.quiz.replaceChildren(progress, heading3, choices, feedback, actions);
    buttons[0].focus();
  }

  function renderResult() {
    const message = quizResultMessage(correct, round.length);
    if (correct * 2 >= round.length) toast.success(message);
    else toast.info(message);
    const again = element('button', 'ui-button ui-button--primary', 'Chơi vòng mới');
    again.type = 'button';
    again.prepend(icon('rotate-icon'));
    again.addEventListener('click', startRound);
    const actions = element('div', 'guide-actions');
    actions.append(again);
    panels.quiz.replaceChildren(element('h3', '', `Bạn đúng ${correct}/${round.length} câu`),
      element('p', 'guide-story', message), actions);
    again.focus();
  }

  function open() {
    renderStory();
    selectTab('story');
    dialog.showModal();
    tabButtons.story.focus();
  }

  button.addEventListener('click', open);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    round = [];
    if (!button.hidden) button.focus({ preventScroll: true });
  });
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const visible = Object.values(tabButtons).filter(tab => !tab.hidden);
    const index = visible.indexOf(document.activeElement);
    const nextTab = visible[(index + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
    nextTab.click();
    nextTab.focus();
    event.preventDefault();
  });

  return {
    open,
    place(camera, viewport, { enabled, focus }) {
      projected.copy(anchor).project(camera);
      button.hidden = !enabled
        || Math.hypot(focus.x - anchor.x, focus.z - anchor.z) > guideTalkDistance
        || Math.abs(projected.x) > .98 || Math.abs(projected.y) > .96 || Math.abs(projected.z) > 1;
      if (button.hidden) return;
      button.style.left = `${(projected.x + 1) / 2 * viewport.clientWidth}px`;
      button.style.top = `${(1 - projected.y) / 2 * viewport.clientHeight}px`;
    }
  };
}
