import test from 'node:test';
import assert from 'node:assert/strict';
import { getBuildSummary, normalizeModification, parseCost, validateBuildModifications } from './buildPlanner.js';

test('planner uses actual spend for installed mods and estimates for the wishlist', () => {
  const { groups, progress } = getBuildSummary([
    'Legacy exhaust',
    { title: 'Intake', status: 'installed', actualCost: 34.56, estimatedCost: 50 },
    { title: 'Coilovers', status: 'Planned', estimatedCost: '200.10', actualCost: 100 },
    { title: 'Wheels', status: 'Researching', estimatedCost: 0 },
    { title: '', status: 'Installed' },
  ]);
  assert.deepEqual(groups.Installed, { count: 2, cents: 3456, missing: 1 });
  assert.deepEqual(groups.Planned, { count: 1, cents: 20010, missing: 0 });
  assert.deepEqual(groups.Researching, { count: 1, cents: 0, missing: 0 });
  assert.equal(progress, 50);
});

test('planner distinguishes missing and zero costs and rejects invalid amounts', () => {
  for (const amount of ['', '-12', '2.345', '1e2', '1000000.01']) {
    assert.equal(parseCost(amount), null);
  }
  assert.equal(parseCost(0), 0);
  assert.equal(validateBuildModifications([{ title: 'Coilovers', actualCost: '' }]), '');
  assert.match(validateBuildModifications([{ title: 'Coilovers', actualCost: '-10' }]), /actual cost.*Coilovers/);
});

test('planner handles malformed input and requires a name before saving', () => {
  assert.equal(getBuildSummary({ title: 'Not a list' }).progress, 0);
  assert.match(validateBuildModifications(null), /list of modifications/);
  for (const title of ['', '   ', 123]) {
    assert.match(validateBuildModifications([{ title }]), /modification name for row 1/);
  }
  assert.equal(normalizeModification({ title: 123, name: ' Legacy intake ' }).title, 'Legacy intake');
  assert.equal(normalizeModification({ title: 'Intake', status: 'unknown' }).status, 'Researching');
  assert.equal(normalizeModification('Legacy exhaust').status, 'Installed');
});
