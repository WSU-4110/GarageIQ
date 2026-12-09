import { BUILD_STATUSES, getBuildSummary } from '../lib/buildPlanner.js';

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const costLabels = { Installed: 'Actual spend', Planned: 'Estimated cost', Researching: 'Estimated cost' };

export default function BuildPlanner({ modifications }) {
  const { groups, progress } = getBuildSummary(modifications);
  return <section className="garage-panel build-planner" aria-labelledby="build-planner-title">
    <h2 id="build-planner-title">Build planner</h2>
    <div className="maintenance-summary">
      {BUILD_STATUSES.map(status => {
        const { count, cents, missing } = groups[status];
        return <div key={status}>
          <small>{status} · {count}</small>
          <strong>{count && missing === count ? '—' : currency.format(cents / 100)}</strong>
          <span>{costLabels[status]}</span>
          {missing > 0 && <p className="field-hint">{missing} without a cost</p>}
        </div>;
      })}
    </div>
    <label className="build-progress">
      <span>Build progress · {progress}% installed</span>
      <progress value={progress} max={100} />
    </label>
  </section>;
}
