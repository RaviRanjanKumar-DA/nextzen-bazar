/** The shared @nextzen/shared API client (used by web + mobile) against the real API. */
import { resetTestDb, TEST_ADMIN_PHONE } from './test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import {
  ApiError,
  createApiClient,
  createMemoryTokenStore,
  type ApiClient,
  type AuthResult,
} from '@nextzen/shared';
import { client as testClient } from './test/http';

let app: INestApplication;
let base: string;
let helper: ReturnType<typeof testClient>;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('./app.factory');
  app = await createApp();
  await app.listen(0);
  base = await app.getUrl();
  helper = testClient(app, base);
});

after(async () => {
  await app?.close();
});

function newClient(onExpired?: () => void): {
  api: ApiClient;
  store: ReturnType<typeof createMemoryTokenStore>;
} {
  const store = createMemoryTokenStore();
  return {
    api: createApiClient({
      baseUrl: `${base}/v1`,
      tokens: store,
      locale: () => 'hi',
      onSessionExpired: onExpired,
    }),
    store,
  };
}

test('login with OTP through the shared client, then /me', async () => {
  await helper.clearLimits(TEST_ADMIN_PHONE);
  const { api, store } = newClient();
  const sent = await api.auth.requestOtp('9999900001');
  assert.equal(sent.phone, TEST_ADMIN_PHONE);
  const login = (await api.auth.verifyOtp('9999900001', '123456')) as AuthResult;
  assert.equal(store.getAccessToken(), login.accessToken);
  const me = await api.auth.me();
  assert.deepEqual(me.roles, ['admin', 'customer', 'super_admin']);
  assert.ok(me.permissions.includes('users.manage'));
});

test('expired/invalid access token is refreshed automatically and the call succeeds', async () => {
  await helper.clearLimits('9876522222');
  const { api, store } = newClient();
  await api.auth.requestOtp('9876522222');
  const login = (await api.auth.verifyOtp('9876522222', '123456')) as AuthResult;
  // Simulate an expired access token: keep the refresh token, break the access token.
  store.setTokens({ ...login, accessToken: 'expired.token.value' });
  const me = await api.auth.me();
  assert.equal(me.phone, '+919876522222');
  assert.notEqual(store.getRefreshToken(), login.refreshToken, 'refresh token rotated');
});

test('API errors arrive as ApiError; logout ends the session', async () => {
  await helper.clearLimits('9876533333');
  let expired = 0;
  const { api, store } = newClient(() => expired++);
  await assert.rejects(
    api.auth.requestOtp('123'),
    (e: unknown) => e instanceof ApiError && e.status === 400 && e.code === 'BAD_REQUEST',
  );
  await api.auth.requestOtp('9876533333');
  await api.auth.verifyOtp('9876533333', '123456');
  await assert.rejects(
    api.get('/admin/users'),
    (e: unknown) => e instanceof ApiError && e.status === 403,
  );
  await api.auth.logout();
  assert.equal(store.getAccessToken(), null);
  await assert.rejects(api.auth.me(), (e: unknown) => e instanceof ApiError && e.status === 401);
  assert.equal(expired, 0, 'no refresh token left, so no refresh attempt');
});
