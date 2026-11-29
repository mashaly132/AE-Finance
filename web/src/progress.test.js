import test from 'node:test';
import assert from 'node:assert/strict';
import { projectProgressPlan, projectProgressSummary, validateProjectProgressPlan, isProgressCategoryEligible } from './progress.js';

const categories = [
  {id:'plumbing',name:'تأسيس سباكة',sort_order:1,active:true},
  {id:'electrical',name:'تأسيس كهرباء',sort_order:2,active:true},
  {id:'finishing',name:'تشطيب سباكة',sort_order:3,active:true},
];
test('new client plan includes active categories with weights totaling 100',()=>{
  const plan=projectProgressPlan(categories,{});
  assert.equal(Object.keys(plan).length,3);
  assert.equal(Object.values(plan).reduce((sum,row)=>sum+Math.round(row.weight*100),0),10000);
  assert.equal(projectProgressSummary(plan).percent,0);
});
test('excluded category is not completed and is removed from the denominator',()=>{
  const plan={
    plumbing:{weight:50,status:'completed'},
    electrical:{weight:30,status:'pending'},
    finishing:{weight:20,status:'excluded'}
  };
  assert.deepEqual(projectProgressSummary(plan),{
    percent:62.5, included:2,completed:1,excluded:1,totalWeight:80,completedWeight:50
  });
});
test('removing pending weight raises completion proportion; removal is not completion',()=>{
  const plan={a:{weight:20,status:'completed'},b:{weight:50,status:'pending'},c:{weight:30,status:'pending'}};
  assert.equal(projectProgressSummary(plan).percent,20);
  plan.c.status='excluded';
  assert.equal(projectProgressSummary(plan).percent,28.6);
  assert.equal(projectProgressSummary(plan).completed,1);
});
test('with all items excluded there is no false 100% completion',()=>{
  const plan={a:{weight:60,status:'excluded'},b:{weight:40,status:'excluded'}};
  assert.equal(projectProgressSummary(plan).percent,0);
  assert.equal(projectProgressSummary(plan).included,0);
});
test('all remaining completed means full completion',()=>{
  const plan={a:{weight:40,status:'completed'},b:{weight:20,status:'excluded'}};
  assert.equal(projectProgressSummary(plan).percent,100);
});
test('reopening a completed item drops completion percentage',()=>{
  const plan={a:{weight:50,status:'completed'},b:{weight:50,status:'completed'}};
  assert.equal(projectProgressSummary(plan).percent,100);
  plan.b.status='pending';
  assert.equal(projectProgressSummary(plan).percent,50);
});
test('already configured client plan is stable if global categories are added',()=>{
  const old=projectProgressPlan(categories,{plumbing:{weight:70,status:'completed'},electrical:{weight:30,status:'pending'}});
  assert.deepEqual(Object.keys(old),['plumbing','electrical']);
});
test('invalid weights and statuses do not get saved',()=>{
  assert.throws(()=>validateProjectProgressPlan({plumbing:{weight:0,status:'pending'}},categories));
  assert.throws(()=>validateProjectProgressPlan({plumbing:{weight:101,status:'pending'}},categories));
  assert.throws(()=>validateProjectProgressPlan({plumbing:{weight:20,status:'deleted'}},categories));
  assert.throws(()=>validateProjectProgressPlan({unknown:{weight:20,status:'pending'}},categories));
  assert.deepEqual(validateProjectProgressPlan({plumbing:{weight:12.25,status:'completed'}},categories),{plumbing:{weight:12.25,status:'completed'}});
});

test('cleaning appears in expenses but never in a new completion plan',()=>{
  const cleaning={id:'cleaning',name:'نضافة',sort_order:4,active:true,counts_toward_progress:false};
  const cats=[...categories,cleaning];
  assert.equal(isProgressCategoryEligible(cleaning),false);
  const plan=projectProgressPlan(cats,{});
  assert.equal(Object.prototype.hasOwnProperty.call(plan,'cleaning'),false);
  assert.equal(Object.values(plan).reduce((n,x)=>n+Math.round(x.weight*100),0),10000);
});
test('cleaning cannot enter plans even if formerly saved or edited',()=>{
  const cleaning={id:'cleaning',name:'نضافة',active:true,counts_toward_progress:false};
  const cats=[...categories,cleaning];
  const stored={plumbing:{weight:70,status:'completed'},cleaning:{weight:30,status:'completed'}};
  const cleaned=projectProgressPlan(cats,stored);
  assert.deepEqual(Object.keys(cleaned),['plumbing']);
  assert.equal(projectProgressSummary(cleaned).percent,100);
  assert.throws(()=>validateProjectProgressPlan(stored,cats),/غير موجود/);
});
test('offline stale categories also exclude cleaning by its name',()=>{
  const stale={id:'cleaning',name:'نضافة',active:true,sort_order:4};
  assert.equal(isProgressCategoryEligible(stale),false);
  const plan=projectProgressPlan([...categories,stale],{});
  assert.equal(plan.cleaning,undefined);
});
test('any other category marked accounting-only never affects completion',()=>{
  const supplies={id:'supplies',name:'مصاريف إدارية',active:true,counts_toward_progress:false};
  const plan=projectProgressPlan([...categories,supplies],{});
  assert.equal(plan.supplies,undefined);
});
