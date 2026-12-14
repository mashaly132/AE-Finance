// Pure helpers used by optimistic synchronization. A local edit may only
// overwrite remote state when it was based on that exact server revision.
export function canSafelyOverwrite(local,remote){
  return Boolean(local&&remote&&typeof local.updated_at==='string'&&
    local.updated_at===remote.updated_at);
}
export function comparableSnapshot(row,columns=[]){
  if(!row)return null;
  return JSON.stringify(columns.map(name=>{
    const raw=row[name];
    if(raw===undefined||raw===null||raw==='')return null;
    if(name==='amount'||name==='supervision_percent'||name==='estimated_project_budget')
      return Number(raw);
    return raw;
  }));
}
export const syncEditableColumns={
  clients:['id','name','project_name','phone','address','notes','active','supervision_percent',
    'progress_items','estimated_project_budget','modified_by_engineer_id'],
  transactions:['id','client_id','transaction_type','amount','transaction_date','description','notes',
    'expense_category_id','expense_kind','payment_method','received_by_engineer_id',
    'recorded_by_engineer_id','modified_by_engineer_id','deleted_at','created_at',
    'idempotency_key','supervision_source_deposit_id']
};
export function dbPayload(table,row){
  const result={};
  for(const key of syncEditableColumns[table]||[]){
    if(row[key]!==undefined)result[key]=row[key];
  }
  if(table==='transactions')result.idempotency_key=row.id;
  return result;
}
export function isSameSyncedPayload(table,local,remote){
  if(!local||!remote)return false;
  const keys=(syncEditableColumns[table]||[]).filter(k=>k!=='idempotency_key');
  return comparableSnapshot(local,keys)===comparableSnapshot(remote,keys);
}
