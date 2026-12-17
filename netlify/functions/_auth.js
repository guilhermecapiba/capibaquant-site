// Shared server-side JWT + account status ('ativo' | 'suspenso') verification helper
async function verifyActiveSubscriber(event) {
  const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return { ok: false, statusCode: 500, error: 'server_env_missing' };
  }

  const authHeader = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, statusCode: 401, error: 'missing_bearer_token' };
  }
  const token = match[1].trim();

  // 1. Validate JWT against Supabase Auth
  const userResp = await fetch(supabaseUrl + '/auth/v1/user', {
    method: 'GET',
    headers: {
      'apikey': anonKey,
      'Authorization': 'Bearer ' + token
    }
  });
  if (!userResp.ok) {
    return { ok: false, statusCode: 401, error: 'invalid_or_expired_token' };
  }
  const user = await userResp.json();
  if (!user || !user.id || !user.email) {
    return { ok: false, statusCode: 401, error: 'invalid_user_payload' };
  }

  // 2. Check manual/gateway status in public.assinantes via service_role
  const emailLower = String(user.email).toLowerCase();
  const qUrl =
    supabaseUrl +
    '/rest/v1/assinantes?select=email,status,plano,gateway_provider,updated_at&email=eq.' +
    encodeURIComponent(emailLower) +
    '&limit=1';

  const subResp = await fetch(qUrl, {
    method: 'GET',
    headers: {
      'apikey': serviceKey,
      'Authorization': 'Bearer ' + serviceKey
    }
  });
  if (!subResp.ok) {
    return { ok: false, statusCode: 500, error: 'subscriber_lookup_failed' };
  }
  const rows = await subResp.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, statusCode: 403, error: 'subscriber_not_registered', email: emailLower };
  }

  const row = rows[0];
  if (row.status !== 'ativo') {
    return { ok: false, statusCode: 403, error: 'conta_suspensa', email: emailLower, status: row.status };
  }

  return {
    ok: true,
    statusCode: 200,
    email: emailLower,
    status: row.status,
    plano: row.plano || 'essencial'
  };
}

module.exports = { verifyActiveSubscriber };
