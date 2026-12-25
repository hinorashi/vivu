// Chấm @Sen bằng bộ câu chuẩn trên Supabase dev: tạo tài khoản tạm cho từng hội thoại,
// hỏi qua Edge Function thật rồi xóa tài khoản (tin nhắn và trả lời bị xóa theo).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { loadEnv } from 'vite';
import { foldVietnamese } from '../supabase/functions/_shared/knowledge-text.js';
import { supabaseProjectRef } from './push-supabase.mjs';

const cliPath = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
const { cases } = JSON.parse(readFileSync(new URL('./sen-eval.json', import.meta.url), 'utf8'));

export function gradeTurn(turn, reply) {
  if (!reply) return 'không có trả lời';
  if (turn.decline) {
    return reply.sources?.some(source => source?.url) ? 'lẽ ra phải từ chối nhưng lại trích nguồn' : '';
  }
  const answer = foldVietnamese(reply.body);
  const missing = (turn.expect ?? []).filter(phrase => !answer.includes(foldVietnamese(phrase)));
  return missing.length ? `thiếu “${missing.join('”, “')}”` : '';
}

async function main() {
  const env = loadEnv('dev', process.cwd(), '');
  if (env.VITE_SUPABASE_PROFILE?.trim() && env.VITE_SUPABASE_PROFILE.trim() !== 'dev') {
    throw new Error('Chỉ chạy đánh giá @Sen trên Supabase dev.');
  }
  const url = env.VITE_SUPABASE_URL;
  const ref = supabaseProjectRef(url);
  if (!ref || !env.VITE_SUPABASE_PUBLISHABLE_KEY) throw new Error('Thiếu VITE_SUPABASE_URL/PUBLISHABLE_KEY trong .env.dev.');
  const keys = JSON.parse(execFileSync(process.execPath, [cliPath, 'projects', 'api-keys', '--project-ref', ref, '-o', 'json'],
    { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  const serviceKey = keys.find(key => key.name === 'service_role')?.api_key;
  if (!serviceKey) throw new Error('Không lấy được service_role key; chạy npm run db:login trước.');

  const options = { db: { schema: 'vivu' }, auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, serviceKey, options);
  const startedAt = new Date().toISOString();
  const asked = [];
  let passed = 0;
  let total = 0;

  console.log(`Đánh giá @Sen trên ${ref} · ${cases.length} hội thoại`);
  try {
    for (const conversation of cases) {
      const user = createClient(url, env.VITE_SUPABASE_PUBLISHABLE_KEY, options);
      const email = `sen-eval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@vivu.test`;
      const password = crypto.randomUUID();
      const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (createError) throw createError;
      const sessionId = crypto.randomUUID();
      try {
        const { error: signInError } = await user.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        const join = await user.rpc('global_chat_action', { action: 'join', session_id: sessionId });
        if (join.error) throw join.error;
        console.log(`\n# ${conversation.name}`);
        for (const turn of conversation.turns) {
          asked.push(turn.ask);
          const sent = await user.rpc('global_chat_send', {
            session_id: sessionId,
            message_body: `@Sen ${turn.ask}`,
            message_id: crypto.randomUUID(),
            message_mentions: []
          });
          if (sent.error) throw sent.error;
          const started = Date.now();
          const invoked = await user.functions.invoke('chat-bot', {
            body: { message_id: sent.data.message_id, place: turn.place ?? null }
          });
          const { data: reply } = await admin.from('global_chat_messages')
            .select('body, sources').eq('reply_to', sent.data.message_id).maybeSingle();
          const problem = invoked.error ? `lỗi ${invoked.error.context?.status ?? invoked.error.message}` : gradeTurn(turn, reply);
          total += 1;
          if (!problem) passed += 1;
          console.log(`${problem ? '✗' : '✓'} ${turn.ask}${turn.place ? ` [${turn.place.id}]` : ''} (${Date.now() - started} ms)`);
          console.log(`  ${reply?.body ?? '—'}`);
          if (problem) console.log(`  → ${problem}`);
        }
        await user.rpc('global_chat_action', { action: 'leave', session_id: sessionId });
      } finally {
        const { error } = await admin.auth.admin.deleteUser(created.user.id);
        if (error) console.error(`Không xóa được tài khoản tạm ${email}: ${error.message}`);
      }
    }
  } finally {
    // Eval questions must not land in the admin's unanswered queue.
    if (asked.length) {
      await admin.from('knowledge_bot_misses').delete().gte('created_at', startedAt).in('question', asked);
    }
  }
  console.log(`\nKết quả: ${passed}/${total} lượt đạt.`);
  return passed === total ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().then(code => { process.exitCode = code; }, error => {
    console.error(error.message ?? error);
    process.exitCode = 1;
  });
}
