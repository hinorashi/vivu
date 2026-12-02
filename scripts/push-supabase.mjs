import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const args = process.argv.slice(2);
const envIndex = args.indexOf('--env');
const profile = (envIndex >= 0 ? args[envIndex + 1] : '').trim();
const schemas = {
  dev: 'vivu_dev',
  prod: 'vivu_prod'
};

if (!schemas[profile]) {
  console.error('Thiếu profile. Dùng --env dev hoặc --env prod.');
  process.exit(1);
}

const fileEnv = loadEnv(profile, process.cwd(), '');
const declaredProfile = fileEnv.VITE_SUPABASE_PROFILE?.trim()
  || (profile === 'dev' ? 'dev' : '');
const schema = fileEnv.VITE_SUPABASE_SCHEMA?.trim() || schemas[profile];
const url = fileEnv.VITE_SUPABASE_URL?.trim();

if (declaredProfile !== profile) {
  console.error(`VITE_SUPABASE_PROFILE trong .env.${profile} phải là ${profile}.`);
  process.exit(1);
}
if (schema !== schemas[profile]) {
  console.error(`VITE_SUPABASE_SCHEMA trong .env.${profile} phải là ${schemas[profile]}.`);
  process.exit(1);
}

let projectRef;
try {
  projectRef = new URL(url).hostname.match(/^([a-z]{20})\.supabase\.co$/)?.[1];
} catch {
  projectRef = undefined;
}
if (!projectRef) {
  console.error(
    `Không đọc được Supabase project ref từ VITE_SUPABASE_URL trong .env.${profile}.`
  );
  process.exit(1);
}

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

console.log(`Liên kết Supabase profile "${profile}" (${schema})...`);
const linkStatus = run(['link', '--project-ref', projectRef]);
if (linkStatus !== 0) process.exit(linkStatus);

const pushArgs = args.filter((_, index) => index !== envIndex && index !== envIndex + 1);
process.exit(run(['db', 'push', '--remote', ...pushArgs]));
