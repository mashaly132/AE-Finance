import { createClient } from '@supabase/supabase-js';
import { validateProjectProgressPlan, validateEstimatedProjectBudget } from './progress';
import { canSafelyOverwrite, dbPayload, isSameSyncedPayload } from './sync-safety';

export const officeEmail = import.meta.env.VITE_OFFICE_EMAIL || '';
export const officeUsername = import.meta.env.VITE_OFFICE_USERNAME || '';
export const url = import.meta.env.VITE_SUPABASE_URL;
export const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key && officeEmail && officeUsername);
export const supabase = configured ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

const DB = 'ae-finance-local';
const tables = ['clients', 'transactions', 'engineers', 'expense_categories'];
let activeUserId = null;
export function setActiveUser(id) { activeUserId = id ? String(id) : null; }
export function openDB() {
  if (!activeUserId) return Promise.reject(new Error('سجّل الدخول أولاً'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(`${DB}-${activeUserId}`, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const table of tables) if (!db.objectStoreNames.contains(table)) db.createObjectStore(table, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function action(table, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, mode);
    let result;
    const request = fn(tx.objectStore(table));
    if (request) {
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
    }
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
export const all = table => action(table, 'readonly', store => store.getAll());
export const get = (table, id) => action(table, 'readonly', store => store.get(id));
export const put = (table, object) => action(table, 'readwrite', store => store.put(object));
export async function wipe() { for (const table of tables) await action(table, 'readwrite', store => store.clear()); }
export const formatMoney = (cents = 0) => `${(Number(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ج.م`;
export const dateAr = iso => iso ? iso.split('-').reverse().join('/') : '';
export const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function parseCents(value) {
  const normalized = String(value).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0)).replace(/٫/g, '.').replace(/[,٬\s]/g, '');
  const numeric = Number(normalized);
  return Number.isFinite(numeric) && numeric > 0 && numeric <= 1e9 ? Math.round(numeric * 100) : null;
}
const now = () => new Date().toISOString();
export function supervisionPercent(value) {
  const percent = Number(String(value ?? 0).trim() || 0);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100 || Math.abs(percent*100-Math.round(percent*100)) > 0.000001)
    throw new Error('نسبة الإشراف لازم تكون من 0 إلى 100 وبحد أقصى رقمين بعد العلامة');
  return percent;
}
export async function updateClientDetails(clientId, details, engineerId) {
  const existing = await get('clients', clientId);
  if (!existing || !existing.active) throw new Error('العميل غير موجود أو غير مفعّل');
  const name = String(details.name ?? '').trim();
  if (!name) throw new Error('اسم العميل مطلوب');
  if (name.length > 180) throw new Error('اسم العميل طويل جدًا');
  const updated = {
    ...existing,
    name,
    project_name: String(details.project ?? '').trim() || null,
    phone: String(details.phone ?? '').trim() || null,
    address: String(details.address ?? '').trim() || null,
    notes: String(details.notes ?? '').trim() || null,
    supervision_percent: supervisionPercent(details.supervisionPercent),
    modified_by_engineer_id: engineerId,
    synced: false
  };
  await put('clients', updated);
  return updated;
}
export async function updateClientProgress(clientId, plan, budget, categories, engineerId) {
  const saved = await get('clients', clientId);
  if (!saved || !saved.active) throw new Error('العميل غير موجود أو غير مفعّل');
  const validated = validateProjectProgressPlan(plan, categories);
  const updated = {
    ...saved, progress_items: validated,
    estimated_project_budget: validateEstimatedProjectBudget(budget),
    modified_by_engineer_id:engineerId, synced:false
  };
  await put('clients', updated);
  return validated;
}
export async function updateClientSupervision(clientId, value, engineerId) {
  const client = await get('clients', clientId);
  if (!client) throw new Error('العميل غير موجود');
  const percent = supervisionPercent(value);
  await put('clients', { ...client, supervision_percent:percent, modified_by_engineer_id:engineerId, synced:false });
  return percent;
}

export async function makeClient(data, engineerId) {
  const obj = { id: crypto.randomUUID(), name: data.name.trim(), project_name: data.project?.trim() || null,
    phone: data.phone?.trim() || null, address: data.address?.trim() || null,
    notes: data.notes?.trim() || null, active: true, progress_items:{}, estimated_project_budget:null,
    supervision_percent: supervisionPercent(data.supervisionPercent), modified_by_engineer_id: engineerId, synced: false };
  await put('clients', obj); return obj;
}
export async function makeTransaction(data) {
  const obj = { id: crypto.randomUUID(), client_id: data.clientId, transaction_type: data.type,
    amount: Math.round(data.cents) / 100, transaction_date: data.date,
    description: data.type === 'supervision' ? 'نسبة إشراف' : (data.description?.trim() || (data.type === 'deposit' ? 'إيداع' : '')), notes: data.notes || null,
    expense_category_id: data.type === 'expense' ? data.categoryId : null,
    expense_kind: data.type === 'expense' ? data.kind : null,
    payment_method: data.type === 'deposit' ? data.method : null,
    received_by_engineer_id: data.type === 'deposit' ? data.recipientId : null,
    recorded_by_engineer_id: data.engineerId, modified_by_engineer_id: data.engineerId,
    deleted_at: null, created_at: now(), idempotency_key: null, supervision_source_deposit_id:null, synced: false };
  await put('transactions', obj); return obj;
}
export async function updateTransaction(id, data, engineerId) {
  const previous = await get('transactions', id);
  if (!previous || previous.deleted_at) throw new Error('المعاملة غير موجودة أو محذوفة');
  // Never spread hydrated UI rows into database payloads; keep stable ID, author and creation time.
  const changed = {
    ...previous, transaction_type: data.type, amount: Math.round(data.cents) / 100,
    transaction_date: data.date, description: data.type === 'supervision' ? 'نسبة إشراف' : (data.description?.trim() || (data.type === 'deposit' ? 'إيداع' : '')),
    notes: data.notes?.trim() || null,
    expense_category_id: data.type === 'expense' ? data.categoryId : null,
    expense_kind: data.type === 'expense' ? data.kind : null,
    payment_method: data.type === 'deposit' ? data.method : null,
    received_by_engineer_id: data.type === 'deposit' ? data.recipientId : null,
    modified_by_engineer_id: engineerId, synced: false
  };
  await put('transactions', changed); return changed;
}
export async function removeTransaction(row, engineerId) {
  const saved = await get('transactions', row.id);
  if (!saved) throw new Error('المعاملة غير موجودة');
  await put('transactions', { ...saved, deleted_at: now(), modified_by_engineer_id: engineerId, synced: false });
}
export async function pendingCount() {
  const [clients, transactions] = await Promise.all([all('clients'), all('transactions')]);
  return clients.filter(x => !x.synced).length + transactions.filter(x => !x.synced).length;
}
const fields = {
  clients:'id,name,project_name,phone,address,notes,active,supervision_percent,progress_items,estimated_project_budget,modified_by_engineer_id,updated_at',
  transactions:'id,client_id,transaction_type,amount,transaction_date,description,notes,expense_category_id,expense_kind,payment_method,received_by_engineer_id,recorded_by_engineer_id,modified_by_engineer_id,deleted_at,created_at,idempotency_key,supervision_source_deposit_id,updated_at',
  engineers:'id,display_name,active',
  expense_categories:'id,name,sort_order,active,counts_toward_progress'
};
async function pullTable(table) {
  const records=[];
  for(let start=0;;start+=1000){
    const {data,error}=await supabase.from(table).select(fields[table]).order('id').range(start,start+999);
    if(error)throw error;
    records.push(...data);
    if(data.length<1000)break;
  }
  return records;
}
async function fetchRemote(table,id) {
  const {data,error}=await supabase.from(table).select(fields[table]).eq('id',id).maybeSingle();
  if(error)throw error;
  return data;
}
async function acknowledgeSynced(table,pending,saved) {
  // Don't accidentally clear a NEW edit made while the network request was in flight.
  const current=await get(table,pending.id);
  if(!current)return;
  if(isSameSyncedPayload(table,current,pending)){
    await put(table,{...saved,synced:true});
  }else{
    await put(table,{...current,updated_at:saved.updated_at,synced:false});
  }
}
let syncInFlight=null;
async function doSyncCore(){
  if(!supabase||!navigator.onLine)return {offline:true,conflicts:[]};
  const {data:{session},error:authError}=await supabase.auth.getSession();
  if(authError)throw authError;
  if(!session)return {signedOut:true,conflicts:[]};
  const conflicts=[];
  for(const table of ['clients','transactions']){
    const pending=(await all(table)).filter(row=>!row.synced);
    for(const item of pending){
      const remote=await fetchRemote(table,item.id);
      if(remote && isSameSyncedPayload(table,item,remote)){
        await acknowledgeSynced(table,item,remote);
        continue;
      }
      // Existing rows that lack a saved remote revision are legacy local edits.
      // Never overwrite newer office data with them silently.
      if((remote&&!canSafelyOverwrite(item,remote))||(!remote&&item.updated_at)){
        conflicts.push({table,id:item.id,local:item,remote});
        continue;
      }
      const payload=dbPayload(table,item);
      if(!remote){
        const {data,error}=await supabase.from(table).insert(payload).select(fields[table]).single();
        if(error){
          if(error.code==='23505'){
            conflicts.push({table,id:item.id,local:item,remote:await fetchRemote(table,item.id)});
            continue;
          }
          throw error;
        }
        await acknowledgeSynced(table,item,data);
      }else{
        const {id,...changes}=payload;
        // The timestamp comparison is performed ATOMICALLY in PostgreSQL.
        const {data,error}=await supabase.from(table).update(changes)
          .eq('id',item.id).eq('updated_at',item.updated_at)
          .select(fields[table]).maybeSingle();
        if(error)throw error;
        if(!data){
          const latest=await fetchRemote(table,item.id);
          if(latest && isSameSyncedPayload(table,item,latest))
            await acknowledgeSynced(table,item,latest);
          else conflicts.push({table,id:item.id,local:item,remote:latest});
        }else await acknowledgeSynced(table,item,data);
      }
    }
  }
  for(const table of tables){
    const remote=await pullTable(table);
    for(const row of remote){
      const current=await get(table,row.id);
      if(current && !current.synced)continue; // queued edits take priority locally
      await put(table,{...row,synced:true});
    }
  }
  return {ok:conflicts.length===0,conflicts};
}
export function sync(){
  if(!syncInFlight)syncInFlight=doSyncCore().finally(()=>{syncInFlight=null;});
  return syncInFlight;
}
/**
 * Explicit conflict review. Neither option changes the server without an
 * optimistic revision comparison on the next sync. Never discard local changes
 * without an engineer's confirmation in the UI.
 */
export async function resolveSyncConflict(conflict,choice){
  if(!navigator.onLine)throw new Error('راجع تعارض المزامنة بعد رجوع الإنترنت');
  const {table,id,remote:seen}=conflict;
  if(!['clients','transactions'].includes(table)||!['remote','local'].includes(choice))
    throw new Error('اختيار غير صحيح');
  const latest=await fetchRemote(table,id);
  if(!latest||!seen||latest.updated_at!==seen.updated_at)
    throw new Error('نسخة السيرفر اتغيرت تاني. اضغط مزامنة وراجع النسخة الجديدة قبل الاختيار.');
  const current=await get(table,id);
  if(!current||current.synced)throw new Error('لم يعد فيه تعديل محلي يحتاج مراجعة');
  if(choice==='remote'){
    await put(table,{...latest,synced:true});
  }else{
    // The next sync will do a single conditional UPDATE using this revision.
    await put(table,{...current,updated_at:latest.updated_at,synced:false});
  }
}

export function hydrateTransactions(tx, clients, engineers, categories) {
  const c = new Map(clients.map(x => [x.id, x]));
  const e = new Map(engineers.map(x => [x.id, x]));
  const cat = new Map(categories.map(x => [x.id, x]));
  return tx.filter(x => !x.deleted_at && !(x.transaction_type === 'supervision' && x.supervision_source_deposit_id)).map(t => ({ ...t,
    cents: Math.round(Number(t.amount) * 100), clientName: c.get(t.client_id)?.name || '',
    categoryName: cat.get(t.expense_category_id)?.name || '',
    recordedName: e.get(t.recorded_by_engineer_id)?.display_name || '',
    receivedName: e.get(t.received_by_engineer_id)?.display_name || ''
  })).sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));
}
export function csvReport(tx) {
  const q = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const columns = 'التاريخ,العميل,النوع,البند,نوع الصرف,طريقة الإيداع,المستلم,سجّله,البيان,المبلغ,ملاحظات';
  return '\uFEFF' + [columns, ...[...tx].reverse().map(t => [t.transaction_date, q(t.clientName), t.transaction_type === 'deposit' ? 'إيداع' : t.transaction_type === 'supervision' ? 'نسبة إشراف' : 'صرف',
    q(t.categoryName), t.expense_kind === 'materials' ? 'خامات' : t.expense_kind === 'labor' ? 'مصنعية' : '',
    ({ cash: 'نقدي', instapay: 'InstaPay', vodafone_cash: 'Vodafone Cash' })[t.payment_method] || '',
    q(t.receivedName), q(t.recordedName), q(t.description), Number(t.amount).toFixed(2), q(t.notes)].join(','))].join('\r\n');
}

// A PIN is validated server-side. Neither plaintext nor hash is kept by the client.
export async function getPinStatuses() {
  const { data, error } = await supabase.rpc('engineer_pin_status');
  if (error) throw error;
  return data || [];
}
export async function setEngineerPin(engineerId, pin) {
  const { data, error } = await supabase.rpc('set_engineer_pin', { p_engineer_id: engineerId, p_pin: pin });
  if (error) throw error;
  return data === true;
}
export async function verifyEngineerPin(engineerId, pin) {
  const { data, error } = await supabase.rpc('verify_engineer_pin', { p_engineer_id: engineerId, p_pin: pin });
  if (error) throw error;
  return data || { ok: false };
}