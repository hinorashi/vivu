export async function resolveAdminAccess(client, session) {
  if (!session) return { status: 'signed-out' };
  const { data, error } = await client
    .from('admins')
    .select('user_id')
    .eq('user_id', session.user.id)
    .maybeSingle();
  if (error) return { status: 'error', error };
  return { status: data ? 'granted' : 'denied' };
}

export async function loadAdminContactEmails(client) {
  const { data, error } = await client.rpc('admin_contact_emails');
  if (error) throw error;
  return [...new Set((data ?? [])
    .map(item => item.email?.trim())
    .filter(Boolean))];
}
