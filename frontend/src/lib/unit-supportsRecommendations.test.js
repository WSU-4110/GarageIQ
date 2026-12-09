import test from 'node:test';
import assert from 'node:assert/strict';
import { supportsRecommendations, supportedPlatforms } from './vehicleCatalog.js';

test('supportsRecommendations returns false for null and unsupported vehicles', () => {
  assert.equal(supportsRecommendations(null), false);
  assert.equal(supportsRecommendations({ Year: 2020, Make: 'Honda', Model: 'Accord' }), false);
});

test('supportsRecommendations recognizes the platforms the backend advisor covers', () => {
  assert.equal(supportsRecommendations({ Year: 2018, Make: 'Subaru', Model: 'WRX' }), true);
  assert.equal(supportsRecommendations({ Year: '2001', Make: 'chevrolet', Model: 'corvette' }), true);
  assert.equal(supportsRecommendations({ Year: 2021, Make: 'Kia', Model: 'Stinger' }), true);
  assert.equal(supportsRecommendations({ Year: 1997, Make: 'Toyota', Model: 'Supra' }), true);
  assert.equal(supportsRecommendations({ Year: 2019, Make: 'Honda', Model: 'Civic' }), true);
  assert.equal(supportsRecommendations({ Year: 2022, Make: 'Subaru', Model: 'WRX' }), false);
  assert.equal(supportsRecommendations({ Year: 2003, Make: 'Toyota', Model: 'Supra' }), false);
});

test('supportsRecommendations applies trim limits', () => {
  assert.equal(supportsRecommendations({ Year: 2014, Make: 'Honda', Model: 'Civic', Trim: 'Si' }), true);
  assert.equal(supportsRecommendations({ Year: 2014, Make: 'Honda', Model: 'Civic', Trim: 'LX' }), false);
  assert.equal(supportsRecommendations({ Year: 2014, Make: 'Honda', Model: 'Civic' }), false);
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
  supportedPlatforms.push({ year: 2020, make: 'Mazda', model: 'MX-5' });
  try {
    assert.equal(supportsRecommendations({ Year: 2019, Make: 'Mazda', Model: 'MX-5' }), false);
    assert.equal(supportsRecommendations({ Year: 2020, Make: 'Mazda', Model: 'CX-5' }), false);
  } finally {
    supportedPlatforms.splice(initialLength);
  }
});
