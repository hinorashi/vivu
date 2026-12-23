import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pageShellPlugin } from './scripts/vite-page-shell.mjs';
import { DEFAULT_SITE_URL, seoPlugin } from './scripts/vite-seo.mjs';
import { sceneEditorPlugin } from './scripts/vite-scene-editor.mjs';

export default defineConfig(({ mode }) => {
  const packageMetadata = JSON.parse(
    readFileSync(new URL('./package.json', import.meta.url), 'utf8')
  );
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const profile = process.env.VITE_SUPABASE_PROFILE?.trim()
    || fileEnv.VITE_SUPABASE_PROFILE?.trim()
    || '';
  const schema = process.env.VITE_SUPABASE_SCHEMA?.trim()
    || fileEnv.VITE_SUPABASE_SCHEMA?.trim()
    || '';
  const url = process.env.VITE_SUPABASE_URL?.trim()
    || fileEnv.VITE_SUPABASE_URL?.trim()
    || '';
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
    || fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
    || '';
  const siteUrl = process.env.VITE_SITE_URL?.trim()
    || fileEnv.VITE_SITE_URL?.trim()
    || DEFAULT_SITE_URL;
  const expectedSchema = ['dev', 'prod'].includes(mode) ? 'vivu' : undefined;
  const resolvedProfile = profile || (mode === 'dev' ? 'dev' : '');
  const resolvedSchema = schema || expectedSchema;

  if (!expectedSchema) {
    throw new Error(`Vite mode "${mode}" không được hỗ trợ. Chỉ chấp nhận dev hoặc prod.`);
  }
  if (profile && profile !== mode) {
    throw new Error(`VITE_SUPABASE_PROFILE "${profile}" không khớp mode Vite "${mode}".`);
  }
  if (schema && schema !== expectedSchema) {
    throw new Error(`VITE_SUPABASE_SCHEMA "${schema}" phải là "${expectedSchema}" cho mode "${mode}".`);
  }
  if ((url || key) && (!resolvedProfile || !url || !key)) {
    throw new Error(
      `Cấu hình Supabase mode "${mode}" chưa đủ. ` +
      `Điền đủ biến VITE_SUPABASE_* trong .env.${mode}; ` +
      `profile prod không được lấy ngầm từ .env.local.`
    );
  }

  return {
    base:'./',
    plugins:[pageShellPlugin(packageMetadata.version),seoPlugin(siteUrl),sceneEditorPlugin()],
    server:{
      // Giữ mặc định của Vite và chặn thư mục đáp án câu đố nháp khi dev chạy --host.
      fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/private/**']}
    },
    define:{
      'import.meta.env.VITE_SUPABASE_PROFILE':JSON.stringify(resolvedProfile),
      'import.meta.env.VITE_SUPABASE_SCHEMA':JSON.stringify(resolvedSchema),
      'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(key),
      'import.meta.env.VITE_APP_VERSION':JSON.stringify(packageMetadata.version)
    },
    build:{
      rollupOptions:{
        input:{
          main:fileURLToPath(new URL('./index.html',import.meta.url)),
          graph:fileURLToPath(new URL('./graph.html',import.meta.url)),
          adminGraph:fileURLToPath(new URL('./admin/graph.html',import.meta.url)),
          admin:fileURLToPath(new URL('./admin.html',import.meta.url)),
          privacy:fileURLToPath(new URL('./privacy.html',import.meta.url)),
          terms:fileURLToPath(new URL('./terms.html',import.meta.url)),
          dataDeletion:fileURLToPath(new URL('./data-deletion.html',import.meta.url)),
          changelog:fileURLToPath(new URL('./changelog.html',import.meta.url))
        }
      }
    }
  };
});
