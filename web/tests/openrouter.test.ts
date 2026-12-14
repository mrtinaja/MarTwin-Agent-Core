import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createOpenRouterFlow, readOpenRouterFlow } from '../lib/openrouter-flow.ts';
import { encrypt } from '../lib/crypto.ts';

process.env.CREDENTIAL_ENCRYPTION_KEY = 'ab'.repeat(32);
test('La autorización usa PKCE S256 y guarda el verificador fuera de la URL', () => {
  const flow = createOpenRouterFlow('owner-a', 'https://martwin.onrender.com');
  const url = new URL(flow.url);
  const verifier = readOpenRouterFlow(flow.cookie, 'owner-a', url.searchParams.get('state'));
  assert.equal(url.origin, 'https://openrouter.ai');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('callback_url'), 'https://martwin.onrender.com/api/openrouter/callback');
  assert.equal(url.searchParams.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'));
  assert.equal(flow.url.includes(verifier), false);
  assert.notEqual(createOpenRouterFlow('owner-a', 'https://martwin.onrender.com').cookie, flow.cookie);
});
test('Se rechazan autorización ajena, estado distinto, manipulación y vencimiento', () => {
  const flow = createOpenRouterFlow('owner-a', 'https://martwin.onrender.com');
  const state = new URL(flow.url).searchParams.get('state');
  assert.throws(() => readOpenRouterFlow(flow.cookie, 'owner-b', state));
  assert.throws(() => readOpenRouterFlow(flow.cookie, undefined, state));
  assert.throws(() => readOpenRouterFlow(flow.cookie, 'owner-a', 'wrong-state'));
  assert.throws(() => readOpenRouterFlow(undefined, 'owner-a', state));
  const parts = flow.cookie.split('.');
  const tag = Buffer.from(parts[2], 'base64'); tag[0] ^= 1; parts[2] = tag.toString('base64');
  assert.throws(() => readOpenRouterFlow(parts.join('.'), 'owner-a', state));
  const expired = encrypt(JSON.stringify({ owner: 'owner-a', verifier: 'a'.repeat(43), state, expires: Date.now() - 1 }));
  assert.throws(() => readOpenRouterFlow(expired, 'owner-a', state));
});
