import { resolveAuthProviders } from './auth-config.js';

const mode = import.meta.env.MODE;
const declaredProfile = import.meta.env.VITE_SUPABASE_PROFILE?.trim() ?? '';
const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const environment = declaredProfile || mode;
const schemas = {
  dev: 'vivu_dev',
  prod: 'vivu_prod'
};

const schema = import.meta.env.VITE_SUPABASE_SCHEMA?.trim()
  || schemas[environment];

if (Boolean(url) !== Boolean(key)) {
  throw new Error('Cấu hình Supabase thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY.');
}
if (url && !declaredProfile) {
  throw new Error(
    `Môi trường "${mode}" đã nhận URL Supabase nhưng thiếu VITE_SUPABASE_PROFILE. ` +
    `Cấu hình phải nằm trong .env.${mode}.`
  );
}
if (environment !== mode || !schemas[environment]) {
  throw new Error(
    `VITE_SUPABASE_PROFILE "${environment || '(trống)'}" không khớp mode Vite "${mode}". ` +
    'Chỉ chấp nhận cặp dev/dev hoặc prod/prod.'
  );
}
if (schema !== schemas[environment]) {
  throw new Error(
    `Schema Supabase "${schema || '(trống)'}" không khớp profile "${environment}". ` +
    `Cần dùng "${schemas[environment]}".`
  );
}

export const supabaseConfig = Object.freeze({
  profile: environment,
  schema,
  url,
  key
});

export const authProviders = resolveAuthProviders({
  google: import.meta.env.VITE_AUTH_GOOGLE_ENABLED,
  facebook: import.meta.env.VITE_AUTH_FACEBOOK_ENABLED
});

export const supabaseClientOptions = auth => ({
  db: { schema: supabaseConfig.schema },
  auth
});
