export function supabaseErrorMessage(error) {
  if (error?.message?.includes('Invalid schema') || error?.code === 'PGRST106') {
    return (
      'Schema chưa được expose trong Supabase Data API. ' +
      'Vào Project Settings → Data API → Exposed schemas và thêm schema đang dùng.'
    );
  }
  return error?.message ?? 'Lỗi Supabase không xác định.';
}
