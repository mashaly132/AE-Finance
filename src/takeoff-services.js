// Review-only service coordination: no inferred pipe sizes, slopes, circuit ratings or installation approval.
export const lightingTypes=['spot','pendant','led','wall'];
const clean=v=>typeof v==='string'?v.trim().slice(0,150):'';
const norm=v=>clean(v).toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\sـً-ْ]+/g,'');
export function normalizeLighting(p){
 if(!Array.isArray(p?.lighting)||!Array.isArray(p?.missing))throw Error('Invalid lighting output');
 return {lighting:p.lighting.filter(x=>clean(x?.room)&&lightingTypes.includes(x.type)&&Number.isInteger(x.count)&&x.count>=0&&x.count<=500).map(x=>({room:clean(x.room),type:x.type,count:x.count,evidence:clean(x.evidence)})),missing:p.missing.map(clean).filter(Boolean)};
}
export function visibleLighting(draft,room){
 const views=Object.values(draft.renderLighting||{}).flatMap(v=>v.lighting||[]).filter(x=>norm(x.room)===norm(room));
 if(!views.length)return null;
 return Object.fromEntries(lightingTypes.map(t=>[t,Math.max(0,...views.filter(v=>v.type===t).map(v=>v.count))]));
}
export const lineTypes={lighting:{label:'إنارة',color:'#7851a9'},sockets:{label:'برايز',color:'#a45b1c'},ac:{label:'تكييف',color:'#187a7a'},data:{label:'تيار خفيف / نقطة نهاية منفصلة',color:'#476ca6'},cold:{label:'تغذية بارد',color:'#1769ac'},hot:{label:'تغذية ساخن',color:'#ba4135'},drain:{label:'صرف',color:'#267d79'}};
export function electricalLine(p){return p.discipline==='RCP'||p.symbol===0?'lighting':p.symbol===1?'sockets':p.symbol===4?'ac':p.symbol===2||p.symbol===3?'data':null;}
export function plumbingLine(p){return p.symbol===0?'cold':p.symbol===1?'hot':[2,7].includes(p.symbol)?'drain':null;}
export function serviceGroups(points,type){
 const classify=type==='PL'?plumbingLine:electricalLine;
 return Object.keys(lineTypes).map(key=>{
  const explicit=points.filter(p=>classify(p)===key);
  // If a fixture is visible but the model omitted its corresponding connection, show its
  // possible relationship only. Nearby explicit connection wins; no new measured point.
  const fixtures=type==='PL'&&['cold','hot','drain'].includes(key)?points.filter(p=>[3,4,5].includes(p.symbol)&&(key!=='hot'||p.symbol!==3)&&!explicit.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<.035)):[];
  return {key,...lineTypes[key],points:[...explicit,...fixtures]};
 }).filter(g=>g.points.length);
}
// Orthogonal relationship sketch, not a measured route. Only connect to a unique actual panel marker.
export function panelRoutes(zones,pointsFor){
 const all=zones.flatMap(z=>pointsFor(z)),panels=all.filter(p=>p.discipline==='EL'&&p.symbol===5);
 const panel=panels.length===1?panels[0]:null;
 const groups=zones.flatMap((z,i)=>serviceGroups(pointsFor(z),'EL').map((g,j)=>({...g,room:z.name,id:'E'+(i+1)+'-'+(j+1),target:g.key==='data'?null:panel,paths:g.key==='data'||!panel?[]:g.points.map(p=>[p,{x:p.x,y:panel.y},panel])})));
 return {panel,groups};
}
