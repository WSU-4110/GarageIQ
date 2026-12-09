import { useState } from 'react';

export default function VehicleExportButton({ vehicle }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function exportVehicle() {
    setBusy(true);
    setError('');
    try {
      const { downloadVehicleWorkbook } = await import('../lib/vehicleWorkbook.js');
      await downloadVehicleWorkbook(vehicle);
    } catch {
      setError('Excel export failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="vehicle-export">
    <button className="secondary-button" type="button" disabled={!vehicle || busy}
      title="Export saved modifications and maintenance for this vehicle"
      onClick={exportVehicle}>{busy ? 'Exporting…' : 'Export to Excel'}</button>
    {error && <p className="form-message error-message" role="alert">{error}</p>}
  </div>;
}
