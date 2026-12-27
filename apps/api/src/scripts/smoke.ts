const rawUrl = process.argv[2];

if (!rawUrl) {
  console.error('Usage: npm run smoke -- <base-url>');
  process.exit(1);
}

const baseUrl = rawUrl.replace(/\/+$/, '');
const origin = new URL(baseUrl).origin;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Smoke check failed: ${message}`);
  }
}

async function runSmoke(): Promise<void> {
  // 1. Page loads
  const pageRes = await fetch(baseUrl);
  assert(pageRes.ok, `GET ${baseUrl} returned ${pageRes.status}`);
  const html = await pageRes.text();
  assert(html.includes('LogiFlow'), 'Home page HTML does not mention LogiFlow');

  // 2. /api/health returns JSON with Cache-Control: no-store
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert(healthRes.status === 200, `GET /api/health returned ${healthRes.status}`);
  assert(
    healthRes.headers.get('cache-control')?.includes('no-store'),
    'GET /api/health missing Cache-Control: no-store',
  );
  const health = (await healthRes.json()) as { service?: string; status?: string };
  assert(health.service === 'logiflow-api', 'Unexpected service name in /api/health');

  // 3. Register a temporary smoke test account
  const email = `smoke-${Date.now()}@logiflow.example`;
  const registerRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Smoke Test User',
      email,
      phone: '5555019999',
      password: 'smoke-test-password-123',
    }),
  });
  assert(registerRes.status === 201, `POST /api/auth/register returned ${registerRes.status}`);
  const setCookie = registerRes.headers.get('set-cookie');
  assert(setCookie && setCookie.includes('lf_refresh='), 'Missing lf_refresh cookie on register');
  const cookiePair = setCookie.split(';')[0] ?? '';

  // 4. Refresh using cookie and Origin header
  const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: 'POST',
    headers: {
      Origin: origin,
      Cookie: cookiePair,
    },
  });
  assert(refreshRes.status === 200, `POST /api/auth/refresh returned ${refreshRes.status}`);
  const nextSetCookie = refreshRes.headers.get('set-cookie');
  const nextCookiePair = nextSetCookie ? (nextSetCookie.split(';')[0] ?? cookiePair) : cookiePair;

  // 5. Logout
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Origin: origin,
      Cookie: nextCookiePair,
    },
  });
  assert(logoutRes.status === 204, `POST /api/auth/logout returned ${logoutRes.status}`);

  console.log(`Smoke check passed against ${baseUrl}`);
}

runSmoke().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
