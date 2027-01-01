import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://127.0.0.1:3289';
const redirects = {
  '/ca/dashboard': '/login', '/ca/accounting': '/login', '/client/dashboard': '/login',
  '/portal/invoices': '/portal/login', '/admin/payments': '/admin/login',
  '/dashboard/invoices/new': '/ca/invoices/create', '/dashboard/settings/profile': '/ca/settings/profile',
  '/dashboard/clients': '/ca/clients', '/portal/support': '/client/support',
  '/privacy': '/privacy-policy', '/updates': '/features', '/client/ca': '/client/my-ca',
};
const paths = ['/', '/tour', '/security', '/for-individuals', '/for-chartered-accountants', '/about', '/faq', '/features', '/pricing', '/privacy-policy', '/terms-of-service',
  '/refund-policy', '/talk-sales', '/login', '/portal/login', '/admin/login', '/register',
  '/favicon.ico', '/logo.png', ...Object.keys(redirects), '/api/admin/stripe-test',
  '/api/payments/create-order', '/api/ai/chat'];
let failed = 0;
for (const path of paths) {
  try {
    const api = path.startsWith('/api/');
    const res = await fetch(new URL(path, base), {
      method: api ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(15000),
    });
    const target = redirects[path];
    const response = await res.arrayBuffer();
    assert.equal(res.status, target ? 307 : api ? 401 : 200);
    if (target) {
      const location = new URL(res.headers.get('location'), base);
      assert.equal(location.pathname, target);
      if (target.endsWith('/login')) assert.equal(location.searchParams.get('redirectTo'), path);
    }
    if (path === '/') {
      const html = Buffer.from(response).toString();
      assert.match(html, /logo.png/);
      assert.doesNotMatch(html, /Admin Panel/);
      assert.match(html, /Built by Abhinav/);
      assert.match(html, /Open navigation/);
      assert.match(html, /class="tm-section tm-help"/);
      assert.match(html, /class="tm-assistance"/);
      assert.match(html, /Open TaxMate help/);
    }
    console.log('PASS', path, res.status, target || '');
  } catch (error) {
    console.error('FAIL', path, error.message);
    failed++;
  }
}
console.log(paths.length - failed, 'passed,', failed, 'failed');
if (failed) process.exitCode = 1;
