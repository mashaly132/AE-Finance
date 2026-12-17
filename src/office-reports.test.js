import test from 'node:test';
import assert from 'node:assert/strict';
import { groupMonthlySupervisionCollections, isCollectedSupervision } from './office-reports.js';

const tx=(id,date,amount,client_id='alice',clientName='عميل أ',extra={})=>({
  id,transaction_type:'supervision',transaction_date:date,
  amount,client_id,clientName,...extra
});

test('only manually collected supervision is counted',()=>{
  const rows=[
    tx('s1','2026-12-01',500),
    tx('s2','2026-12-08',250),
    tx('legacy','2026-12-03',999,'alice','عميل أ',{supervision_source_deposit_id:'deposit-1'}),
    tx('deleted','2026-12-09',500,'alice','عميل أ',{deleted_at:'2026-12-10'}),
    {id:'expense',transaction_type:'expense',transaction_date:'2026-12-01',amount:12000},
    {id:'deposit',transaction_type:'deposit',transaction_date:'2026-12-02',amount:3000}
  ];
  assert.equal(rows.filter(isCollectedSupervision).length,2);
  const list=groupMonthlySupervisionCollections(rows);
  assert.equal(list.length,1);
  assert.equal(list[0].total,75000);
  assert.equal(list[0].count,2);
});
test('months never merge across years and sort newest first',()=>{
  const list=groupMonthlySupervisionCollections([
    tx('a','2025-12-05',10),tx('b','2026-01-05',20),tx('c','2026-12-01',30)
  ]);
  assert.deepEqual(list.map(m=>m.key),['2026-12','2026-01','2025-12']);
  assert.deepEqual(list.map(m=>m.total),[3000,2000,1000]);
});
test('each month shows separate customer breakdown',()=>{
  const list=groupMonthlySupervisionCollections([
    tx('a','2026-03-01',120.25),
    tx('b','2026-03-02',30.10),
    tx('c','2026-03-03',200,'bob','عميل ب'),
  ]);
  assert.equal(list[0].total,35035);
  assert.equal(list[0].clients.length,2);
  assert.deepEqual(list[0].clients.map(c=>[c.name,c.total]),[['عميل ب',20000],['عميل أ',15035]]);
  assert.equal(list[0].clients.reduce((s,c)=>s+c.total,0),list[0].total);
});
test('offline normalized cents value is used without floating point error',()=>{
  const list=groupMonthlySupervisionCollections([
    tx('a','2026-02-01',9.5,'alice','عميل أ',{cents:950}),
    tx('b','2026-02-02',10.55,'alice','عميل أ',{cents:1055}),
  ]);
  assert.equal(list[0].total,2005);
});
test('invalid dates cannot be placed in a reporting month',()=>{
  const list=groupMonthlySupervisionCollections([
    tx('no-date',null,100),tx('bad-month','2026-13-01',100),
    tx('valid','2026-11-21',100)
  ]);
  assert.deepEqual(list.map(m=>m.key),['2026-11']);
});
test('empty data gives empty report',()=>{
  assert.deepEqual(groupMonthlySupervisionCollections([]),[]);
});
test('manual supervision reversal, if recorded, changes the month it belongs to',()=>{
  const list=groupMonthlySupervisionCollections([
    tx('a','2026-04-12',100),
    tx('b','2026-04-22',-25)
  ]);
  assert.equal(list[0].total,7500);
});
