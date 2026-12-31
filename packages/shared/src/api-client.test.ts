import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, createApiClient, createMemoryTokenStore } from './api-client.js';

type Handler = (url: URL, init: RequestInit) => { status: number; body?: unknown };
function fakeFetch(handler: Handler) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const f = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    const { status, body } = handler(url, init);
    return new Response(body === undefined ? '' : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { f, calls };
}
const tokensFor = (n: number) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: '2099-01-01T00:00:00.000Z',
  user: {
    id: 'u1',
    phone: '+919876543210',
    email: null,
    name: null,
    locale: 'hi',
    roles: ['customer'],
  },
  isNewUser: false,
});

test('sends auth + language headers and query params', async () => {
  const { f, calls } = fakeFetch(() => ({ status: 200, body: { ok: true } }));
  const store = createMemoryTokenStore();
  store.setTokens(tokensFor(1));
  const api = createApiClient({
    baseUrl: 'http://x/v1/',
    fetch: f,
    tokens: store,
    locale: () => 'hi',
  });
  await api.get('/things', { query: { page: 2, q: 'साड़ी', skip: undefined } });
  const h = calls[0]!.init.headers as Record<string, string>;
  assert.equal(h.authorization, 'Bearer access-1');
  assert.equal(h['accept-language'], 'hi');
  assert.equal(calls[0]!.url.pathname, '/v1/things');
  assert.equal(calls[0]!.url.searchParams.get('q'), 'साड़ी');
  assert.equal(calls[0]!.url.searchParams.has('skip'), false);
});

test('401 → one shared refresh for concurrent requests → retries succeed', async () => {
  let refreshCalls = 0;
  const { f } = fakeFetch((url, init) => {
    const auth = (init.headers as Record<string, string>).authorization;
    if (url.pathname.endsWith('/auth/refresh')) {
      refreshCalls++;
      return { status: 200, body: tokensFor(2) };
    }
    return auth === 'Bearer access-2'
      ? { status: 200, body: { ok: true } }
      : { status: 401, body: { error: { code: 'UNAUTHORIZED', message: 'expired' } } };
  });
  const store = createMemoryTokenStore();
  store.setTokens(tokensFor(1));
  const api = createApiClient({ baseUrl: 'http://x/v1', fetch: f, tokens: store });
  const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
  assert.deepEqual(results, [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal(refreshCalls, 1);
  assert.equal(store.getRefreshToken(), 'refresh-2');
});

test('failed refresh clears tokens, calls onSessionExpired once, throws 401', async () => {
  let expired = 0;
  const { f } = fakeFetch(() => ({
    status: 401,
    body: { error: { code: 'UNAUTHORIZED', message: 'Session expired' } },
  }));
  const store = createMemoryTokenStore();
  store.setTokens(tokensFor(1));
  const api = createApiClient({
    baseUrl: 'http://x/v1',
    fetch: f,
    tokens: store,
    onSessionExpired: () => expired++,
  });
  await assert.rejects(api.get('/a'), (e: unknown) => e instanceof ApiError && e.status === 401);
  assert.equal(expired, 1);
  assert.equal(store.getAccessToken(), null);
});

test('a lost connection during the refresh keeps the login', async () => {
  const f = (async (input: string | URL | Request) => {
    if (String(input).endsWith('/auth/refresh')) throw new Error('offline');
    return new Response('{}', { status: 401 });
  }) as typeof fetch;
  const store = createMemoryTokenStore();
  store.setTokens(tokensFor(1));
  const api = createApiClient({
    baseUrl: 'http://x/v1',
    fetch: f,
    tokens: store,
    onSessionExpired: () => assert.fail('logged out'),
  });
  await assert.rejects(api.get('/a'), (e: unknown) => e instanceof ApiError && e.isNetwork);
  assert.equal(store.getRefreshToken(), 'refresh-1');
});

test('error responses become ApiError with code, details and requestId', async () => {
  const { f } = fakeFetch(() => ({
    status: 400,
    body: {
      error: {
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Validation failed',
        details: [{ field: 'phone' }],
        requestId: 'r-1',
      },
    },
  }));
  const api = createApiClient({ baseUrl: 'http://x/v1', fetch: f });
  await assert.rejects(api.auth.requestOtp('1'), (e: unknown) => {
    assert.ok(e instanceof ApiError);
    assert.equal(e.code, 'BAD_REQUEST');
    assert.equal(e.requestId, 'r-1');
    assert.deepEqual(e.details, [{ field: 'phone' }]);
    return true;
  });
});

test('network failure → ApiError status 0', async () => {
  const f = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;
  const api = createApiClient({ baseUrl: 'http://x/v1', fetch: f });
  await assert.rejects(api.get('/a'), (e: unknown) => e instanceof ApiError && e.isNetwork);
});

test('verifyOtp stores tokens; logout clears them even if the server call fails', async () => {
  const { f } = fakeFetch((url) =>
    url.pathname.endsWith('/otp/verify') ? { status: 200, body: tokensFor(5) } : { status: 500 },
  );
  const store = createMemoryTokenStore();
  const api = createApiClient({ baseUrl: 'http://x/v1', fetch: f, tokens: store });
  await api.auth.verifyOtp('9876543210', '123456');
  assert.equal(store.getAccessToken(), 'access-5');
  await assert.rejects(api.auth.logout());
  assert.equal(store.getRefreshToken(), null);
});

test('custom refreshSession (web cookie flow) is used instead of /auth/refresh', async () => {
  const store = createMemoryTokenStore(); // no refresh token in JS — it lives in an httpOnly cookie
  const { f, calls } = fakeFetch((url, init) => {
    const auth = (init.headers as Record<string, string>).authorization;
    return auth === 'Bearer fresh' ? { status: 200, body: { ok: 1 } } : { status: 401 };
  });
  let refreshes = 0;
  const api = createApiClient({
    baseUrl: 'http://x/v1',
    fetch: f,
    tokens: store,
    refreshSession: async () => {
      refreshes++;
      await store.setTokens({ ...tokensFor(9), accessToken: 'fresh', refreshToken: '' });
      return true;
    },
  });
  assert.deepEqual(await Promise.all([api.get('/a'), api.get('/b')]), [{ ok: 1 }, { ok: 1 }]);
  assert.equal(refreshes, 1);
  assert.ok(!calls.some((c) => c.url.pathname.endsWith('/auth/refresh')));

  let expired = 0;
  const api2 = createApiClient({
    baseUrl: 'http://x/v1',
    fetch: fakeFetch(() => ({ status: 401 })).f,
    refreshSession: async () => false,
    onSessionExpired: () => expired++,
  });
  await assert.rejects(api2.get('/a'), (e: ApiError) => e.status === 401);
  assert.equal(expired, 1);
});
