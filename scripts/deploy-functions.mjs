import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { supabaseProjectRef } from './push-supabase.mjs';

const cliPath = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
export const edgeFunctions = Object.freeze(['chat-bot']);

export function runMain(args = process.argv.slice(2)) {
  const envIndex = args.indexOf('--env');
  const profile = envIndex >= 0 ? args[envIndex + 1] : '';
  if (!['dev', 'prod'].includes(profile)) {
    console.error('Thiếu profile. Dùng --env dev hoặc --env prod.');
    return 1;
  }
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
  console.log(`Deploy Edge Functions (${edgeFunctions.join(', ')}) lên profile "${profile}"...`);
  const result = spawnSync(process.execPath, [
    cliPath, 'functions', 'deploy', ...edgeFunctions,
    `--remote=${projectRef}`, '--use-api', '--yes'
  ], { cwd: process.cwd(), env: process.env, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(runMain());
}
