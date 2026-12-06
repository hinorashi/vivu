import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { chatHistoryMinutes } from '../src/global-chat-domain.js';

const cliPath = fileURLToPath(
  new URL('../node_modules/supabase/dist/supabase.js', import.meta.url)
);
const run = commandArgs => {
  const result = spawnSync(process.execPath, [cliPath, ...commandArgs], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
};

export function buildSessionPoolerUrl({ projectRef, poolerHost, password }) {
  if (!password) return null;
  if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)) {
    throw new Error(
      'SUPABASE_POOLER_HOST phải là hostname pooler.supabase.com lấy từ Dashboard → Connect.'
    );
  }

  const databaseUrl = new URL('postgresql://placeholder/postgres');
  databaseUrl.hostname = poolerHost;
  databaseUrl.port = '5432';
  databaseUrl.username = `postgres.${projectRef}`;
  databaseUrl.password = password;
  databaseUrl.searchParams.set('sslmode', 'require');
  return databaseUrl.toString();
}

export function supabaseProjectRef(url) {
  try {
    return new URL(url).hostname.match(/^([a-z]{20})\.supabase\.co$/)?.[1];
  } catch {
    return undefined;
  }
}

export function runMain(args = process.argv.slice(2)) {
  const envIndex = args.indexOf('--env');
  const profile = (envIndex >= 0 ? args[envIndex + 1] : '').trim();
  const schemas = {
    dev: 'vivu',
    prod: 'vivu'
  };

  if (!schemas[profile]) {
    console.error('Thiếu profile. Dùng --env dev hoặc --env prod.');
    return 1;
  }

  const fileEnv = loadEnv(profile, process.cwd(), '');
  const historyMinutes = chatHistoryMinutes(fileEnv.CHAT_HISTORY_MINUTES);
  const declaredProfile = fileEnv.VITE_SUPABASE_PROFILE?.trim()
    || (profile === 'dev' ? 'dev' : '');
  const schema = fileEnv.VITE_SUPABASE_SCHEMA?.trim() || schemas[profile];
  const url = fileEnv.VITE_SUPABASE_URL?.trim();

  if (declaredProfile !== profile) {
    console.error(`VITE_SUPABASE_PROFILE trong .env.${profile} phải là ${profile}.`);
    return 1;
  }
  if (schema !== schemas[profile]) {
    console.error(`VITE_SUPABASE_SCHEMA trong .env.${profile} phải là ${schemas[profile]}.`);
    return 1;
  }

  const projectRef = supabaseProjectRef(url);
  if (!projectRef) {
    console.error(
      `Không đọc được Supabase project ref từ VITE_SUPABASE_URL trong .env.${profile}.`
    );
    return 1;
  }

  const pushArgs = args.filter((_, index) => index !== envIndex && index !== envIndex + 1);
  const databaseUrl = buildSessionPoolerUrl({
    projectRef,
    poolerHost: fileEnv.SUPABASE_POOLER_HOST?.trim(),
    password: process.env.SUPABASE_DB_PASSWORD
  });
  const remote = databaseUrl ? `--remote=${databaseUrl}` : '--remote';
  const pushAndConfigure = () => {
    const status = run(['db', 'push', remote, ...pushArgs]);
    if (status !== 0 || pushArgs.includes('--dry-run')) return status;
    console.log(`Cấu hình lịch sử chat: ${historyMinutes} phút trước khi tham gia.`);
    return run([
      'db', 'query', remote, '--yes',
      `update vivu.global_chat_settings set history_minutes = ${historyMinutes} where id = 1;`
    ]);
  };

  if (databaseUrl) {
    console.log(`Dùng Session pooler IPv4 cho profile "${profile}" (${schema})...`);
    return pushAndConfigure();
  }

  console.log(`Liên kết Supabase profile "${profile}" (${schema})...`);
  const linkStatus = run(['link', '--project-ref', projectRef]);
  if (linkStatus !== 0) return linkStatus;

  return pushAndConfigure();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(runMain());
}
