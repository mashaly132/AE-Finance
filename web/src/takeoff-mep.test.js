import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMEP,mergeMEP,mergeGeneralMarkers,roomMEP,cropPosition,mepContext} from './takeoff-mep.js';
const z={id:'bed',name:'غرفة نوم',bounds:{x:.2,y:.2,w:.4,h:.3},note:'مرجع'};
const p={zoneId:'bed',discipline:'EL',symbol:0,x:.3,y:.3,note:'مفتاح إنارة الدخول',evidence:'باب ظاهر'};
let id=0;const uid=()=>String(++id);
test('MEP validates discipline, coordinates, zone, evidence and duplicates',()=>{
 const output=normalizeMEP({zones:[z,{...z,id:'bad',bounds:{x:.8,y:.2,w:.4,h:.3}}],annotations:[p,p,{...p,x:.9},{...p,discipline:'PL'},{...p,evidence:''},{...p,symbol:99}],missing:[]},'EL');
 assert.equal(output.zones.length,1);assert.equal(output.annotations.length,1);assert.equal(output.annotations[0].room,'غرفة نوم');assert.ok(output.missing.length);
 assert.equal(normalizeMEP({zones:[z],annotations:[{...p,discipline:'PL',symbol:7}],missing:[]},'PL').annotations.length,1);
 assert.throws(()=>normalizeMEP({},'EL'));
});
test('MEP re-generation preserves manual, other discipline, other source and estimate settings',()=>{
 const manual={...p,id:'manual',sourceId:'a',room:z.name,ai:false};
 const unrelated={...p,id:'other',sourceId:'b',ai:true};
 const pl={...p,discipline:'PL',id:'pl',sourceId:'a',ai:true};
 const old={...p,id:'old',sourceId:'a',ai:true};
 const original={rooms:[{name:z.name}],estimateOverrides:{test:3},markers:[manual,unrelated,pl,old]};
 const result=normalizeMEP({zones:[z],annotations:[p],missing:[]},'EL');
 const draft=mergeMEP(original,'a','EL',result,uid);
 assert.equal(draft.markers.length,4);assert.ok(draft.markers.some(m=>m.id==='manual'));assert.ok(!draft.markers.some(m=>m.id==='old'));assert.equal(draft.estimateOverrides,original.estimateOverrides);
 assert.equal(roomMEP(draft,'a','EL',z).length,2);
 const again=mergeMEP(draft,'a','EL',result,uid);assert.equal(again.markers.length,4);
 assert.equal(mergeMEP(again,'a','EL',{zones:[],annotations:[],missing:['غير واضح']},uid),again);
 const general=mergeGeneralMarkers(again,'a',[p,{...p,discipline:'AR'}],uid);assert.equal(general.filter(m=>m.mep).length,1);assert.equal(general.filter(m=>m.ai&&m.discipline==='EL'&&m.sourceId==='a').length,1);
});
test('crop coordinates and bounded context preserve actual source data',()=>{
 const pos=cropPosition(p,z.bounds);assert.ok(Math.abs(pos.x-.25)<1e-8);assert.ok(Math.abs(pos.y-1/3)<1e-8);
 const context=mepContext({rooms:[{name:z.name}],packageObservations:[{room:z.name,trade:'كهرباء',description:'إضاءة'}]});assert.deepEqual(context.rooms,[z.name]);assert.equal(context.observations.length,1);
});
