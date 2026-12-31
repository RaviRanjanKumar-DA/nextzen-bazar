import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPushAddress } from './alerts.js';

test('push goes only to the browsers’ own services', () => {
  for (const ok of [
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-pn1p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/QABC',
  ])
    assert.ok(isPushAddress(ok), ok);
  for (const bad of [
    'http://fcm.googleapis.com/x',
    'https://localhost/x',
    'https://169.254.169.254/latest',
    'https://fcm.googleapis.com.evil.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://fcm.googleapis.com@evil.com/x',
    'https://evilnotify.windows.com/x',
    'nonsense',
  ])
    assert.ok(!isPushAddress(bad), bad);
});
