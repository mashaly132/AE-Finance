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
// Representative cost allocation for a mid-range Egyptian residential fit-out
// that MAY include furniture, air conditioning, and decorative cladding.
// Sources (2026): https://tashteeby.com/eg/boq-calculator
// https://egypiana.com/tools/finishing-cost
// https://myhomeegypt.net/cost/
// These are normalized planning defaults, NOT a quotation or market price.
// The 17 listed categories sum to 100%. User-edited plans are never overwritten.
export const RESEARCHED_PROGRESS_WEIGHTS = Object.freeze({
  'التكسير والتعديلات المعمارية': 3,
  'المحارة': 4,
  'تأسيس سباكة': 6,
  'تأسيس كهرباء': 7,
  'العزل': 2,
  'الأرضيات والسيراميك': 14,
  'الجبسون بورد': 6,
  'النقاشة': 8,
  'النجارة': 7,
  'الألوميتال': 5,
  'الزجاج': 2,
  'الرخام': 3,
  'الأثاث': 5,
  'التكييف': 6,
  'تشطيب سباكة': 11,
  'تشطيب كهرباء': 6,
  'تجاليد وديكورات': 5
});

export function validateEstimatedProjectBudget(value) {
  if (value == null || String(value).trim()==='') return null;
  const number = Number(String(value).replaceAll(',','').trim());
  if (!Number.isFinite(number) || number < 0 || number > 100000000000 ||
      Math.abs(number*100-Math.round(number*100))>0.000001)
    throw new Error('ميزانية المشروع لازم تكون مبلغ موجب أو صفر وبحد أقصى منزلتين عشريتين');
  return Math.round(number * 100) / 100;
}

/** Allocation in integer piasters, normalized over included categories only. */
export function projectEstimatedAmounts(plan = {}, budget = null) {
  if (budget == null || budget === '') return null;
  const amount = validateEstimatedProjectBudget(budget);
  const sum = projectProgressSummary(plan);
  const totalUnits = Math.round(amount * 100);
  const entries = Object.entries(plan).filter(([,r])=>r.status!=='excluded' && Number(r.weight)>0);
  const allocations={};
  let allocated=0;
  entries.forEach(([id,row],index)=>{
    const units=index===entries.length-1 ? totalUnits-allocated :
      Math.round(totalUnits * Math.round(Number(row.weight)*100)/(sum.totalWeight*100));
    allocations[id]=units;
    allocated+=units;
  });
  return allocations;
}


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
  const raw = active.map(cat => Number(RESEARCHED_PROGRESS_WEIGHTS[cat.name] || 3));
  const total = raw.reduce((sum,value)=>sum+value,0);
  let assigned = 0;
  return Object.fromEntries(active.map((cat, i) => {
    const units = i === active.length - 1 ? 10000-assigned : Math.round(raw[i]/total*10000);
    assigned += units;
    return [cat.id, {weight:units/100, status:'pending'}];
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
