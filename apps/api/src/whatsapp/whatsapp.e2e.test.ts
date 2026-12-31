import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { messages } from '@nextzen/i18n';
import { WHATSAPP_EVENTS, type Me, type SiteInfo, type WhatsappStatus } from '@nextzen/shared';
import { AlertsService } from '../alerts/alerts.service';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { alertTemplate, WhatsappService } from './whatsapp.service';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let env: Env;
let owner: string;
const TOKEN = 'EAAG' + 'x'.repeat(60) + 'WXYZ';

/** A stand-in for Meta. */
interface Text {
  id: string;
  name: string;
  language: string;
  status: string;
}
const meta = { texts: [] as Text[], sent: [] as Record<string, never>[], fail: '', auth: '' };
const http = ((url: string, o: RequestInit) => {
  const answer = (body: object, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  meta.auth = (o.headers as Record<string, string>).authorization!;
  if (meta.fail) return answer({ error: { message: meta.fail, code: 190 } }, 401);
  const path = new URL(url).pathname.split('/').slice(2).join('/');
  const body = o.body ? (JSON.parse(o.body as string) as Record<string, never>) : undefined;
  if (path === '20000001/messages') {
    meta.sent.push(body!);
    return answer({ messages: [{ id: 'wamid.1' }] });
  }
  if (path !== '30000001/message_templates') {
    const t = meta.texts.find((x) => x.id === path)!;
    t.status = 'PENDING';
    return answer({ success: true });
  }
  if (!body) return answer({ data: meta.texts });
  const { name, language } = body as unknown as Text;
  if (meta.texts.some((t) => t.name === name && t.language === language))
    return answer({ error: { message: 'exists already', code: 100 } }, 400);
  meta.texts.push({ id: `t${meta.texts.length}`, name, language, status: 'PENDING' });
  return answer({ id: '1', status: 'PENDING' });
}) as typeof fetch;

const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
const states = (s: WhatsappStatus) => new Set(s.templates.map((x) => x.state));
const loginBy = async () => as<SiteInfo>(await api.get('/site')).loginBy;
const connect = {
  phoneNumberId: '20000001',
  businessAccountId: '30000001',
  codes: true,
  alerts: true,
};

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  env = app.get<Env>(ENV);
  app.get(WhatsappService).http = http;
  owner = (await api.login(TEST_ADMIN_PHONE)).accessToken;
});
after(() => app.close());

test('texts for Meta: numbered, and no variable at the start or the end', () => {
  for (const l of ['hi', 'en'] as const)
    for (const e of WHATSAPP_EVENTS) {
      const { names, text } = alertTemplate(e, l);
      assert.ok(!/^\{\{|\}\}$/.test(text) && text.length < 1024, text);
      assert.deepEqual(
        [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]),
        names.map((_, i) => String(i + 1)),
      );
      assert.equal(new Set(names).size, (messages[l].alerts[e].match(/\{\{/g) ?? []).length);
    }
});

test('connect: staff only, needs a token, and never shows it again', async () => {
  const c = (await api.login('9876500061')).accessToken;
  as(await api.get('/admin/whatsapp', c), 403);
  as(await api.put('/admin/whatsapp', connect, owner), 400);
  const s = as<WhatsappStatus>(
    await api.put('/admin/whatsapp', { ...connect, token: TOKEN }, owner),
  );
  assert.deepEqual([s.tokenLast4, s.codesReady, s.problem], ['WXYZ', false, null]);
  assert.ok(!JSON.stringify(s).includes(TOKEN));
  assert.equal(meta.auth, `Bearer ${TOKEN}`);
  const rows = JSON.stringify([
    await prisma.auditLog.findMany(),
    await prisma.appSetting.findMany(),
    await prisma.integrationSetting.findMany(),
  ]);
  assert.ok(!rows.includes(TOKEN));
});

test('texts: sent once, refused ones again; codes start only after approval', async () => {
  env.SMS_PROVIDER = 'none';
  assert.equal(await loginBy(), 'none');
  as(await api.post('/auth/otp/request', { phone: '9876500062' }), 503);
  let s = as<WhatsappStatus>(await api.post('/admin/whatsapp/templates', {}, owner));
  assert.deepEqual([...states(s)], ['pending']);
  assert.equal(meta.texts.length, 2 * (WHATSAPP_EVENTS.length + 1));

  for (const t of meta.texts) t.status = 'APPROVED';
  meta.texts.find((t) => t.name === 'nz_order_out')!.status = 'REJECTED';
  s = as(await api.get('/admin/whatsapp?fresh=1', owner));
  assert.deepEqual([s.codesReady, states(s).has('rejected')], [true, true]);
  assert.equal(await loginBy(), 'whatsapp');
  s = as(await api.post('/admin/whatsapp/templates', {}, owner));
  assert.equal(s.problem, null);
  assert.equal(meta.texts.length, 2 * (WHATSAPP_EVENTS.length + 1), 'corrected, not added');
  for (const t of meta.texts) t.status = 'APPROVED';
  as(await api.get('/admin/whatsapp?fresh=1', owner));
});

test('log in with the code that came on WhatsApp', async () => {
  await api.clearLimits();
  meta.sent = [];
  const phone = '9876500062';
  const r = as<{ via: string }>(await api.post('/auth/otp/request', { phone, locale: 'en' }));
  assert.equal(r.via, 'whatsapp');
  const m = meta.sent[0] as unknown as {
    to: string;
    template: {
      name: string;
      language: { code: string };
      components: { parameters: { text: string }[] }[];
    };
  };
  assert.deepEqual(
    [m.to, m.template.name, m.template.language.code],
    ['919876500062', 'nz_login_code', 'en'],
  );
  const [text, button] = m.template.components.map((c) => c.parameters[0]!.text);
  assert.match(text!, /^\d{6}$/);
  assert.equal(text, button);
  as(await api.post('/auth/otp/verify', { phone, code: text }));

  // Meta has a problem: say so, and let them try again at once.
  meta.fail = 'Token expired';
  as(await api.post('/auth/otp/request', { phone: '9876500063' }), 502);
  meta.fail = '';
  as(await api.post('/auth/otp/request', { phone: '9876500063' }));
  env.SMS_PROVIDER = 'mock';
});

test('news: only what matters, in their language, and never after they said no', async () => {
  const alerts = app.get(AlertsService);
  const u = await api.login('9876500064');
  const tell = async (event: 'order_out' | 'order_delivered') => {
    meta.sent = [];
    await prisma.$transaction((tx) =>
      alerts.add(tx, event, u.user.id, { path: '/orders', vars: { ref: 'NZ1' } }),
    );
    while (await alerts.send());
    return meta.sent.map((m) => (m as unknown as { template: object }).template);
  };
  assert.deepEqual(await tell('order_out'), [
    {
      name: 'nz_order_out',
      language: { code: 'hi' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: 'NZ1' }] }],
    },
  ]);
  assert.deepEqual(await tell('order_delivered'), []);
  meta.fail = 'down';
  await tell('order_out'); // does not stop the others
  meta.fail = '';
  const me = as<Me>(await api.patch('/auth/me', { whatsappAlerts: false }, u.accessToken));
  assert.equal(me.whatsappAlerts, false);
  assert.deepEqual(await tell('order_out'), []);
});

test('test code to your own number; turning codes off', async () => {
  as(await api.post('/admin/whatsapp/test', {}, owner));
  const s = as<WhatsappStatus>(
    await api.put('/admin/whatsapp', { ...connect, codes: false }, owner),
  );
  assert.deepEqual([s.codesReady, s.tokenLast4], [false, 'WXYZ']);
  env.SMS_PROVIDER = 'none';
  assert.equal(await loginBy(), 'none');
  env.SMS_PROVIDER = 'mock';
});
