import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  botQuestion,
  fallbackAnswer,
  filterKnowledgeAdmin,
  foldVietnamese,
  getBulkApprovalCandidates,
  mentionsBot,
  localFactsCopyText,
  normalizeGuideContent,
  parseLocalFactBatch,
  pickQuizRound,
  quizRoundSize,
  validateKnowledge,
  validateLocalFactBatch,
  validateLocalFactDraft,
  validateQuizDraft
} from '../src/knowledge-domain.js';
import { articleRows, buildSeedSql, loadKnowledge, quizPath, quizRows } from '../scripts/knowledge.mjs';
import {
  buildBotInput,
  buildGeminiRequest,
  fitNotes,
  fitsFullContext,
  followUpSearchText,
  geminiCandidateText,
  groundingSources,
  mergeSources,
  normalizeBotPlace,
  parseBotAnswer,
  parseLocalFactRewrite,
  parseMarkedAnswer,
  prioritizePlaceArticles,
  rewriteModelForProvider,
  searchSuggestions
} from '../supabase/functions/_shared/knowledge-text.js';

// Quiz answers live outside git, so fresh clones and CI only see the public drafts.
const knowledge = loadKnowledge({ requireQuiz: false });
const rows = articleRows(knowledge);
const hasPrivateQuiz = existsSync(quizPath());
const sampleQuiz = Array.from({ length: 12 }, (_, index) => ({
  id: `q${index}`, article_id: 'kl-gieng-coc', question: `Câu ${index}?`,
  choices: ['A', 'B', 'C', 'D'], answer: index % 4, explanation: 'Lời giải mẫu.',
  review: { status: 'pending', reviewer: null, reviewed_at: null }
}));

test('public knowledge drafts never carry quiz answers', () => {
  const publicDir = new URL('../assets/knowledge/', import.meta.url);
  for (const name of readdirSync(publicDir)) {
    assert.doesNotMatch(readFileSync(new URL(name, publicDir), 'utf8'), /"(answer|explanation)"\s*:/, name);
  }
  assert.equal(existsSync(new URL('quiz.json', publicDir)), false);
  assert.match(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^\/private\/\r?$/m);
});

test('knowledge drafts ship 50 sourced articles and 100 quiz questions that validate', {
  skip: !hasPrivateQuiz && 'thiếu private/knowledge/quiz.json'
}, () => {
  assert.equal(knowledge.articles.length, 50);
  assert.equal(knowledge.quiz.length, 100);
  assert.deepEqual(validateKnowledge(knowledge), []);
});

test('validation rejects unknown sources and approvals without a reviewer', () => {
  const [article] = knowledge.articles;
  const broken = {
    ...knowledge,
    articles: [
      { ...article, source_ids: ['S-unknown'], review: { status: 'approved', reviewer: null, reviewed_at: null } },
      ...knowledge.articles.slice(1)
    ]
  };
  const errors = validateKnowledge(broken).join('\n');
  assert.match(errors, /nguồn lạ S-unknown/);
  assert.match(errors, /thiếu người duyệt/);
});

test('quiz drafts edited on the admin page need four distinct trimmed choices and an answer', () => {
  const draft = { question: 'Giếng Cốc ở đâu?', choices: ['A', 'B', 'C', 'D'], answer: 2, explanation: 'Ở Hoàng Trù.' };
  assert.deepEqual(validateQuizDraft(draft), []);
  assert.match(validateQuizDraft({ ...draft, choices: ['A', 'B', 'C', ' A '] }).join(), /4 lựa chọn khác nhau/);
  assert.match(validateQuizDraft({ ...draft, answer: Number.NaN }).join(), /đáp án đúng/);
});

test('local facts are single short sentences for the Sen admin', () => {
  assert.deepEqual(validateLocalFactDraft({ body: 'Giếng Cốc trong làng gọi thân mật là giếng làng.' }), []);
  assert.match(validateLocalFactDraft({ body: 'Dòng một.\nDòng hai.' }).join(), /không xuống dòng/);
  assert.match(validateLocalFactDraft({ body: 'x'.repeat(501) }).join(), /5–500/);
});

test('local fact batches split each non-empty line into an independent record', () => {
  const body = '  Giếng Cốc gọi là giếng làng.\r\n\r\nBà con ra hồ từ sớm.  ';
  assert.deepEqual(parseLocalFactBatch(body), [
    'Giếng Cốc gọi là giếng làng.',
    'Bà con ra hồ từ sớm.'
  ]);
  assert.deepEqual(validateLocalFactBatch({ body }), []);
  assert.match(validateLocalFactBatch({ body: 'Dòng đúng đủ dài.\nngắn' }).join(), /Dòng 2/);
  assert.equal(localFactsCopyText([
    { body: ' Câu thứ nhất. ' },
    { body: '' },
    { body: 'Câu thứ hai.' }
  ]), 'Câu thứ nhất.\nCâu thứ hai.');
});

test('Vietnamese folding matches accentless questions', () => {
  assert.equal(foldVietnamese('Giếng Cốc, Đền thờ!'), 'gieng coc den tho');
});

test('@Sen mentions are detected as standalone handles only', () => {
  for (const body of ['@Sen giếng Cốc ở đâu?', 'chào @sen', '(@SEN) ơi', '@Sen, kể chuyện']) {
    assert.equal(mentionsBot(body), true, body);
  }
  for (const body of ['Làng Sen đẹp quá', 'mail@sen.vn', '@Sena', '@@Sen']) {
    assert.equal(mentionsBot(body), false, body);
  }
  assert.equal(botQuestion('@Sen, giếng Cốc ở đâu?'), 'giếng Cốc ở đâu?');
});

test('fallback quotes a confident article and declines greetings or unrelated questions', () => {
  const well = rows.find(row => row.id === 'kl-gieng-coc');
  assert.match(fallbackAnswer('giếng Cốc ở đâu?', [well]), /^Theo tư liệu “Giếng Cốc”/);
  assert.doesNotMatch(fallbackAnswer('giếng Cốc ở đâu?', [well]), / {2}/);
  assert.match(fallbackAnswer('chào', rows), /^Sen đây!/);
  assert.match(fallbackAnswer('thời tiết hôm nay thế nào?', rows), /chưa tìm thấy tư liệu/);
  const linked = rows.find(row => row.place_ids.includes('model/gieng-coc'));
  assert.match(fallbackAnswer('chỗ này là gì?', rows, { place: { id: 'model/gieng-coc' } }), new RegExp(`^Theo tư liệu “${linked.title}”`));
  assert.match(fallbackAnswer('chỗ này là gì?', rows), /^Sen đây!/);
  assert.match(fallbackAnswer('ai đào nó?', [well]), /chưa tìm thấy tư liệu/);
  assert.match(fallbackAnswer('ai đào nó?', [well], { history: [{ role: 'user', text: 'giếng Cốc ở đâu?' }] }), /^Theo tư liệu “Giếng Cốc”/);
  const localFact = {
    id: 'local:1',
    title: 'Thông tin bản địa',
    body: 'Giếng Cốc được bà con trong làng gọi thân mật là giếng làng.',
    place_ids: [],
    sources: []
  };
  assert.match(fallbackAnswer('bà con gọi giếng Cốc là gì?', [localFact]), /^Theo tư liệu “Thông tin bản địa”/);
});

test('the current draft corpus fits the full-context prompt so Sen reads every article', () => {
  assert.equal(fitsFullContext(rows, 60_000), true);
  assert.equal(fitsFullContext(rows, 1_000), false);
});

test('follow-up questions borrow search terms from the previous question', () => {
  const history = [
    { role: 'user', text: 'giếng Cốc ở đâu?' },
    { role: 'bot', text: 'Giếng Cốc ở Hoàng Trù.' }
  ];
  const terms = followUpSearchText('còn ai đào nó?', history).split(' ');
  assert.ok(terms.includes('gieng') && terms.includes('coc') && terms.includes('dao'), terms.join(' '));
  assert.equal(followUpSearchText('giếng Cốc', []), 'gieng coc');
});

test('Sen place context keeps only a short safe id and name', () => {
  assert.deepEqual(normalizeBotPlace({ id: 'model/gieng-coc', name: '  Giếng\nCốc ' }), { id: 'model/gieng-coc', name: 'Giếng Cốc' });
  assert.equal(normalizeBotPlace({ id: '../x y', name: 'Lạ' }), null);
  assert.equal(normalizeBotPlace(null), null);
  assert.equal([...normalizeBotPlace({ id: 'way/1', name: 'à'.repeat(200) }).name].length, 80);
});

test('Sen prompt lists place-linked articles first and labels history as non-source', () => {
  const place = { id: 'model/gieng-coc', name: 'Giếng Cốc' };
  const ordered = prioritizePlaceArticles(rows, place);
  assert.ok(ordered[0].place_ids.includes(place.id));
  assert.equal(ordered.length, rows.length);
  const input = buildBotInput({
    question: 'chỗ này có gì?',
    articles: ordered.slice(0, 2),
    history: [{ role: 'user', text: 'giếng Cốc ở đâu?' }],
    place
  });
  assert.match(input, /^TƯ LIỆU:\n\[1\] /);
  assert.match(input, /HỘI THOẠI TRƯỚC \(chỉ để hiểu câu hỏi, không phải tư liệu\):\nKhách: giếng Cốc ở đâu\?/);
  assert.match(input, /ĐIỂM KHÁCH ĐANG XEM: Giếng Cốc\n\nCÂU HỎI: chỗ này có gì\?$/);
});

test('Sen accepts fenced JSON from other LLM providers and drops invalid source indexes', () => {
  const fenced = '```json\n{"answer":" Giếng do bà con đào. ","used":[2,2,0,9,1.5]}\n```';
  assert.deepEqual(parseBotAnswer(fenced, 3), { answer: 'Giếng do bà con đào.', used: [2] });
  assert.equal(parseBotAnswer('Xin lỗi, mình không trả lời được.', 3), null);
  assert.equal(parseBotAnswer('{"answer":"","used":[]}', 3), null);
});

test('local fact rewrites accept one safe sentence from LLM JSON', () => {
  assert.equal(rewriteModelForProvider('gemini-helium', true), 'gemini-3.5-flash-lite');
  assert.equal(rewriteModelForProvider('gpt-6-luna', false), 'gpt-6-luna');
  assert.equal(parseLocalFactRewrite('```json\n{"rewrite":"Bà con gọi thân mật là giếng làng."}\n```'),
    'Bà con gọi thân mật là giếng làng.');
  assert.equal(parseLocalFactRewrite('{"rewrite":"Dòng một.\\nDòng hai."}'), null);
  assert.equal(parseLocalFactRewrite('{"rewrite":""}'), null);
  assert.deepEqual(geminiCandidateText({
    candidates: [{
      finishReason: 'STOP',
      content: { parts: [
        { thought: true, text: 'suy luận nội bộ' },
        { text: '{"rewrite":"Bà con gọi thân mật là giếng làng."}' }
      ] }
    }]
  }), {
    text: '{"rewrite":"Bà con gọi thân mật là giếng làng."}',
    finishReason: 'STOP'
  });
  assert.deepEqual(geminiCandidateText({
    candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ thought: true, text: 'suy luận' }] } }],
    promptFeedback: { blockReason: 'OTHER' }
  }), { text: '', finishReason: 'MAX_TOKENS' });
});

test('Gemini answers drop [T]/[GC] markers and keep only valid article indexes', () => {
  const text = 'Giếng Cốc do bà con đào chung [T2]. Sen là trợ lý ảo nên chưa ăn cơm đâu [GC]! '
    + 'Nhà cụ Sắc ở Làng Sen [T1, T9; T2] .';
  assert.deepEqual(parseMarkedAnswer(text, 2), {
    answer: 'Giếng Cốc do bà con đào chung. Sen là trợ lý ảo nên chưa ăn cơm đâu! Nhà cụ Sắc ở Làng Sen.',
    used: [1, 2],
    usedNotes: true
  });
  assert.equal(parseMarkedAnswer(' [T1] ', 1), null);
  assert.deepEqual(parseMarkedAnswer('**Xin chào** bạn!', 0), { answer: 'Xin chào bạn!', used: [], usedNotes: false });
});

test('Gemini request keeps notes and articles in system text and the asker turns alternating', () => {
  const request = buildGeminiRequest({
    question: 'còn chỗ này?',
    articles: [{ title: 'Giếng Cốc', body: 'Giếng do bà con đào.' }],
    history: [
      { role: 'bot', text: 'mồ côi' },
      { role: 'user', text: 'giếng Cốc ở đâu?' },
      { role: 'bot', text: 'Ở Hoàng Trù.' },
      { role: 'user', text: 'sâu không?' }
    ],
    place: { id: 'model/gieng-coc', name: 'Giếng Cốc' },
    notes: fitNotes(['Mới nhất', 'x'.repeat(50), 'Cũ'], 20)
  });
  const system = request.systemInstruction.parts[0].text;
  assert.match(system, /GHI CHÚ CỦA BAN QUẢN TRỊ:\n- Mới nhất\n\nTƯ LIỆU ĐÃ DUYỆT:\n\[T1\] Giếng Cốc/);
  assert.doesNotMatch(system, /Cũ/);
  assert.deepEqual(request.contents.map(turn => turn.role), ['user', 'model', 'user']);
  assert.equal(request.contents[2].parts[0].text, 'sâu không?\n(ĐIỂM KHÁCH ĐANG XEM: Giếng Cốc)\ncòn chỗ này?');
});

test('grounding sources prefer cited https chunks and merge without duplicates', () => {
  const metadata = {
    groundingChunks: [
      { web: { uri: 'https://a.example/1', title: 'a.example' } },
      { web: { uri: 'http://insecure.example', title: 'insecure' } },
      { web: { uri: 'https://b.example/2', title: 'b.example', domain: 'b.example' } }
    ],
    groundingSupports: [{ groundingChunkIndices: [2] }],
    searchEntryPoint: { renderedContent: '<div class="chip">Làng Sen</div>' }
  };
  const web = groundingSources(metadata, 4);
  assert.deepEqual(web.map(source => source.url), ['https://b.example/2', 'https://a.example/1']);
  assert.equal(web[1].publisher, 'a.example');
  assert.deepEqual(searchSuggestions(metadata), { kind: 'search_suggestions', html: '<div class="chip">Làng Sen</div>' });
  assert.equal(searchSuggestions({}), null);
  assert.deepEqual(mergeSources([[{ url: 'https://a.example/1', title: 'Tư liệu' }], web], 2)
    .map(source => source.title), ['Tư liệu', 'b.example']);
});

test('seeding only inserts unknown drafts so admin edits and reviews survive', () => {
  const sql = buildSeedSql([{ ...rows[0], title: "Nhà cụ O'Neil" }], quizRows({ quiz: sampleQuiz }).slice(0, 1));
  assert.match(sql, /'Nhà cụ O''Neil'/);
  assert.equal(sql.match(/on conflict \(id\) do nothing;/g).length, 2);
  assert.doesNotMatch(sql, /delete from|do update/);
  assert.doesNotMatch(buildSeedSql([], []), /insert into/);
});

test('quiz rounds draw distinct questions deterministically from the random source', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const round = pickQuizRound(sampleQuiz, { random });
  assert.equal(round.length, quizRoundSize);
  assert.equal(new Set(round.map(question => question.id)).size, quizRoundSize);
  seed = 7;
  assert.deepEqual(pickQuizRound(sampleQuiz, { random }), round);
});

test('guide content keeps https sources and drops quiz for unknown articles or answer fields', () => {
  const content = normalizeGuideContent({
    articles: [{
      id: 'a', title: 'Giếng Cốc', body: 'Nội dung',
      sources: [{ title: 'Bảo tàng', publisher: 'BTHCM', url: 'https://example.vn' }, { url: 'javascript:alert(1)' }]
    }],
    quiz: [
      { id: 'q1', article_id: 'a', question: 'Hỏi?', choices: ['1', '2', '3', '4'], answer: 1 },
      { id: 'q2', article_id: 'b', question: 'Hỏi?', choices: ['1', '2', '3', '4'] }
    ]
  });
  assert.deepEqual(content.articles[0].sources, [{ title: 'Bảo tàng', publisher: 'BTHCM', url: 'https://example.vn' }]);
  assert.deepEqual(content.quiz, [{ id: 'q1', article_id: 'a', question: 'Hỏi?', choices: ['1', '2', '3', '4'] }]);
  assert.deepEqual(normalizeGuideContent(null), { articles: [], quiz: [] });
});

test('admin review queue lists approved articles that still have pending quiz', () => {
  const articles = [
    { id: 'a', title: 'Giếng Cốc', topic: 'di tích', body: 'x', review_status: 'approved' },
    { id: 'b', title: 'Nhà ông Hoàng Trù', topic: 'nhà', body: 'y', review_status: 'approved' }
  ];
  const quiz = [{ id: 'q', article_id: 'a', question: 'Ở đâu?', choices: ['Làng Sen'], review_status: 'pending' }];
  assert.deepEqual(filterKnowledgeAdmin(articles, quiz).map(group => group.article.id), ['a']);
  assert.deepEqual(filterKnowledgeAdmin(articles, quiz, { status: '', query: 'hoang tru' })
    .map(group => group.article.id), ['b']);
  assert.deepEqual(filterKnowledgeAdmin(articles, quiz, { status: 'approved', query: 'lang sen' })
    .map(group => group.article.id), ['a']);
});

test('bulk approval includes pending articles and their quiz, but leaves retired articles untouched', () => {
  const articles = [
    { id: 'pending', review_status: 'pending' },
    { id: 'approved', review_status: 'approved' },
    { id: 'retired', review_status: 'retired' }
  ];
  const quiz = [
    { id: 'q-pending-parent', article_id: 'pending', review_status: 'pending' },
    { id: 'q-approved-parent', article_id: 'approved', review_status: 'pending' },
    { id: 'q-retired-parent', article_id: 'retired', review_status: 'pending' },
    { id: 'q-already-approved', article_id: 'approved', review_status: 'approved' }
  ];
  assert.deepEqual(getBulkApprovalCandidates(articles, quiz), {
    articleIds: ['pending'],
    quizIds: ['q-pending-parent', 'q-approved-parent']
  });
});
