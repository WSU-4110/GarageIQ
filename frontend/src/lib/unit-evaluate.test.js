import test from 'node:test';
import assert from 'node:assert/strict';
import { GarageRecommendationEngine } from './recommendationRules.js';

const engine = new GarageRecommendationEngine();
const today = new Date(2026, 0, 2, 12);

test('GarageRecommendationEngine.evaluate returns no suggestions for missing vehicle', () => {
  assert.deepEqual(engine.evaluate(null, today), []);
});

test('GarageRecommendationEngine.evaluate flags only valid planned modifications', () => {
  const vehicle = { Services: [], Reminders: [], Modifications: [
    { title: 'Coilovers', status: 'Planned' },
    { title: 'Intake', status: 'Installed' },
    { title: '   ', status: 'Planned' },
    'Catback exhaust',
    { name: 'Big brake kit', status: 'Planned' },
  ] };
  const result = engine.evaluate(vehicle, today);
  assert.deepEqual(result.map(x => x.title), [
    'Check fitment: Coilovers', 'Check fitment: Big brake kit',
  ]);
  assert.ok(result.every(x => x.type === 'compatibility' && x.priority === 3));
});

test('GarageRecommendationEngine.evaluate prioritizes due maintenance before planned modifications', () => {
  const vehicle = {
    Mileage: '6000', Services: [{ name: 'Oil change', mileage: '1000' }],
    Reminders: [{ name: 'Oil change', mileage: '5000' }],
    Modifications: [{ title: 'Spoiler', status: 'Planned' }],
  };
  const result = engine.evaluate(vehicle, today);
  assert.equal(result.length, 2);
  assert.equal(result[0].type, 'maintenance');
  assert.match(result[0].title, /Oil change: Due now/);
  assert.equal(result[1].type, 'compatibility');
});

test('GarageRecommendationEngine.evaluate skips invalid reminder names', () => {
  const result = engine.evaluate({ Reminders: [{ name: '' }, null], Services: [], Modifications: [] }, today);
  assert.deepEqual(result, []);
});
