import test from 'node:test';
import assert from 'node:assert/strict';
import { supportsRecommendations, supportedPlatforms } from './vehicleCatalog.js';

test('supportsRecommendations returns false for null and empty catalog', () => {
  assert.equal(supportsRecommendations(null), false);
  assert.equal(supportsRecommendations({ Year: 2020, Make: 'Honda', Model: 'Civic' }), false);
});

test('supportsRecommendations matches explicit year, make and model case-insensitively', () => {
  const initialLength = supportedPlatforms.length;
  supportedPlatforms.push({ year: 2020, make: 'Honda', model: 'Civic' });
  try {
    assert.equal(supportsRecommendations({ Year: '2020', Make: 'HONDA', Model: 'civic' }), true);
  } finally {
    supportedPlatforms.splice(initialLength);
  }
});

test('supportsRecommendations rejects different years and models', () => {
  const initialLength = supportedPlatforms.length;
  supportedPlatforms.push({ year: 2020, make: 'Honda', model: 'Civic' });
  try {
    assert.equal(supportsRecommendations({ Year: 2019, Make: 'Honda', Model: 'Civic' }), false);
    assert.equal(supportsRecommendations({ Year: 2020, Make: 'Honda', Model: 'Accord' }), false);
  } finally {
    supportedPlatforms.splice(initialLength);
  }
});
