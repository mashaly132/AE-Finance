import {visibleLighting} from './takeoff-services.js';
// Coordinates refer to the entire reference image; bounds are view crops, not measurements.
export const mepGroups={EL:['EL','RCP'],PL:['PL']};
const limits={EL:6,RCP:4,PL:8};
const clean=(v,n=120)=>typeof v==='string'?v.trim().slice(0,n):'';
const fraction=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
const norm=v=>clean(v).toLowerCase().replace(/[\sـً-ْ]+/g,'').replace(/[أإآ]/g,'ا');
export function inBounds(p,b){return !!b&&fraction(p.x)&&fraction(p.y)&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;}
export function normalizeMEP(p,group){
 if(!mepGroups[group]||!p||!Array.isArray(p.zones)||!Array.isArray(p.annotations)||!Array.isArray(p.missing))throw Error('Invalid MEP output');
 const missing=p.missing.map(x=>clean(x,180)).filter(Boolean).slice(0,30),zones=[],seen=new Set();
 for(const z of p.zones.slice(0,50)){
  const id=clean(z?.id,50),name=clean(z?.name),b=z?.bounds;
  if(!id||!name||seen.has(id)||!b||![b.x,b.y,b.w,b.h].every(fraction)||b.w<.015||b.h<.015||b.x+b.w>1.000001||b.y+b.h>1.000001)continue;
  const bounds={x:b.x,y:b.y,w:Math.min(b.w,1-b.x),h:Math.min(b.h,1-b.y)};
  const outline=Array.isArray(z.outline)&&z.outline.length>=3&&z.outline.length<=40&&z.outline.every(p=>p&&inBounds(p,bounds))?z.outline.map(p=>({x:p.x,y:p.y})):[];
  const openings=(Array.isArray(z.openings)?z.openings:[]).slice(0,20).filter(o=>['door','window'].includes(o?.type)&&o.a&&o.b&&inBounds(o.a,bounds)&&inBounds(o.b,bounds)).map(o=>({type:o.type,a:{x:o.a.x,y:o.a.y},b:{x:o.b.x,y:o.b.y}}));
  const dimension=v=>typeof v==='number'&&v>0&&v<200?v:null;
  seen.add(id);zones.push({id,name,bounds,note:clean(z.note,180),outline,openings,horizontalM:clean(z.dimensionSource)?dimension(z.horizontalM):null,verticalM:clean(z.dimensionSource)?dimension(z.verticalM):null,dimensionSource:clean(z.dimensionSource,140)});
 }
 const annotations=[],keys=new Set();
 for(const m of p.annotations.slice(0,180)){
  const zone=zones.find(z=>z.id===m?.zoneId),evidence=clean(m?.evidence,85),note=clean(m?.note,100);
  if(!zone||!mepGroups[group].includes(m.discipline)||!Number.isInteger(m.symbol)||m.symbol<0||m.symbol>=limits[m.discipline]||!inBounds(m,zone.bounds)||!evidence||!note)continue;
  const key=[zone.id,m.discipline,m.symbol,m.x.toFixed(3),m.y.toFixed(3)].join('|');
  if(keys.has(key))continue;keys.add(key);
  annotations.push({zoneId:zone.id,room:zone.name,discipline:m.discipline,symbol:m.symbol,x:m.x,y:m.y,note,evidence,...(['top','right','bottom','left','unknown'].includes(m.wall)?{wall:m.wall}:{}),...(typeof m.offsetM==='number'&&m.offsetM>=0&&m.offsetM<200?{offsetM:m.offsetM}:{}),...(typeof m.heightM==='number'&&m.heightM>=0&&m.heightM<20?{heightM:m.heightM}:{})});
 }
 if(!zones.length&&!missing.length)throw Error('Empty MEP output');
 if(p.annotations.length>annotations.length)missing.push('تم استبعاد رموز مكررة أو غير مكتملة أو خارج منطقة الفراغ.');
 return {rooms:[],observations:[],zones,annotations,missing};
}
export function mergeMEP(draft,sourceId,group,result,uid){
 const previous=draft.mepPlans?.[sourceId]||{},zones=result.zones.map(z=>({...z,name:draft.rooms?.find(r=>norm(r.name)===norm(z.name))?.name||z.name}));
 const markers=(draft.markers||[]).filter(m=>m.sourceId!==sourceId||!m.ai||!mepGroups[group].includes(m.discipline));
 // A missing-only response must not destroy the previous useful proposal.
 if(!zones.length)return draft;
 for(const m of result.annotations){
  const zone=zones.find(z=>z.id===m.zoneId);if(!zone)continue;
  markers.push({...m,room:zone.name,id:uid(),sourceId,ai:true,mep:true,mepGroup:group});
 }
 return {...draft,mepPlans:{...draft.mepPlans,[sourceId]:{...previous,[group]:{zones,missing:result.missing,provider:result.provider,version:result.shopVersion||1}}},markers};
}
export function mergeGeneralMarkers(draft,sourceId,annotations,uid){
 const groups=draft.mepPlans?.[sourceId]||{},covered=Object.keys(groups).flatMap(g=>mepGroups[g]||[]);
 return [...(draft.markers||[]).filter(m=>m.sourceId!==sourceId||!m.ai||m.mep),...annotations.filter(m=>!covered.includes(m.discipline)).map(m=>({...m,id:uid(),sourceId,ai:true}))];
}
export function roomMEP(draft,sourceId,group,zone){
 return (draft.markers||[]).filter(m=>m.sourceId===sourceId&&mepGroups[group].includes(m.discipline)&&inBounds(m,zone.bounds)&&(m.mep?m.mepGroup===group&&m.zoneId===zone.id:!m.ai&&norm(m.room)===norm(zone.name)));
}
export function cropPosition(p,b){return {x:(p.x-b.x)/b.w,y:(p.y-b.y)/b.h};}
export function mepContext(draft){
 return {lighting:(draft.rooms||[]).map(r=>({room:r.name,counts:visibleLighting(draft,r.name)})).filter(x=>x.counts),rooms:(draft.rooms||[]).map(r=>clean(r.name,70)).filter(Boolean).slice(0,50),observations:(draft.packageObservations||draft.observations||[]).filter(o=>/كهرب|سباك|إضاءة|اضاءة|أثاث|فرش|مطبخ|حمام|تكييف|elect|plumb|light|fixture/i.test((o.trade||'')+' '+(o.description||''))).slice(0,35).map(o=>({room:clean(o.room,70),description:clean(o.description,120)}))};
}
