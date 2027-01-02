import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveEstimate} from './takeoff-estimate.js';
import {materialForRoom,specPriceKey} from './takeoff-materials.js';
import {normalizeFronts,frontRecords,frontQuantities,plumbingElevations,shouldGenerateMEP,zoneFrame} from './takeoff-shop.js';
import {normalizeMEP,mergeMEP} from './takeoff-mep.js';
const r={id:'r',name:'حمام',shape:'rectangle',length:4,width:3,openings:2,floorBuild:.1,ceilingDrop:.2,source:'4 × 3'};
const d={rooms:[r],height:3,construction:'طوب أحمر',extras:[],prices:{},materials:{bathWallType:'ceramic',wetFloorType:'porcelain',wetFloorBrand:'الجوهرة'}};
test('wet wall plaster follows wall finish, not floor; ceiling independent',()=>{
 const ceramic=deriveEstimate(d);
 assert.equal(ceramic.find(x=>x.id==='r-plasterWalls-labor'),undefined);
 assert.ok(ceramic.find(x=>x.id==='r-plasterCeiling-labor'));
 assert.equal(ceramic.find(x=>x.id==='r-floor-material').key,'porcelain');
 const porcelain=deriveEstimate({...d,materials:{...d.materials,bathWallType:'porcelain',wetFloorType:'ceramic'}});
 assert.ok(porcelain.find(x=>x.id==='r-plasterWalls-labor'));
 assert.equal(porcelain.find(x=>x.id==='r-wall-tile').key,'wallPorcelain');
});
test('HDF has underlay, no tile adhesive; brand-specific prices follow selected spec',()=>{
 const dry={...r,name:'غرفة نوم'},base={...d,rooms:[dry],materials:{floorType:'hdf',floorBrand:'AGT'}};
 const a=deriveEstimate(base),mat=a.find(x=>x.id==='r-floor-material');
 assert.equal(mat.key,'hdf');assert.match(mat.name,/AGT/);assert.ok(a.find(x=>x.id==='r-floor-underlay'));assert.ok(!a.find(x=>x.id==='r-floor-adhesive'));
 const b=deriveEstimate({...base,materialRates:{[mat.specKey]:500}});assert.equal(b.find(x=>x.id==='r-floor-material').rate,500);
 const c=deriveEstimate({...base,materialRates:{[mat.specKey]:500},materials:{floorType:'hdf',floorBrand:'EGGER'}});assert.equal(c.find(x=>x.id==='r-floor-material').rate,null);
});
test('front geometry validation, same wall camera views do not double count; dimensions from plan only',()=>{
 const raw={fronts:[{room:r.name,label:'W01',axis:'length',elements:[{type:'clad',x:.1,y:.1,w:.5,h:.5,description:'خشب'},{type:'panel',x:1,y:1,w:.5,h:.5,description:'invalid'}]}],missing:[]};
 const f=normalizeFronts(raw);assert.equal(f.fronts[0].elements.length,1);
 const draft={...d,shopFronts:{a:f,b:f}},sources=[{id:'a',kind:'render',name:'a'},{id:'b',kind:'render',name:'b'}];
 const records=frontRecords(draft,sources);assert.equal(records[0].width,4);assert.ok(Math.abs(records[0].height-2.7)<1e-8);
 assert.ok(Math.abs(frontQuantities(records,'r').clad-2.7)<1e-8);
 assert.equal(frontQuantities(frontRecords({...d,shopFronts:{a:{fronts:[{...f.fronts[0],axis:'unknown'}]}}},sources),'r').clad,null);
});
test('clean zone dimensions require reference and plumbing heights stay unknown unless supplied',()=>{
 const z={id:'z',name:r.name,bounds:{x:.1,y:.1,w:.5,h:.5},outline:[{x:.15,y:.15},{x:.55,y:.15},{x:.55,y:.55},{x:.15,y:.55}],horizontalM:4,verticalM:3,dimensionSource:'4.00 × 3.00',openings:[],note:''};
 const result=normalizeMEP({zones:[z],annotations:[{zoneId:'z',discipline:'PL',symbol:4,x:.3,y:.15,wall:'top',offsetM:null,heightM:null,note:'حوض',evidence:'حوض على البلان'}],missing:[]},'PL');
 assert.equal(zoneFrame(result.zones[0]).w,.4);let i=0;
 const draft=mergeMEP(d,'p','PL',{...result,shopVersion:2},()=>String(++i));assert.equal(shouldGenerateMEP(draft,'p','PL'),false);
 const fronts=plumbingElevations(draft,[{id:'p',kind:'plan',name:'plan'}]);assert.equal(fronts[0].side,'top');assert.equal(fronts[0].points[0].height,null);assert.equal(fronts[0].points[0].offsetEstimated,true);
 assert.equal(normalizeMEP({zones:[{...z,dimensionSource:''}],annotations:[],missing:[]},'PL').zones[0].horizontalM,null);
});
test('DXF contains dimensioned clean outline, no fabricated plumbing heights',async()=>{
 const {makeShopDXF}=await import('./takeoff-shop.js');
 const z={id:'z',name:r.name,bounds:{x:0,y:0,w:1,h:1},outline:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}],horizontalM:4,verticalM:3,dimensionSource:'4 x 3'};
 const result=normalizeMEP({zones:[z],annotations:[{zoneId:'z',discipline:'EL',symbol:0,x:.2,y:.2,note:'مفتاح',evidence:'مدخل'}],missing:[]},'EL');
 const draft=mergeMEP(d,'p','EL',{...result,shopVersion:2},()=> 'id');
 const cad=makeShopDXF(draft,[{id:'p',kind:'plan'}]);assert.match(cad,/EL_WALL_TRACE/);assert.match(cad,/EL_POINT_PROPOSED/);assert.match(cad,/4000 x 3000/);
});
test('lighting counts do not sum duplicate viewing angles, and panel paths require a unique DB',async()=>{
 const {visibleLighting,normalizeLighting,panelRoutes,serviceGroups}=await import('./takeoff-services.js');
 const name='غرفة نوم',lighting=(count)=>normalizeLighting({lighting:[{room:name,type:'spot',count,evidence:'visible'}],missing:[]});
 const draft={renderLighting:{a:lighting(4),b:lighting(6)}};
 assert.equal(visibleLighting(draft,name).spot,6);assert.equal(visibleLighting(draft,'مطبخ'),null);
 const zone={name},p={id:'p',discipline:'EL',symbol:1,x:.1,y:.2},db={id:'db',discipline:'EL',symbol:5,x:.8,y:.5},data={id:'d',discipline:'EL',symbol:3,x:.2,y:.2};
 assert.equal(panelRoutes([zone],()=>[p]).groups[0].paths.length,0);
 const result=panelRoutes([zone],()=>[p,db,data]);assert.equal(result.panel.id,'db');assert.equal(result.groups.find(g=>g.key==='sockets').paths[0].at(-1),db);assert.equal(result.groups.find(g=>g.key==='data').paths.length,0);
 assert.equal(serviceGroups([{discipline:'PL',symbol:0},{discipline:'PL',symbol:1},{discipline:'PL',symbol:7}],'PL').length,3);
});
test('electrical elevations preserve editable heights and identify suggested dry wall heights',async()=>{
 const {electricalElevations}=await import('./takeoff-shop.js');
 const z={id:'z',name:'غرفة نوم',bounds:{x:0,y:0,w:1,h:1},horizontalM:4,verticalM:3,dimensionSource:'4 x 3'};
 const result=normalizeMEP({zones:[z],annotations:[{zoneId:'z',discipline:'EL',symbol:0,x:.3,y:.01,wall:'top',heightM:null,note:'مفتاح',evidence:'مدخل'}],missing:[]},'EL');
 const draft=mergeMEP({...d,rooms:[{...r,name:z.name}]},'p','EL',{...result,shopVersion:2},()=> 'id');
 const sources=[{id:'p',kind:'plan'}];const front=electricalElevations(draft,sources)[0];
 assert.equal(front.points[0].height,1.1);assert.equal(front.points[0].heightEstimated,true);
 assert.equal(electricalElevations({...draft,electricalPointEdits:{id:{height:1.2}}},sources)[0].points[0].height,1.2);
});
