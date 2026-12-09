export const BUILD_STATUSES = ['Installed', 'Planned', 'Researching'];
export const BUILD_PRIORITIES = ['Low', 'Medium', 'High'];

export function normalizeModification(entry) {
  const mod = typeof entry === 'string' ? { title: entry, category: 'Custom' } : entry;
  const status = BUILD_STATUSES.find(value => value.toLowerCase() === String(mod?.status).trim().toLowerCase());
  return { category: 'Exhaust', title: mod?.name ?? '', brand: '', date: '', notes: '',
    priority: '', estimatedCost: '', actualCost: '', ...mod, status: status ?? (mod?.status || 'Installed') };
}

export function parseCost(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return amount <= 1_000_000 ? amount : null;
}

export function validateBuildCosts(modifications) {
  for (const mod of modifications) {
    for (const [field, label] of [['estimatedCost', 'estimated'], ['actualCost', 'actual']]) {
      if (String(mod[field] ?? '').trim() && parseCost(mod[field]) === null) {
        return `Enter an ${label} cost from 0 to 1,000,000 with up to two decimal places for ${mod.title || 'the modification'}.`;
      }
    }
  }
  return '';
}

export function getBuildSummary(modifications) {
  const groups = Object.fromEntries(BUILD_STATUSES.map(status =>
    [status, { count: 0, cents: 0, missing: 0 }]));
  let total = 0;
  for (const entry of modifications) {
    const mod = normalizeModification(entry);
    if (!String(mod.title ?? '').trim() || !Object.hasOwn(groups, mod.status)) continue;
    const group = groups[mod.status];
    const cost = parseCost(mod.status === 'Installed' ? mod.actualCost : mod.estimatedCost);
    total++;
    group.count++;
    if (cost === null) group.missing++;
    else group.cents += Math.round(cost * 100);
  }
  return { groups, progress: total ? Math.round(groups.Installed.count * 100 / total) : 0 };
}
