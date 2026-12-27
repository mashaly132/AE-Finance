import test from 'node:test';import assert from 'node:assert/strict';import {geometry,buildBOQ,makeDxf} from './takeoff-model.js';
const room={id:'r',name:'Room',shape:'rectangle',length:4,width:3,openings:2,floorBuild:.1,ceilingDrop:.2,verified:true};
test('raw and finished measurements and opening deduction',()=>{const g=geometry(room,3);assert.equal(g.area,12);assert.equal(g.perimeter,14);assert.equal(g.walls,40);assert.equal(Math.round(g.clear*100),270);});
test('missing dimensions and wall finishes are not estimated',()=>{assert.equal(geometry({...room,openings:''},3).walls,null);const rows=buildBOQ([room],3,[],{'r-floor':100});assert.equal(rows[0].total,1200);assert.equal(rows.find(x=>x.id==='r-wall').qty,null);});
test('DXF has mm units and only reviewed rectangular geometry',()=>{const d=makeDxf([room,{...room,verified:false}],3);assert.match(d,/\$INSUNITS\r\n70\r\n4/);assert.match(d,/ROOM 1 PLAN 4000 x 3000 mm/);assert.doesNotMatch(d,/ROOM 2/);});
