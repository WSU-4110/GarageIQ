import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPrice, parsePrice, priceInput, totalPrice } from './modPrice.js';

test('priceInput keeps whole dollars only', () => {
  assert.equal(priceInput('$4,600'), '4600');
  assert.equal(priceInput('1200.99'), '1200');
  assert.equal(priceInput('007'), '7');
  assert.equal(priceInput('abc'), '');
  assert.equal(priceInput('123456789'), '1234567');
});

test('parsePrice and formatPrice handle stored strings, numbers and blanks', () => {
  assert.equal(parsePrice('4600'), 4600);
  assert.equal(parsePrice(2800), 2800);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice(undefined), null);
  assert.equal(parsePrice(-5), null);
  assert.equal(formatPrice('4600'), '$4,600');
  assert.equal(formatPrice('0'), '$0');
  assert.equal(formatPrice(''), '');
});

test('totalPrice adds only mods that have a price', () => {
  assert.equal(totalPrice([{ price: '4600' }, { price: '' }, { price: 2800 }, {}]), 7400);
  assert.equal(totalPrice([{ price: '' }, {}]), null);
  assert.equal(totalPrice(null), null);
});
