import { createClient } from '@supabase/supabase-js';
import { loadEnv } from 'vite';

const args = process.argv.slice(2);
const emailIndex = args.indexOf('--email');
const email = (emailIndex >= 0 ? args[emailIndex + 1] : args[0])?.trim().toLowerCase();
const remove = args.includes('--remove');
const envIndex = args.indexOf('--env');
const profile = (envIndex >= 0 ? args[envIndex + 1] : process.env.VITE_SUPABASE_PROFILE)?.trim();
const schemas = {
  dev: 'vivu_dev',
  prod: 'vivu_prod'
};

if (!schemas[profile]) {
  console.error('Thiếu profile. Dùng --env dev hoặc --env prod.');
  console.error('Ví dụ: npm run admin:grant:dev -- --email user@example.com');
  process.exit(1);
}

const fileEnv = loadEnv(profile, process.cwd(), '');
const fileProfile = fileEnv.VITE_SUPABASE_PROFILE?.trim()
  || (profile === 'dev' ? 'dev' : '');
if (fileProfile !== profile) {
  console.error(`VITE_SUPABASE_PROFILE trong .env.${profile} phải là ${profile}.`);
  process.exit(1);
}
const schema = fileEnv.VITE_SUPABASE_SCHEMA?.trim() || schemas[profile];
if (schema !== schemas[profile]) {
  console.error(`Schema ${schema || '(trống)'} không khớp profile ${profile}.`);
  process.exit(1);
}

const url = fileEnv.VITE_SUPABASE_URL?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

if (!email || !email.includes('@')) {
  console.error(`Cách dùng: npm run admin:grant:${profile} -- --email user@example.com`);
  console.error('Tùy chọn: thêm --remove để thu hồi quyền admin.');
  process.exit(1);
}
if (!url || !secretKey) {
  console.error(`Thiếu cấu hình Supabase cho profile ${profile} hoặc SUPABASE_SECRET_KEY trong terminal.`);
  console.error(`Điền VITE_SUPABASE_URL trong .env.${profile}; giữ SUPABASE_SECRET_KEY trong process terminal.`);
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  db: { schema },
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

let user = null;
for (let page = 1; page <= 100; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find(candidate => candidate.email?.toLowerCase() === email);
  if (user || data.users.length < 1000) break;
}

if (!user) {
  console.error(`Không tìm thấy người dùng Supabase có email ${email}. Hãy đăng nhập ít nhất một lần trước.`);
  process.exit(1);
}

const operation = remove
  ? admin.from('admins').delete().eq('user_id', user.id)
  : admin.from('admins').upsert({ user_id: user.id }, { onConflict: 'user_id' });
const { error } = await operation;
if (error) throw error;

console.log(`${remove ? 'Đã thu hồi' : 'Đã cấp'} quyền admin cho:`);
console.log(`  Email: ${email}`);
console.log(`  UUID: ${user.id}`);
console.log(`  Profile/schema: ${profile}/${schema}`);
