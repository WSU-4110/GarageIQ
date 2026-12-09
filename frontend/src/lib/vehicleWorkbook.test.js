import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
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
      ],
      Services: [{ name: 'Alignment', mileage: '9500' }],
      Reminders: [{ name: 'Alignment', mileage: '5000', months: '12' }],
      ModMaintenanceIntervals: [{ checkId: 'alignment', mode: 'existing', name: 'Alignment', mileage: '2000' }],
      OneTimeMaintenanceChecks: [{ name: 'Inspect tires', dueMileage: '10000' }],
    },
  ] });
  const bytes = await createVehicleWorkbook(vehicle, '2026-12-09').xlsx.writeBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);

  assert.deepEqual(workbook.worksheets.map(sheet => sheet.name),
    ['Modifications', 'Service History', 'Maintenance Reminders', 'One-Time Inspections']);
  const mods = workbook.getWorksheet('Modifications');
  assert.equal(mods.rowCount, 3);
  assert.equal(mods.getCell('A2').value, 'Coilovers');
  assert.equal(mods.getCell('F2').value, null);
  assert.equal(mods.getCell('G2').value, 799.99);
  assert.equal(mods.getCell('I2').value, '=1+1');
  assert.equal(mods.getCell('F3').value, 0);
  assert.equal(workbook.getWorksheet('Service History').getCell('D2').value, 9500);
  const reminders = workbook.getWorksheet('Maintenance Reminders');
  assert.equal(reminders.getCell('B2').value, 5000);
  assert.equal(reminders.getCell('D2').value, 2000);
  assert.equal(reminders.getCell('E2').value, 12);
  assert.equal(workbook.getWorksheet('One-Time Inspections').getCell('D2').value, 'due');
});
