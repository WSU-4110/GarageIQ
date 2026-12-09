import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeModText,
  isInstalledModification,
  getModMaintenanceRecommendations
} from './modMaintenanceRules.js';

import {
  validateModIntervalChoice,
  getEffectiveMaintenancePlan
} from './modMaintenanceIntervals.js';

import { getCheckWorkflow, checkSignature } from './maintenanceWorkflow.js';

const vehicle = () => ({
  Mileage: '12000',
  Modifications: [
    { title: 'Higher boost tune', category: 'Tune', status: 'Installed' }
  ],
  Reminders: [
    { name: 'Spark plugs', mileage: '5000', months: '12' }
  ],
  Services: [],
  ModMaintenanceIntervals: [],
  ModMaintenanceCheckDecisions: [],
  OneTimeMaintenanceChecks: []
});

test('Yahya 1 - normalizeModText handles punctuation, whitespace, and null', () => {
  assert.equal(normalizeModText('  ECU-TUNE!!!  '), 'ecu tune');
  assert.equal(normalizeModText('Intake & Exhaust'), 'intake and exhaust');
  assert.equal(normalizeModText('  Cold   Air   Intake  '), 'cold air intake');
  assert.equal(normalizeModText(null), '');
  assert.equal(normalizeModText(undefined), '');
});

test('Yahya 2 - isInstalledModification handles missing and invalid status', () => {
  assert.equal(isInstalledModification({ title: 'Coilovers' }), true);
  assert.equal(isInstalledModification({ title: 'Coilovers', status: 'installed' }), true);
  assert.equal(isInstalledModification({ title: 'Coilovers', status: 'Researching' }), false);
  assert.equal(isInstalledModification(null), false);
  assert.equal(isInstalledModification({ title: 'Coilovers', status: 'Removed' }), false);
});

test('Yahya 3 - recommendation engine respects the fallback setting', () => {
  const modifications = [
    { title: 'My custom map A', category: 'Tune', status: 'Installed' }
  ];

  const withFallback = getModMaintenanceRecommendations(modifications);
  const withoutFallback = getModMaintenanceRecommendations(
    modifications,
    { includeFallbacks: false }
  );

  assert.ok(withFallback.some(check => check.id === 'engine-logs'));
  assert.equal(withoutFallback.length, 0);
});

test('Yahya 4 - interval validation rejects duplicate names and invalid boundaries', () => {
  const v = vehicle();

  const duplicate = {
    checkId: 'spark-plugs',
    mode: 'new',
    name: 'SPARK-PLUGS',
    mileage: '1000',
    months: ''
  };

  assert.match(
    validateModIntervalChoice(duplicate, v),
    /already exists/
  );

  const choice = {
    checkId: 'spark-plugs',
    mode: 'existing',
    name: 'Spark plugs',
    mileage: '1000',
    months: ''
  };

  assert.equal(validateModIntervalChoice(choice, v), '');

  assert.match(
    validateModIntervalChoice({ ...choice, mileage: '750' }, v),
    /500/
  );

  assert.match(
    validateModIntervalChoice({ ...choice, mileage: '1000', months: '1.3' }, v),
    /half-month/
  );
});

test('Yahya 5 - effective plan shortens time without mutating original reminder', () => {
  const v = vehicle();

  v.ModMaintenanceIntervals = [{
    checkId: 'spark-plugs',
    mode: 'existing',
    name: 'Spark plugs',
    mileage: '',
    months: '6'
  }];

  const plan = getEffectiveMaintenancePlan(v);

  assert.equal(plan.reminders[0].mileage, '5000');
  assert.equal(plan.reminders[0].months, '6');
  assert.equal(v.Reminders[0].months, '12');
  assert.notStrictEqual(plan.reminders[0], v.Reminders[0]);
  assert.equal(plan.activeChoices.length, 1);
});

test('Yahya 6 - workflow prioritizes ignored decisions over scheduled checks', () => {
  const v = vehicle();
  const initial = getCheckWorkflow(v);
  const check = initial.pending.find(item => item.id === 'spark-plugs');

  assert.ok(check);

  v.ModMaintenanceIntervals = [{
    checkId: 'spark-plugs',
    mode: 'new',
    name: 'Boost tune spark plug inspection',
    mileage: '1000',
    months: ''
  }];

  v.ModMaintenanceCheckDecisions = [{
    checkId: check.id,
    signature: checkSignature(check),
    status: 'ignored'
  }];

  const result = getCheckWorkflow(v);

  assert.equal(result.ignored.some(item => item.id === check.id), true);
  assert.equal(result.scheduled.some(item => item.id === check.id), false);
  assert.equal(result.pending.some(item => item.id === check.id), false);
});
