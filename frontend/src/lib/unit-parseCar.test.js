import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCar } from './advisor.js';

test('parseCar separates year, make, model and multiword trim', () => {
  assert.deepEqual(parseCar('2018 Subaru WRX STI Limited'), {
    year: '2018', make: 'Subaru', model: 'WRX', trim: 'STI Limited',
  });
});

test('parseCar trims repeated whitespace', () => {
  assert.deepEqual(parseCar('  2020   Honda  Civic   Si  '), {
    year: '2020', make: 'Honda', model: 'Civic', trim: 'Si',
  });
});

test('parseCar handles empty input and invalid year', () => {
  assert.deepEqual(parseCar(''), { year: '', make: '', model: '', trim: '' });
  assert.deepEqual(parseCar('abc Honda Civic'), {
    year: '', make: 'Honda', model: 'Civic', trim: '',
  });
});
