import { toDateInputValue } from './profileDates.js';

export function getVehicleServices(vehicle) {
  if (Array.isArray(vehicle?.Services)) return vehicle.Services;
  return [
    ['Oil change', vehicle?.LastOilChange],
    ['Tire rotation', vehicle?.LastTireRotation],
    ['Transmission service', vehicle?.LastTransmissionService],
  ].map(([name, date]) => ({
    name, type: 'Maintenance', date: toDateInputValue(date), mileage: '', notes: '',
  })).filter(service => service.date);
}
