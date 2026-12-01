import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const emailIndex = args.indexOf('--email');
const email = (emailIndex >= 0 ? args[emailIndex + 1] : args[0])?.trim().toLowerCase();
const remove = args.includes('--remove');
const url = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

if (!email || !email.includes('@')) {
  console.error('Cách dùng: npm run admin:grant -- --email user@example.com');
  console.error('Tùy chọn: thêm --remove để thu hồi quyền admin.');
  process.exit(1);
}
if (!url || !secretKey) {
  console.error('Thiếu SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong môi trường của terminal.');
  console.error('Chỉ chạy script local; không đưa SUPABASE_SECRET_KEY vào .env.local hoặc GitHub Variables.');
  process.exit(1);
}

const admin = createClient(url, secretKey, {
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
