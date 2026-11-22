import test from 'node:test';
import assert from 'node:assert/strict';
import { getAdvice } from './advisor.js';

test('getAdvice sends a POST with the correct JSON payload and anonymous headers', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ answer: 'Exhaust options', recommendations: [] }) };
  });
  const vehicle = { year: 2015, make: 'Honda', model: 'Civic', trim: 'Si' };
  const result = await getAdvice(null, vehicle, 'Make my car louder', ['Intake']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/advice');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    vehicle, question: 'Make my car louder', top_k: 5, installed_mods: ['Intake'],
  });
  assert.equal(result.answer, 'Exhaust options');
});

test('getAdvice attaches a Firebase ID token for a signed-in user', async (t) => {
  let headers;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    headers = options.headers;
    return { ok: true, json: async () => ({ answer: 'ok' }) };
  });
  await getAdvice({ getIdToken: async () => 'test-token' }, { year: 2020 }, 'Better brakes');
  assert.equal(headers.Authorization, 'Bearer test-token');
});

test('getAdvice rejects non-OK API responses', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503 }));
  await assert.rejects(getAdvice(null, {}, 'Anything'), /Advisor request failed \(503\)/);
});
