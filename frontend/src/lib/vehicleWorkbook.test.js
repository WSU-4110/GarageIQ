import test from 'node:test';
import assert from 'node:assert/strict';
import readExcelFile from 'read-excel-file/universal';
import { createVehicleWorkbook } from './vehicleWorkbook.js';
import { getActiveVehicle } from './vehicleData.js';

test('Excel export round-trips the active vehicle with typed costs and FR13 intervals', async () => {
  const vehicle = getActiveVehicle({ ActiveVehicleIndex: 1, Vehicles: [
    { id: 'other', Modifications: ['Other vehicle exhaust'] },
    {
      id: 'selected', Make: 'Subaru', Model: 'WRX', Mileage: '10001',
      Modifications: [
        { title: 'Coilovers', category: 'Suspension', status: 'Installed', actualCost: 799.99, notes: '=1+1' },
        { title: 'Intake', status: 'Planned', estimatedCost: 0 },
        { title: 123 },
      ],
      Services: [
        { name: 'Alignment', mileage: '9500' },
        { name: 'Legacy repair', mileage: '1e3', notes: 'Check mileage' },
        { name: 'Legacy inspection', mileage: -10, notes: 'Check mileage' },
      ],
      Reminders: [{ name: 'Alignment', mileage: '5000', months: '12' }],
      ModMaintenanceIntervals: [{ checkId: 'alignment', mode: 'existing', name: 'Alignment', mileage: '2000' }],
      OneTimeMaintenanceChecks: [{ name: 'Inspect tires', dueMileage: '10000' }],
    },
  ] });
  const file = await createVehicleWorkbook(vehicle, '2026-12-09');
  const sheets = await readExcelFile(file);

  assert.deepEqual(sheets.map(sheet => sheet.sheet),
    ['Modifications', 'Service History', 'Maintenance Reminders', 'One-Time Inspections']);
  const [mods, services, reminders, inspections] = sheets.map(sheet => sheet.data);
  assert.equal(mods.length, 3);
  assert.equal(mods[1][0], 'Coilovers');
  assert.equal(mods[1][5], null);
  assert.equal(mods[1][6], 799.99);
  assert.equal(mods[1][8], '=1+1');
  assert.equal(mods[2][5], 0);
  assert.equal(services[1][3], 9500);
  assert.equal(services[2][3], null);
  assert.equal(services[3][3], null);
  assert.equal(reminders[1][1], 5000);
  assert.equal(reminders[1][3], 2000);
  assert.equal(reminders[1][4], 12);
  assert.equal(inspections[1][3], 'due');
});
