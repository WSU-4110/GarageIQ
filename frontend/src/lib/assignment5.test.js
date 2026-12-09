
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdviceStrategy,
  PerformanceStrategy,
  HandlingStrategy,
  GeneralStrategy,
  AdviceContext
} from './adviceStrategies.js';
import { ShopSearchClient } from './shopFinder.js';

test('1 - AdviceStrategy.getQuestion returns original question', () => {
  const strategy = new AdviceStrategy();
  assert.equal(strategy.getQuestion('Which tires?'), 'Which tires?');
  assert.equal(strategy.getQuestion(''), '');
});

test('2 - PerformanceStrategy.getQuestion adds performance guidance', () => {
  const result = new PerformanceStrategy().getQuestion('How can I tune my car?');
  assert.equal(result, 'Focus on horsepower, acceleration, and engine performance. How can I tune my car?');
});

test('3 - HandlingStrategy.getQuestion adds handling guidance', () => {
  const result = new HandlingStrategy().getQuestion('Which suspension?');
  assert.equal(result, 'Focus on handling, suspension, and cornering. Which suspension?');
});

test('4 - GeneralStrategy.getQuestion preserves the input', () => {
  const strategy = new GeneralStrategy();
  assert.equal(strategy.getQuestion('When should I change oil?'), 'When should I change oil?');
  assert.equal(strategy.getQuestion(''), '');
});

test('5 - AdviceContext.setStrategy switches strategy behavior', () => {
  const context = new AdviceContext(new GeneralStrategy());
  assert.equal(context.getQuestion('Help'), 'Help');

  context.setStrategy(new PerformanceStrategy());
  assert.equal(
    context.getQuestion('Help'),
    'Focus on horsepower, acceleration, and engine performance. Help'
  );

  context.setStrategy(new HandlingStrategy());
  assert.equal(
    context.getQuestion('Help'),
    'Focus on handling, suspension, and cornering. Help'
  );
});

test('6 - ShopSearchClient.search validates inputs, builds requests and handles errors', async (t) => {
  let request;

  const client = new ShopSearchClient('/api', async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({
        shops: [{ id: '1', name: 'Sample Shop' }]
      })
    };
  });

  await t.test('successful search with authorization and trimmed inputs', async () => {
    const shops = await client.search(
      { getIdToken: async () => 'token123' },
      { location: ' Detroit ', service: 'tuning', make: ' Jaguar ' }
    );

    assert.deepEqual(shops, [{ id: '1', name: 'Sample Shop' }]);

    const url = new URL(request.url, 'http://localhost');
    assert.equal(url.pathname, '/api/shops');
    assert.equal(url.searchParams.get('location'), 'Detroit');
    assert.equal(url.searchParams.get('service'), 'tuning');
    assert.equal(url.searchParams.get('make'), 'Jaguar');
    assert.equal(request.options.headers.Authorization, 'Bearer token123');
  });

  await t.test('invalid location rejects before fetch', async () => {
    await assert.rejects(
      client.search(null, { location: ' ' }),
      /Enter a ZIP code or city/
    );
    await assert.rejects(
      client.search(null, { location: 'x'.repeat(101) }),
      /Enter a ZIP code or city/
    );
  });

  await t.test('missing shops yields empty array', async () => {
    const emptyClient = new ShopSearchClient('/api', async () => ({
      ok: true,
      json: async () => ({})
    }));

    assert.deepEqual(
      await emptyClient.search(null, { location: 'Detroit' }),
      []
    );
  });

  await t.test('API error detail is propagated', async () => {
    const failingClient = new ShopSearchClient('/api', async () => ({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'API unavailable' })
    }));

    await assert.rejects(
      failingClient.search(null, { location: 'Detroit' }),
      /API unavailable/
    );
  });
});
