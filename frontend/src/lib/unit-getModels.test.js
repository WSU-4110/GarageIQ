import test from 'node:test';
import assert from 'node:assert/strict';
import { getModels } from './vehicleCatalog.js';

test('getModels does not fetch when input is incomplete or Other', async (t) => {
  let count = 0;
  t.mock.method(globalThis, 'fetch', async () => { count++; throw new Error('Unexpected fetch'); });
  assert.deepEqual(await getModels('', 2020), []);
  assert.deepEqual(await getModels('Honda', ''), []);
  assert.deepEqual(await getModels('Other', 2020), []);
  assert.equal(count, 0);
});

test('getModels deduplicates, removes empty values and sorts NHTSA results', async (t) => {
  let requestedURL;
  t.mock.method(globalThis, 'fetch', async (url) => {
    requestedURL = String(url);
    return { ok: true, json: async () => ({ Results: [
      { Model_Name: 'Civic' }, { Model_Name: 'Accord' },
      { Model_Name: 'Civic' }, { Model_Name: '' },
    ] }) };
  });
  const models = await getModels('Honda', 2020);
  assert.match(requestedURL, /GetModelsForMakeYear\/make\/Honda\/modelyear\/2020/);
  assert.deepEqual(models, ['Accord', 'Civic']);
});

test('getModels encodes manufacturer and forwards abort signal', async (t) => {
  let url, passedSignal;
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (requestURL, options) => {
    url = String(requestURL); passedSignal = options.signal;
    return { ok: true, json: async () => ({ Results: [] }) };
  });
  assert.deepEqual(await getModels('Land Rover', 2022, controller.signal), []);
  assert.match(url, /make\/Land%20Rover\/modelyear\/2022/);
  assert.equal(passedSignal, controller.signal);
});

test('getModels propagates HTTP errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 500 }));
  await assert.rejects(getModels('Honda', 2020), /Model lookup failed \(500\)/);
});
