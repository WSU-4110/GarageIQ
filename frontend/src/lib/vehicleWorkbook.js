import ExcelJS from 'exceljs';
import { normalizeModification, parseCost } from './buildPlanner.js';
import { getActiveOneTimeChecks, getVisibleReminders, oneTimeStatus } from './maintenanceWorkflow.js';
import { todayLocalISO } from './maintenanceRules.js';
import { vehicleLabel } from './vehicleData.js';
import { getVehicleServices } from './vehicleServices.js';

function addSheet(workbook, name, columns, rows) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map(([header, width, numFmt]) => ({ header, width, style: { numFmt } }));
  sheet.addRows(rows);
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF34393D' } };
  header.height = 21;
}

function numberOrBlank(value) {
  if (!String(value ?? '').trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function createVehicleWorkbook(vehicle, today = todayLocalISO()) {
  const workbook = new ExcelJS.Workbook();
  workbook.title = `GarageIQ · ${vehicle.Nickname || vehicleLabel(vehicle)}`;
  const usd = '"$"#,##0.00';
  addSheet(workbook, 'Modifications', [
    ['Modification', 30], ['Category', 18], ['Brand', 20], ['Status', 17], ['Priority', 13],
    ['Estimated cost (USD)', 24, usd], ['Actual cost (USD)', 23, usd],
    ['Installation date', 19], ['Notes', 44],
  ], (vehicle.Modifications ?? []).map(normalizeModification).filter(mod => mod.title?.trim()).map(mod => [
    mod.title, mod.category, mod.brand, mod.status, mod.priority,
    parseCost(mod.estimatedCost), parseCost(mod.actualCost), mod.date, mod.notes,
  ]));

  addSheet(workbook, 'Service History', [
    ['Service', 32], ['Type', 17], ['Date', 15], ['Mileage', 15], ['Notes', 44],
  ], getVehicleServices(vehicle).map(service => [
    service.name, service.type || 'Maintenance', service.date, numberOrBlank(service.mileage), service.notes,
  ]));

  const saved = new Map((vehicle.Reminders ?? []).map(reminder => [reminder.name, reminder]));
  const { visible, all } = getVisibleReminders(vehicle);
  const visibleReminders = new Set(visible);
  addSheet(workbook, 'Maintenance Reminders', [
    ['Reminder', 32], ['Saved miles', 17], ['Saved months', 17], ['Effective miles', 19],
    ['Effective months', 19], ['Source', 22], ['Visibility', 15], ['Related modifications', 40],
  ], all.map(reminder => {
    const base = saved.get(reminder.name);
    return [
      reminder.name, numberOrBlank(base?.mileage), numberOrBlank(base?.months),
      numberOrBlank(reminder.mileage), numberOrBlank(reminder.months),
      reminder.modBased ? (base ? 'Modification-adjusted' : 'Modification-based') : 'Custom',
      visibleReminders.has(reminder) ? 'Visible' : 'Hidden', reminder.modCauses?.join(', '),
    ];
  }));

  const activeChecks = new Set(getActiveOneTimeChecks(vehicle));
  addSheet(workbook, 'One-Time Inspections', [
    ['Inspection', 38], ['Due date', 16], ['Due mileage', 16],
    ['Status', 16], ['Created at', 27], ['Completed at', 27],
  ], (vehicle.OneTimeMaintenanceChecks ?? []).map(check => [
    check.name, check.dueDate, numberOrBlank(check.dueMileage),
    activeChecks.has(check) || check.completedAt || check.hidden
      ? oneTimeStatus(check, vehicle.Mileage, today) : 'inactive',
    check.createdAt, check.completedAt,
  ]));
  return workbook;
}

export async function downloadVehicleWorkbook(vehicle) {
  const workbook = createVehicleWorkbook(vehicle);
  const bytes = await workbook.xlsx.writeBuffer();
  const file = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  const name = (vehicle.Nickname || vehicleLabel(vehicle)).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  link.href = url;
  link.download = `GarageIQ-${name || 'vehicle'}-${todayLocalISO()}.xlsx`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
