/**
 * Project completion is independent from financial transactions.
 * Each client chooses participating categories and their relative weight.
 * Excluded categories do not contribute to either numerator or denominator.
 */
export const PROJECT_PROGRESS_STATES = ['pending','completed','excluded'];
// Keep accounting-only items (such as cleaning) out of completion planning.
// The name fallback protects offline clients with an older category cache.
export const isProgressCategoryEligible = category =>
  Boolean(category && category.counts_toward_progress !== false && category.name !== 'نضافة');

export function projectProgressPlan(categories = [], saved = {}) {
  const allowed = new Set(categories.filter(isProgressCategoryEligible).map(c => c.id));
  const configured = saved && typeof saved === 'object' && !Array.isArray(saved)
    ? Object.entries(saved).filter(([id, row]) => allowed.has(id) && row && typeof row === 'object')
    : [];
  if (configured.length) return Object.fromEntries(configured.map(([id, row]) => [
    id,
    {
      weight: Number.isFinite(Number(row.weight)) && Number(row.weight) > 0 ? Number(row.weight) : 1,
      status: PROJECT_PROGRESS_STATES.includes(row.status) ? row.status : 'pending'
    }
  ]));
  const active = categories.filter(c => c.active && isProgressCategoryEligible(c)).sort((a,b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'ar'));
  if (!active.length) return {};
  const usual = Math.floor(10000 / active.length);
  let assigned = 0;
  return Object.fromEntries(active.map((cat, i) => {
    const units = i === active.length - 1 ? 10000 - assigned : usual;
    assigned += units;
    return [cat.id, { weight: units / 100, status:'pending' }];
  }));
}

export function validateProjectProgressPlan(input, categories) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('خطة الإنجاز غير صحيحة');
  const allowed = new Set(categories.filter(isProgressCategoryEligible).map(c => c.id));
  const result = {};
  for (const [id, row] of Object.entries(input)) {
    if (!allowed.has(id)) throw new Error('الخطة فيها بند غير موجود في قائمة المصروفات');
    if (!row || typeof row !== 'object' || !PROJECT_PROGRESS_STATES.includes(row.status))
      throw new Error('حالة بند الإنجاز غير صحيحة');
    const weight = Number(row.weight);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100 ||
        Math.abs(weight * 100 - Math.round(weight * 100)) > 0.000001)
      throw new Error('وزن كل بند لازم يكون أكبر من صفر وأقل من أو يساوي 100 وبحد أقصى منزلتين');
    result[id] = {weight: Math.round(weight * 100) / 100, status:row.status};
  }
  return result;
}

export function projectProgressSummary(plan = {}) {
  let totalWeight = 0, completedWeight = 0, included = 0, completed = 0, excluded = 0;
  for (const row of Object.values(plan)) {
    if (!row || row.status === 'excluded') { excluded++; continue; }
    const weightUnits = Math.round(Number(row.weight || 0) * 100);
    if (!Number.isFinite(weightUnits) || weightUnits <= 0) continue;
    totalWeight += weightUnits;
    included++;
    if (row.status === 'completed') {
      completedWeight += weightUnits;
      completed++;
    }
  }
  return {
    percent: totalWeight ? Math.round(completedWeight / totalWeight * 1000) / 10 : 0,
    included, completed, excluded,
    totalWeight: totalWeight / 100,
    completedWeight: completedWeight / 100
  };
}
