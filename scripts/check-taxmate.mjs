// Read-only checks for the existing TaxMate deployment. Never print credentials or rows.
const target = 'https://bjlwgvnettayyjzdbhir.supabase.co';
const env = process.env;
const admin = env.SUPABASE_SERVICE_ROLE_KEY;
function check(label, ok, detail = '') {
  console.log(ok ? 'PASS' : 'FAIL', label, detail);
  if (!ok) process.exitCode = 1;
}
check('TaxMate project', env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') === target);
check('Supabase server credential', Boolean(admin));
check('Supabase public credential', Boolean(env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
if (process.exitCode) process.exit(1);
check('JWT configuration', (env.JWT_SECRET?.length ?? 0) >= 32);
check('Gemini configuration', Boolean(env.GEMINI_API_KEY));
function validBackupTarget(value) {
  try {
    const url = new URL(value);
    const ref = new URL(target).hostname.split('.')[0];
    const direct = url.hostname === 'db.' + ref + '.supabase.co' && url.username === 'postgres';
    const pooler = url.hostname === 'aws-0-ap-northeast-1.pooler.supabase.com' && url.username === 'postgres.' + ref;
    const password = decodeURIComponent(url.password);
    return ['postgres:', 'postgresql:'].includes(url.protocol) && (direct || pooler)
      && ['', '5432'].includes(url.port) && url.pathname === '/postgres'
      && Boolean(password) && !password.includes('[YOUR-PASSWORD]');
  } catch { return false; }
}
check('Local database backup connection configured', validBackupTarget(env.TAXMATE_DB_URL));

async function probe(label, path, key) {
  const headers = { apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  try {
    const res = await fetch(target + path, {
      method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    await res.body?.cancel();
    check(label, res.ok, 'HTTP ' + res.status);
  } catch (error) {
    check(label, false, error.cause?.code ?? error.name);
  }
}
await probe('Supabase Auth', '/auth/v1/health', env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const tables = {
  users: 'id', clients: 'id,portal_user_id', invoices: 'id,paid_amount,total_amount,tax_amount',
  payments: 'id,ca_id,client_id', payment_methods: 'id,user_id', subscriptions: 'user_id,plan',
  chart_of_accounts: 'owner_id,code', journal_entries: 'owner_id,request_id',
  ai_chat_turns: 'owner_id,request_id', gst_reconciliation: 'owner_id,client_id',
  gst_reconciliation_reviews: 'owner_id,run_id,decision',
};
for (const [table, columns] of Object.entries(tables)) {
  await probe(table, '/rest/v1/' + table + '?select=' + columns + '&limit=0', admin);
}
