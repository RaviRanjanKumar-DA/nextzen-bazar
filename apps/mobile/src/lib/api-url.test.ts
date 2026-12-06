import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiUrl } from './api-url.ts';

test('env URL wins and loses its trailing slash', () => {
  assert.equal(
    resolveApiUrl('https://api.example.in/', '192.168.1.5:8081', 'android'),
    'https://api.example.in',
  );
});

test('phone on the same Wi-Fi uses the dev machine IP', () => {
  assert.equal(resolveApiUrl(undefined, '192.168.1.5:8081', 'ios'), 'http://192.168.1.5:4050');
});

test('emulator and web fallbacks', () => {
  assert.equal(resolveApiUrl(undefined, 'localhost:8081', 'android'), 'http://10.0.2.2:4050');
  assert.equal(resolveApiUrl(undefined, undefined, 'ios'), 'http://localhost:4050');
  assert.equal(resolveApiUrl(undefined, '192.168.1.5:8081', 'web'), 'http://localhost:4050');
});
