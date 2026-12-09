export const BUILD_STATUSES = ['Installed', 'Planned', 'Researching'];
export const BUILD_PRIORITIES = ['Low', 'Medium', 'High'];

export function normalizeModification(entry) {
  const mod = typeof entry === 'string' ? { title: entry, category: 'Custom' } : entry;
  const rawStatus = String(mod?.status ?? '').trim();
  const status = BUILD_STATUSES.find(value => value.toLowerCase() === rawStatus.toLowerCase());
  const title = typeof mod?.title === 'string' ? mod.title : mod?.name;
  return { category: 'Exhaust', brand: '', date: '', notes: '',
    priority: '', estimatedCost: '', actualCost: '', ...mod,
    title: typeof title === 'string' ? title.trim() : '',
    status: status ?? (rawStatus ? 'Researching' : 'Installed'),
  };
}

export function normalizeModifications(entries) {
  return Array.isArray(entries) ? entries.map(normalizeModification) : [];
}

export function parseCost(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return amount <= 1_000_000 ? amount : null;
}

export function validateBuildModifications(modifications) {
  if (!Array.isArray(modifications)) return 'Could not read the list of modifications.';
  for (const [index, entry] of modifications.entries()) {
    const mod = normalizeModification(entry);
    if (!mod.title) return `Enter a modification name for row ${index + 1}.`;
    for (const [field, label] of [['estimatedCost', 'estimated'], ['actualCost', 'actual']]) {
      if (String(mod[field] ?? '').trim() && parseCost(mod[field]) === null) {
        return `Enter an ${label} cost from 0 to 1,000,000 with up to two decimal places for ${mod.title}.`;
      }
    }
  }
  return '';
}

export function getBuildSummary(modifications) {
  const groups = Object.fromEntries(BUILD_STATUSES.map(status =>
    [status, { count: 0, cents: 0, missing: 0 }]));
  let total = 0;
  for (const mod of normalizeModifications(modifications)) {
    if (!mod.title) continue;
    const group = groups[mod.status];
    const cost = parseCost(mod.status === 'Installed' ? mod.actualCost : mod.estimatedCost);
    total++;
    group.count++;
    if (cost === null) group.missing++;
    else group.cents += Math.round(cost * 100);
  }
  return { groups, progress: total ? Math.round(groups.Installed.count * 100 / total) : 0 };
}
