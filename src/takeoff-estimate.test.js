import test from 'node:test';import assert from 'node:assert/strict';
import {deriveEstimate,estimateSummary,priceBook,routeLength} from './takeoff-estimate.js';
import {makeOverlayDxf} from './takeoff-package.js';
const room={id:'a',name:'غرفة نوم',shape:'rectangle',length:4,width:3,openings:2,verified:true,source:'dimensioned plan',floorFinish:'بورسلين',ceilingFinish:'محارة'};
const draft={project:'Test',construction:'طوب أحمر',height:3,rooms:[room],extras:[],prices:{},electrical:{brand:'كيون'}};
test('separate wall and ceiling plaster quantities, mortar materials and price',()=>{
 const rows=deriveEstimate(draft),get=id=>rows.find(x=>x.id==='a-'+id);
 assert.equal(get('plasterWalls-labor').qty,40);assert.equal(get('plasterWalls-labor').rate,65);assert.equal(get('plasterWalls-labor').amount,2600);
 assert.equal(get('plasterCeiling-labor').qty,12);assert.equal(get('plasterCeiling-labor').amount,960);
 assert.equal(get('plasterWalls-cement').qty,6.742);assert.equal(get('plasterWalls-sand').qty,.936);
 assert.equal(get('floor-material').key,'porcelain');assert.equal(get('floor-material').qty,13.2);
 assert.equal(get('floor-labor').qty,12);assert.equal(get('floor-labor').amount,2400);
 assert.ok(get('plaster-mesh').qty===null);assert.ok(estimateSummary(rows).missing>0);
});
test('missing dimensions are not silently treated as zero, opening allowance is explicit',()=>{
 const rows=deriveEstimate({...draft,rooms:[{...room,openings:''}]});
 const w=rows.find(x=>x.id==='a-plasterWalls-labor');assert.equal(w.qty,36.96);assert.match(w.basis,/تقديري/);
 const incomplete=deriveEstimate({...draft,rooms:[{...room,length:'',width:''}]});assert.equal(incomplete.find(x=>x.id==='a-plasterWalls-labor').qty,null);
});
test('plumbing fixtures, points and route allowances; calibrated paths update pipe quantities',()=>{
 const bath={...room,name:'حمام',length:2,width:2,openings:1,ceilingFinish:'جبس بورد'};
 const d={...draft,rooms:[bath],calibrations:{p:{a:{x:0,y:0},b:{x:1,y:0},aspect:1,metres:10}},routes:[{sourceId:'p',discipline:'PL',type:'water',room:'حمام',points:[{x:0,y:0},{x:.3,y:.4}]}]};
 assert.equal(routeLength(d.routes[0],d.calibrations.p),5);
 const rows=deriveEstimate(d),get=k=>rows.find(x=>x.id==='a-'+k);
 assert.equal(get('water-pipe').qty,5.5);assert.equal(get('drain-pipe').qty,6.6);assert.equal(get('plumbing-labor').qty,7);assert.equal(get('gypsum-board').key,'gypsumWet');
 assert.match(makeOverlayDxf([],d.calibrations.p,'p',d.routes),/LINE\r\n8\r\nPL_ROUTE/);
});
test('traditional gypsum is separate from gypsum board; estimates editable and exclusions respected',()=>{
 const d={...draft,rooms:[{...room,ceilingFinish:'جبس بلدي'}],estimateRates:{plasterLabor:80},estimateEdits:{'a-floor-labor':{excluded:true}}};
 const rows=deriveEstimate(d);
 assert.ok(rows.some(r=>r.id==='a-traditional-gypsum'));assert.ok(!rows.some(r=>r.id==='a-gypsum-board'));assert.equal(rows.find(r=>r.id==='a-plasterWalls-labor').amount,3200);assert.equal(rows.find(r=>r.id==='a-floor-labor').amount,null);
});
test('published rate source is traceable, unsourced material is not invented',()=>{
 assert.equal(priceBook.plasterLabor.rate,65);assert.match(priceBook.plasterLabor.source,/kaydc/);assert.equal(priceBook.cable.rate,null);
});
test('editable workbook roundtrip',async t=>{
 let ExcelJS;try{const m=await import('exceljs');ExcelJS=m.default||m;}catch{t.skip('ExcelJS installed in deployment only');return;}
 const {estimateWorkbook}=await import('./takeoff-estimate-export.js');
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(await estimateWorkbook(draft,deriveEstimate(draft)));
 const sheet=wb.getWorksheet('تفصيل المقايسة');assert.ok(sheet.rowCount>20);assert.match(sheet.getCell('I2').formula,/G2\*H2/);assert.ok(wb.getWorksheet('تجميع الخامات'));assert.ok(wb.getWorksheet('افتراضات وأسعار'));
});
test('render lighting count feeds foundation and finish without multiplying repeated views',()=>{
 const s=(count)=>({lighting:[{room:room.name,type:'spot',count}]});
 const d={...draft,workflowVersion:2,renderLighting:{a:s(5),b:s(7)},mepPlans:{p:{EL:{zones:[{name:room.name}]}}},markers:[{room:room.name,discipline:'EL',symbol:0},{room:room.name,discipline:'RCP',symbol:1}]};
 const rows=deriveEstimate(d);assert.equal(rows.find(x=>x.id==='a-lights').qty,7);assert.equal(rows.find(x=>x.id==='a-el-labor').qty,8);
});
