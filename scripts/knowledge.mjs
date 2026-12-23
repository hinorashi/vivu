import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { buildSessionPoolerUrl, supabaseProjectRef } from './push-supabase.mjs';
import { validateKnowledge } from '../src/knowledge-domain.js';

const knowledgeDir = fileURLToPath(new URL('../assets/knowledge/', import.meta.url));
const cliPath = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));

// The repo is public: quiz answers stay in a git-ignored file and only ever reach the DB.
export const privateQuizPath = fileURLToPath(new URL('../private/knowledge/quiz.json', import.meta.url));
export const quizPath = () => resolve(process.env.KNOWLEDGE_QUIZ_FILE?.trim() || privateQuizPath);

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

export function loadKnowledge({ requireQuiz = true } = {}) {
  const file = quizPath();
  if (!existsSync(file) && requireQuiz) {
    throw new Error(`Không thấy câu đố nháp ở ${file}. Đặt file vào private/knowledge/quiz.json `
      + 'hoặc chỉ đường dẫn bằng KNOWLEDGE_QUIZ_FILE; file này không được commit.');
  }
  return {
    sources: readJson(join(knowledgeDir, 'sources.json')),
    articles: readJson(join(knowledgeDir, 'articles.json')),
    quiz: existsSync(file) ? readJson(file) : []
  };
}

export const sqlText = value => (value === null || value === undefined
  ? 'null'
  : `'${String(value).replaceAll("'", "''")}'`);

const sqlArray = values => `array[${values.map(sqlText).join(', ')}]::text[]`;
const reviewedAt = item => (item.review.status === 'approved' ? item.review.reviewed_at : null);

export function articleRows({ sources, articles }) {
  const sourceById = new Map(sources.map(source => [source.id, source]));
  return articles.map(article => ({
    id: article.id,
    title: article.title,
    topic: article.topic,
    body: article.body,
    place_ids: article.place_ids,
    review_status: article.review.status,
    reviewed_at: reviewedAt(article),
    sources: article.source_ids.map(id => {
      const { title, publisher, url } = sourceById.get(id);
      return { title, publisher, url };
    })
  }));
}

export function quizRows({ quiz }) {
  return quiz.map(question => ({
    id: question.id,
    article_id: question.article_id,
    question: question.question,
    choices: question.choices,
    answer: question.answer,
    explanation: question.explanation,
    review_status: question.review.status,
    reviewed_at: reviewedAt(question)
  }));
}

// Seeding only adds drafts that the database does not know yet. Edits and review decisions
// made on the admin page live in the database and are never overwritten from the repo.
export function buildSeedSql(articles, quiz) {
  const articleValues = articles.map(row => `(${[
    sqlText(row.id), sqlText(row.title), sqlText(row.topic), sqlText(row.body),
    sqlArray(row.place_ids), `${sqlText(JSON.stringify(row.sources))}::jsonb`,
    sqlText(row.review_status), `${sqlText(row.reviewed_at)}::timestamptz`, "''", "''"
  ].join(', ')})`);
  const quizValues = quiz.map(row => `(${[
    sqlText(row.id), sqlText(row.article_id), sqlText(row.question), sqlArray(row.choices),
    String(row.answer), sqlText(row.explanation),
    sqlText(row.review_status), `${sqlText(row.reviewed_at)}::timestamptz`
  ].join(', ')})`);
  return `begin;
${articleValues.length ? `insert into vivu.knowledge_articles
  (id, title, topic, body, place_ids, sources, review_status, reviewed_at, search_text, content_hash)
values
  ${articleValues.join(',\n  ')}
on conflict (id) do nothing;` : ''}
${quizValues.length ? `insert into vivu.knowledge_quiz
  (id, article_id, question, choices, answer, explanation, review_status, reviewed_at)
values
  ${quizValues.join(',\n  ')}
on conflict (id) do nothing;` : ''}
commit;
select 'articles' as kind, review_status, count(*) as total
from vivu.knowledge_articles group by review_status
union all
select 'quiz', review_status, count(*) from vivu.knowledge_quiz group by review_status
order by 1, 2;
`;
}

function check() {
  let knowledge;
  try {
    knowledge = loadKnowledge();
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  const errors = validateKnowledge(knowledge);
  const { articles, quiz } = knowledge;
  if (errors.length) {
    errors.forEach(error => console.error(`- ${error}`));
    return 1;
  }
  console.log(`Kho nháp hợp lệ: ${articles.length} bài, ${quiz.length} câu đố.`);
  return 0;
}

function seed(args) {
  const envIndex = args.indexOf('--env');
  const profile = envIndex >= 0 ? args[envIndex + 1] : '';
  if (!['dev', 'prod'].includes(profile)) {
    console.error('Thiếu profile. Dùng --env dev hoặc --env prod.');
    return 1;
  }
  if (check() !== 0) return 1;

  const fileEnv = loadEnv(profile, process.cwd(), '');
  if (fileEnv.VITE_SUPABASE_PROFILE?.trim() !== profile) {
    console.error(`VITE_SUPABASE_PROFILE trong .env.${profile} phải là ${profile}.`);
    return 1;
  }
  const projectRef = supabaseProjectRef(fileEnv.VITE_SUPABASE_URL);
  if (!projectRef) {
    console.error(`Không đọc được project ref từ VITE_SUPABASE_URL trong .env.${profile}.`);
    return 1;
  }

  const knowledge = loadKnowledge();
  const sql = buildSeedSql(articleRows(knowledge), quizRows(knowledge));
  console.log(`Nạp nháp mới lên ${profile}; bài và câu đố đã có trên DB được giữ nguyên.`);
  if (args.includes('--dry-run')) {
    console.log(sql);
    return 0;
  }

  const databaseUrl = buildSessionPoolerUrl({
    projectRef,
    poolerHost: fileEnv.SUPABASE_POOLER_HOST?.trim(),
    password: process.env.SUPABASE_DB_PASSWORD
  });
  const dir = mkdtempSync(join(tmpdir(), 'vivu-knowledge-'));
  const file = join(dir, 'seed.sql');
  try {
    writeFileSync(file, sql);
    const result = spawnSync(process.execPath, [
      cliPath, 'db', 'query', `--remote=${databaseUrl ?? projectRef}`, '--file', file, '--yes'
    ], { cwd: process.cwd(), env: process.env, stdio: 'inherit' });
    if (result.error) throw result.error;
    return result.status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function runMain([command, ...args] = process.argv.slice(2)) {
  if (command === 'check') return check();
  if (command === 'seed') return seed(args);
  console.error('Lệnh: check | seed --env dev|prod [--dry-run]');
  return 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await runMain();
}
