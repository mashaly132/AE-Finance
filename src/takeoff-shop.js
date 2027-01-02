import {serviceGroups} from './takeoff-services.js';
import {geometry,num} from './takeoff-model.js';
import {roomMEP,cropPosition} from './takeoff-mep.js';
const clean=(v,n=100)=>typeof v==='string'?v.trim().slice(0,n):'';
export const normRoom=v=>clean(v).toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\sـً-ْ]+/g,'');
const frac=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
export const sides=['top','right','bottom','left'];
export const sideLabels={top:'الحائط العلوي بالبلان',right:'الحائط الأيمن بالبلان',bottom:'الحائط السفلي بالبلان',left:'الحائط الأيسر بالبلان',unknown:'الحائط يحتاج تحديد'};
export function normalizeFronts(p){
 if(!p||!Array.isArray(p.fronts)||!Array.isArray(p.missing))throw Error('Invalid front elevation result');
 const fronts=[];
 for(const f of p.fronts.slice(0,8)){
  const room=clean(f?.room),label=clean(f?.label);if(!room||!label||!Array.isArray(f.elements))continue;
  const elements=f.elements.slice(0,45).filter(e=>e&&['panel','clad'].includes(e.type)&&[e.x,e.y,e.w,e.h].every(frac)&&e.w>.005&&e.h>.005&&e.x+e.w<=1.000001&&e.y+e.h<=1.000001&&clean(e.description))
   .map(e=>({type:e.type,x:e.x,y:e.y,w:e.w,h:e.h,description:clean(e.description),evidence:clean(e.evidence)}));
  if(elements.length)fronts.push({room,label,axis:['length','width'].includes(f.axis)?f.axis:'unknown',elements,note:clean(f.note,180)});
 }
 const missing=p.missing.map(x=>clean(x,180)).filter(Boolean).slice(0,20);
 if(!fronts.length&&!missing.length)throw Error('Empty elevation result');
 return {rooms:[],observations:[],fronts,missing};
}
export function frontCandidates(sources,results,draft){
 return sources.filter(s=>s.kind==='render'&&results[s.id]&&!draft.shopFronts?.[s.id]&&((results[s.id].observations||[]).length===0||(results[s.id].observations||[]).some(o=>/بانوه|بانل|تجاليد|تجليد|حوائط|حائط|خشب|mould|panel|clad|wall|slat|wainscot|نجارة|ديكور/i.test((o.trade||'')+' '+(o.description||'')))));
}
export function frontRecords(draft,sources){
 // Retain all render views; only explicitly confirmed, distinct wall references enter measurement.
 return sources.filter(s=>s.kind==='render').flatMap(s=>(draft.shopFronts?.[s.id]?.fronts||[]).map((f,i)=>{
  const id=s.id+'-'+i,edit=draft.frontEdits?.[id]||{},match=draft.rooms.filter(r=>normRoom(r.name)===normRoom(edit.room||f.room)),r=match.length===1?match[0]:null,g=r?geometry(r,draft.height):null;
  const axis=edit.axis||f.axis,width=num(edit.width)??(axis==='length'?g?.L:axis==='width'?g?.W:g?.rectangle&&g.L===g.W?g.L:null)??null;
  const height=num(edit.height)??g?.clear??g?.H??null,heightEstimated=num(edit.height)===null&&g?.clear==null&&g?.H!=null;
  return {...f,id,source:s.name,sourceId:s.id,room:edit.room||f.room,roomId:r?.id||null,axis,width:width>0?width:null,height:height>0?height:null,wallRef:clean(edit.wallRef)||f.label,heightEstimated,confirmed:edit.confirmed===true,excluded:edit.excluded===true};
 }));
}
export function frontQuantities(records,roomId){
 const fs=records.filter(f=>f.roomId===roomId&&!f.excluded),groups=new Map();
 const sum={clad:0,panel:0},has={clad:false,panel:false},missing={clad:false,panel:false};
 // Multiple camera views of one named wall are alternatives, not additive quantities.
 for(const f of fs){const key=normRoom(f.wallRef||f.label);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f);for(const e of f.elements)has[e.type]=true;}
 for(const views of groups.values()){
  const usable=views.filter(f=>f.width>0&&f.height>0);
  const chosen=usable.find(f=>f.confirmed)||usable.sort((a,b)=>b.elements.length-a.elements.length)[0];
  const types=[...new Set(views.flatMap(f=>f.elements.map(e=>e.type)))];
  if(!chosen){for(const t of types)missing[t]=true;continue;}
  for(const t of types)if(!chosen.elements.some(e=>e.type===t))missing[t]=true;
  for(const e of chosen.elements){const w=e.w*chosen.width,h=e.h*chosen.height;sum[e.type]+=e.type==='clad'?w*h:2*(w+h);}
 }
 return {clad:has.clad?(missing.clad?null:sum.clad):undefined,panel:has.panel?(missing.panel?null:sum.panel):undefined};
}
export function zoneFrame(zone){
 const o=zone.outline;if(!o||o.length<3)return zone.bounds;
 const x=Math.min(...o.map(p=>p.x)),y=Math.min(...o.map(p=>p.y)),w=Math.max(...o.map(p=>p.x))-x,h=Math.max(...o.map(p=>p.y))-y;
 return w>.005&&h>.005?{x,y,w,h}:zone.bounds;
}
export function roomByZone(draft,z){const matches=draft.rooms.filter(r=>normRoom(r.name)===normRoom(z.name));return matches.length===1?matches[0]:null;}
export function zoneDimensions(draft,z){
 const r=roomByZone(draft,z),g=r?geometry(r,draft.height):null;
 const horizontal=num(z.horizontalM),vertical=num(z.verticalM);
 return {horizontal:horizontal>0?horizontal:null,vertical:vertical>0?vertical:null,length:g?.L??null,width:g?.W??null,height:g?.H??num(draft.height),clear:g?.clear??null,room:r};
}
export function plumbingElevations(draft,sources){return serviceElevations(draft,sources,'PL');}
export function electricalElevations(draft,sources){return serviceElevations(draft,sources,'EL');}
function serviceElevations(draft,sources,group){
 const electrical=group==='EL',prefix=electrical?'electrical':'plumbing';
 return sources.filter(s=>s.kind==='plan').flatMap(source=>(draft.mepPlans?.[source.id]?.[group]?.zones||[]).flatMap(zone=>{
  const points=roomMEP(draft,source.id,group,zone).filter(p=>!electrical||p.discipline==='EL'),d=zoneDimensions(draft,zone);
  return [...sides,'unknown'].map(side=>{
   const id=source.id+'-'+zone.id+'-'+side,edit=draft[prefix+'WallEdits']?.[id]||{};
   const defaultWidth=side==='top'||side==='bottom'?d.horizontal:side==='left'||side==='right'?d.vertical:null;
   const width=num(edit.width)??defaultWidth,height=num(edit.height)??d.clear??null;
   const pts=points.map(m=>{
    const e=draft[prefix+'PointEdits']?.[m.id]||{},q=cropPosition(m,zoneFrame(zone)),dist=[q.y,1-q.x,1-q.y,q.x],nearest=dist.indexOf(Math.min(...dist)),inferred=zone.outline?.length===4&&dist[nearest]>=0&&dist[nearest]<=.12?sides[nearest]:'unknown',wall=[...sides,'unknown'].includes(e.wall)?e.wall:sides.includes(m.wall)?m.wall:inferred;
    if(wall!==side)return null;
    const p=cropPosition(m,zoneFrame(zone)),relative=side==='top'?p.x:side==='bottom'?1-p.x:side==='right'?p.y:side==='left'?1-p.y:null;
    const exactOffset=num(e.offset),explicit=e.wall&&e.wall!==m.wall?null:num(m.offsetM),actual=num(e.height)??num(m.heightM),proposed=electrical&&!/حمام|مطبخ|bath|kitchen|toilet|wc/i.test(zone.name)?({0:1.1,1:.3,2:.3,3:.3}[m.symbol]??null):null,h=actual??proposed;
    const offset=exactOffset??explicit??(width>0&&relative!==null?relative*width:null);
    return {...m,wall,offset,height:h,heightEstimated:actual===null&&h!==null,relative,offsetEstimated:exactOffset===null&&explicit===null};
   }).filter(Boolean);
   return {id,source,zone,room:zone.name,side,label:sideLabels[side],width:width>0?width:null,height:height>0?height:null,rawHeight:d.height,points:pts};
  }).filter(e=>e.points.length);
 }));
}
export function shouldGenerateMEP(draft,sourceId,group){return draft.mepPlans?.[sourceId]?.[group]?.version!==2;}

// CAD export uses only explicitly dimensioned clean geometry or reviewed elevations.
// Positions inferred from a plan are kept on proposal layers, never approved installation layers.
export function makeShopDXF(draft,sources){
 const pairs=[],p=(a,b)=>pairs.push(String(a),String(b));
 p(0,'SECTION');p(2,'HEADER');p(9,'$ACADVER');p(1,'AC1015');p(9,'$INSUNITS');p(70,4);p(0,'ENDSEC');p(0,'SECTION');p(2,'ENTITIES');
 const line=(layer,a,b)=>{p(0,'LINE');p(8,layer);p(10,a.x);p(20,a.y);p(30,0);p(11,b.x);p(21,b.y);p(31,0);};
 const box=(layer,x,y,w,h)=>{const a={x,y},b={x:x+w,y},c={x:x+w,y:y+h},d={x,y:y+h};line(layer,a,b);line(layer,b,c);line(layer,c,d);line(layer,d,a);};
 const mark=(layer,x,y)=>{p(0,'CIRCLE');p(8,layer);p(10,x);p(20,y);p(30,0);p(40,45);};
 const text=(layer,x,y,value)=>{p(0,'TEXT');p(8,layer);p(10,x);p(20,y);p(30,0);p(40,110);p(1,value);};
 let x0=0,count=0;
 for(const s of sources.filter(s=>s.kind==='plan'))for(const z of draft.mepPlans?.[s.id]?.EL?.zones||[]){
  const d=zoneDimensions(draft,z),frame=zoneFrame(z);
  if(!d.horizontal||!d.vertical||!(z.outline?.length>=3))continue;
  const w=d.horizontal*1000,h=d.vertical*1000,loc=pt=>({x:x0+(pt.x-frame.x)/frame.w*w,y:h-(pt.y-frame.y)/frame.h*h});
  const ps=z.outline.map(loc);ps.forEach((a,i)=>line('EL_WALL_TRACE',a,ps[(i+1)%ps.length]));
  for(const o of z.openings||[])line(o.type==='door'?'EL_DOOR':'EL_WINDOW',loc(o.a),loc(o.b));
  for(const [j,m] of roomMEP(draft,s.id,'EL',z).entries()){const t=loc(m);mark('EL_POINT_PROPOSED',t.x,t.y);text('EL_POINT_PROPOSED',t.x+70,t.y+65,m.discipline+'-'+(m.symbol+1)+'-'+(j+1));}
  text('TITLE',x0,h+220,'EL ROOM '+(++count)+' | '+Math.round(w)+' x '+Math.round(h)+' mm | REVIEW');x0+=w+2000;
 }
 for(const e of [...plumbingElevations(draft,sources),...electricalElevations(draft,sources)]){
  const group=e.points[0]?.discipline==='EL'?'EL':'PL';
  if(!e.width||!e.height||e.side==='unknown')continue;
  const w=e.width*1000,h=e.height*1000;box(group+'_WALL',x0,0,w,h);
  text('TITLE',x0,h+220,group+' ELEVATION '+(++count)+' | REVIEW');
  for(const [j,m] of e.points.entries()){
   if(m.offset===null||m.height===null||m.offset<0||m.offset>e.width||m.height<0||m.height>e.height)continue;
   const x=x0+m.offset*1000,y=m.height*1000;mark(group+'_POINT_PROPOSED',x,y);text(group+'_POINT_PROPOSED',x+70,y+60,group+'-'+(m.symbol+1)+'-'+(j+1));
  }
  for(const [i,g] of serviceGroups(e.points,group).entries()){
   const level=group==='EL'?h*(.90-i*.08):h*(.10+i*.08);
   for(const m of g.points.filter(m=>m.offset!==null&&m.height!==null&&m.offset>=0&&m.offset<=e.width&&m.height>=0&&m.height<=e.height)){
    const x=x0+m.offset*1000,layer=group+'_SCHEMATIC_'+g.key.toUpperCase();line(layer,{x,y:m.height*1000},{x,y:level});line(layer,{x,y:level},{x:x0+w,y:level});
   }
  }
  x0+=w+2000;
 }
 for(const f of frontRecords(draft,sources)){
  if(f.excluded||!f.confirmed||!f.width||!f.height)continue;
  const w=f.width*1000,h=f.height*1000;box('JN_WALL',x0,0,w,h);
  for(const e of f.elements)box(e.type==='clad'?'JN_CLADDING':'JN_PANEL',x0+e.x*w,h-(e.y+e.h)*h,e.w*w,e.h*h);
  text('TITLE',x0,h+220,'JN ELEVATION '+(++count)+' | REVIEW');x0+=w+2000;
 }
 if(!count)throw Error('لا توجد لوحة بأبعاد صالحة للـ DXF بعد؛ راجع أبعاد البلان والواجهات.');
 p(0,'ENDSEC');p(0,'EOF');return pairs.join('\r\n')+'\r\n';
}
