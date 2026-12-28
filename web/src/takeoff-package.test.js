import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleDraft,packageRows,addMarker,markerPosition,makeOverlayDxf,proposedPoints,disciplines} from './takeoff-package.js';
const draft={height:3,rooms:[],extras:[],prices:{},electrical:{brand:'كيون',color:'أسود'}};
const sources=[{id:'p',kind:'plan',name:'Plan.pdf — 1'},{id:'r',kind:'render',name:'Render 1'},{id:'s',kind:'render',name:'Render 2'}];
const room={name:'غرفة نوم',shape:'rectangle',length:4,width:3,source:'4 × 3 m'};
const observation={room:'غرفة نوم',trade:'أرضيات',description:'أرضية خشبية',evidence:'نمط ألواح مرئي'};
const results={p:{rooms:[room],observations:[]},r:{rooms:[],observations:[observation]},s:{rooms:[],observations:[observation]}};
test('reuse cached sources, merge repeated observations, populate finish and preserve manual measurements',()=>{
 const a=assembleDraft(draft,sources,results);assert.equal(a.rooms.length,1);assert.equal(a.rooms[0].length,4);assert.equal(a.rooms[0].floorFinish,'أرضية خشبية');assert.equal(a.rooms[0].verified,false);assert.equal(a.packageObservations.length,1);assert.equal(a.packageObservations[0].files.length,2);
 const b=assembleDraft({...a,rooms:[{...a.rooms[0],length:4.1,floorFinish:'بورسلين مراجع'}]},sources,results);assert.equal(b.rooms.length,1);assert.equal(b.rooms[0].length,4.1);assert.equal(b.rooms[0].floorFinish,'بورسلين مراجع');assert.ok(b.packageWarnings.length);
});
test('full scope includes core trades, calculated floor, no inferred plumbing/electrical/price',()=>{
 const a=assembleDraft(draft,sources,results),rows=packageRows(a);assert.ok(rows.length>45);
 assert.equal(rows.find(x=>x.id===a.rooms[0].id+'-floor').qty,12);
 assert.equal(rows.find(x=>x.id===a.rooms[0].id+'-elBoxes').qty,null);
 assert.equal(rows.find(x=>x.id===a.rooms[0].id+'-water').qty,null);
 assert.equal(rows.find(x=>x.id.startsWith('obs-')).qty,null);
 assert.ok(rows.every(r=>r.verified===false&&r.price===null));
});
test('review is invalidated by changed geometry, exclusions never counted',()=>{
 let a=assembleDraft(draft,sources,results),id=a.rooms[0].id+'-floor',row=packageRows(a).find(x=>x.id===id);
 a={...a,boqEdits:{[id]:{price:100,verified:true,reviewSignature:row.reviewSignature}}};
 row=packageRows(a).find(x=>x.id===id);assert.equal(row.total,1200);assert.ok(row.verified);
 let next={...a,rooms:[{...a.rooms[0],length:5}]};assert.equal(packageRows(next).find(x=>x.id===id).verified,false);
 next={...a,boqEdits:{[id]:{...a.boqEdits[id],scope:'excluded'}}};row=packageRows(next).find(x=>x.id===id);assert.equal(row.total,null);assert.equal(row.verified,false);
});
test('source markers require valid coordinates; calibrated overlay in DXF millimetres',()=>{
 const markers=addMarker([],{sourceId:'p',discipline:'EL',symbol:1,x:.5,y:.5,id:'1'});assert.equal(markers.length,1);
 assert.equal(addMarker(markers,{sourceId:'p',discipline:'EL',x:1.2,y:.5,id:'2'}).length,1);
 const cal={a:{x:.1,y:.5},b:{x:.5,y:.5},aspect:2,metres:4};assert.deepEqual(markerPosition(markers[0],cal),{x:4000,y:0});assert.equal(markerPosition(markers[0],{...cal,b:cal.a}),null);
 const dxf=makeOverlayDxf(markers,cal,'p');assert.match(dxf,/\$INSUNITS\r\n70\r\n4/);assert.match(dxf,/CIRCLE\r\n8\r\nEL\r\n10\r\n4000/);
 assert.doesNotMatch(makeOverlayDxf(markers,cal,'different'),/CIRCLE/);
});
test('electrical proposals are types only; drawing disciplines complete',()=>{
 assert.ok(proposedPoints('غرفة نوم').some(v=>v.includes('سرير')));
 assert.ok(proposedPoints('حمام').some(v=>v.includes('البلل')));
 assert.deepEqual(disciplines.map(d=>d.id),['AR','FL','RCP','EL','PL','HV','JN','FF']);
});
