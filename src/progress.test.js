import test from 'node:test';
import assert from 'node:assert/strict';
import { projectProgressPlan, projectProgressSummary, validateProjectProgressPlan, isProgressCategoryEligible, projectEstimatedAmounts, RESEARCHED_PROGRESS_WEIGHTS, validateEstimatedProjectBudget } from './progress.js';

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

test('researched category weights are distinct, non-uniform and sum to 100',()=>{
  const values=Object.values(RESEARCHED_PROGRESS_WEIGHTS);
  assert.equal(values.length,17);
  assert.equal(values.reduce((x,n)=>x+n,0),100);
  assert.ok(new Set(values).size>5);
});
test('a project with all researched trades has exact 100% allocation',()=>{
  const cats=Object.keys(RESEARCHED_PROGRESS_WEIGHTS).map((name,i)=>({id:'cat'+i,name,sort_order:i,active:true}));
  const plan=projectProgressPlan(cats,{});
  assert.equal(projectProgressSummary(plan).totalWeight,100);
  assert.equal(plan.cat0.weight,RESEARCHED_PROGRESS_WEIGHTS['التكسير والتعديلات المعمارية']);
  assert.equal(plan.cat5.weight,RESEARCHED_PROGRESS_WEIGHTS['الأرضيات والسيراميك']);
  assert.notEqual(plan.cat5.weight,plan.cat0.weight);
});
test('project budget is apportioned to each included category in cents',()=>{
  const plan={a:{weight:45,status:'completed'},b:{weight:35,status:'pending'},c:{weight:20,status:'pending'}};
  const p=projectEstimatedAmounts(plan,1000000);
  assert.deepEqual(p,{a:45000000,b:35000000,c:20000000});
  assert.equal(Object.values(p).reduce((x,n)=>x+n,0),100000000);
});
test('excluding a category keeps full budget distributed only across remaining categories',()=>{
  const plan={a:{weight:40,status:'completed'},b:{weight:40,status:'pending'},c:{weight:20,status:'excluded'}};
  const p=projectEstimatedAmounts(plan,1000000);
  assert.deepEqual(p,{a:50000000,b:50000000});
  assert.equal(projectProgressSummary(plan).percent,50);
});
test('budget not provided produces no monetary estimates and zero remains valid',()=>{
  const p={a:{weight:100,status:'pending'}};
  assert.equal(projectEstimatedAmounts(p,null),null);
  assert.deepEqual(projectEstimatedAmounts(p,0),{a:0});
  assert.throws(()=>validateEstimatedProjectBudget(-1));
  assert.throws(()=>validateEstimatedProjectBudget('oops'));
  assert.throws(()=>validateEstimatedProjectBudget(12.345));
});
test('custom manually saved weights always override researched defaults',()=>{
  const cats=Object.keys(RESEARCHED_PROGRESS_WEIGHTS).slice(0,3).map((name,i)=>({id:'cat'+i,name,active:true,sort_order:i}));
  const own={cat0:{weight:70,status:'completed'},cat1:{weight:30,status:'pending'}};
  assert.deepEqual(projectProgressPlan(cats,own),own);
});
