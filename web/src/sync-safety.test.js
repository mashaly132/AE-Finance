import test from 'node:test';
import assert from 'node:assert/strict';
import {canSafelyOverwrite,dbPayload,isSameSyncedPayload} from './sync-safety.js';
const row={id:'t-1',client_id:'c-1',transaction_type:'expense',amount:225.50,
  transaction_date:'2026-12-14',description:'تأسيس تكييفات',
  synced:false,updated_at:'2026-12-14T10:00:00Z',created_at:'2026-12-13T12:00:00Z',
  customUIValue:'never-send'};
test('prevents silent overwrite if another device changed server revision',()=>{
  assert.equal(canSafelyOverwrite(row,{updated_at:'2026-12-14T11:00:00Z'}),false);
  assert.equal(canSafelyOverwrite(row,{updated_at:'2026-12-14T10:00:00Z'}),true);
});
test('legacy queued edit without a known server baseline cannot overwrite',()=>{
  assert.equal(canSafelyOverwrite({...row,updated_at:undefined},row),false);
});
test('never sends IndexedDB sync flags, UI metadata, or server revision',()=>{
  const payload=dbPayload('transactions',row);
  assert.equal(payload.synced,undefined);
  assert.equal(payload.customUIValue,undefined);
  assert.equal(payload.updated_at,undefined);
  assert.equal(payload.idempotency_key,'t-1');
});
test('recognizes equivalent numeric amounts and changed values safely',()=>{
  const saved={...row,amount:'225.50',updated_at:'2026-12-14T11:00:00Z'};
  assert.equal(isSameSyncedPayload('transactions',row,saved),true);
  assert.equal(isSameSyncedPayload('transactions',row,{...saved,amount:'999.00'}),false);
});
test('client payload keeps editable progress, budget and engineer fields',()=>{
  const client={id:'c-1',name:'عميل',progress_items:{item:'completed'},
    estimated_project_budget:50000,updated_at:'a',synced:false};
  const payload=dbPayload('clients',client);
  assert.deepEqual(payload.progress_items,client.progress_items);
  assert.equal(payload.estimated_project_budget,50000);
  assert.equal(payload.updated_at,undefined);
});
