import test from 'node:test';
import assert from 'node:assert/strict';
import { getMakes, fallbackMakes } from './vehicleCatalog.js';

test('getMakes returns curated makes including Honda and Kia', async () => {
  const makes = await getMakes();
  assert.deepEqual(makes, fallbackMakes);
  assert.ok(makes.includes('Honda'));
  assert.ok(makes.includes('Kia'));
});

test('getMakes rejects when an AbortSignal is already aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(getMakes(controller.signal), (error) => error.name === 'AbortError');
});
