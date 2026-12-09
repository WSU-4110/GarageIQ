import writeExcelFile from 'write-excel-file/universal';
import { normalizeModifications, parseCost } from './buildPlanner.js';
import { getActiveOneTimeChecks, getVisibleReminders, oneTimeStatus } from './maintenanceWorkflow.js';
import { todayLocalISO } from './maintenanceRules.js';
import { vehicleLabel } from './vehicleData.js';
import { getVehicleServices } from './vehicleServices.js';

function buildSheet(sheet, columns, rows) {
  const header = columns.map(([value]) => ({
    value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: '#34393D',
  }));
  const data = rows.map(row => row.map((value, index) => {
    const format = columns[index][2];
    return value != null && format ? { value, format } : value ?? null;
  }));
  return {
    sheet, data: [header, ...data], stickyRowsCount: 1,
    columns: columns.map(([, width]) => ({ width })),
  };
}

function numberOrBlank(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function createVehicleWorkbook(vehicle, today = todayLocalISO()) {
  const usd = '"$"#,##0.00';
  const modifications = buildSheet('Modifications', [
    ['Modification', 30], ['Category', 18], ['Brand', 20], ['Status', 17], ['Priority', 13],
    ['Estimated cost (USD)', 24, usd], ['Actual cost (USD)', 23, usd],
    ['Installation date', 19], ['Notes', 44],
  ], normalizeModifications(vehicle.Modifications).filter(mod => mod.title).map(mod => [
    mod.title, mod.category, mod.brand, mod.status, mod.priority,
    parseCost(mod.estimatedCost), parseCost(mod.actualCost), mod.date, mod.notes,
  ]));

  const services = buildSheet('Service History', [
    ['Service', 32], ['Type', 17], ['Date', 15], ['Mileage', 15], ['Notes', 44],
  ], getVehicleServices(vehicle).map(service => [
    service.name, service.type || 'Maintenance', service.date, numberOrBlank(service.mileage), service.notes,
  ]));

  const saved = new Map((vehicle.Reminders ?? []).map(reminder => [reminder.name, reminder]));
  const { visible, all } = getVisibleReminders(vehicle);
  const visibleReminders = new Set(visible);
  const reminders = buildSheet('Maintenance Reminders', [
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
  const inspections = buildSheet('One-Time Inspections', [
    ['Inspection', 38], ['Due date', 16], ['Due mileage', 16],
    ['Status', 16], ['Created at', 27], ['Completed at', 27],
  ], (vehicle.OneTimeMaintenanceChecks ?? []).map(check => [
    check.name, check.dueDate, numberOrBlank(check.dueMileage),
    activeChecks.has(check) || check.completedAt || check.hidden
      ? oneTimeStatus(check, vehicle.Mileage, today) : 'inactive',
    check.createdAt, check.completedAt,
  ]));
  return writeExcelFile([modifications, services, reminders, inspections]).toBlob();
}

export async function downloadVehicleWorkbook(vehicle) {
  const file = await createVehicleWorkbook(vehicle);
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
