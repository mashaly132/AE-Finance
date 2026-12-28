import React,{useState} from 'react';
import {Button} from './components';
import {disciplines,annotationCode} from './takeoff-package.js';
import {roomMEP,cropPosition,mepGroups} from './takeoff-mep.js';
import {uid} from './takeoff-model.js';
const titles={EL:'توزيع الكهرباء والإضاءة',PL:'توزيع السباكة والتأسيس'};
const english={EL:'ELECTRICAL & LIGHTING POINTS',PL:'PLUMBING FIXTURE CONNECTIONS'};
const color=m=>m.discipline==='PL'?(m.symbol===0?'#1769ac':m.symbol===1?'#bf4538':[2,7].includes(m.symbol)?'#805731':'#267d79'):m.discipline==='RCP'?'#76538f':'#ad541e';
const symbolName=m=>disciplines.find(d=>d.id===m.discipline)?.symbols[m.symbol]||'رمز';
const pointCode=(m,i)=>annotationCode(m.discipline,m.symbol)+'-'+String(i+1).padStart(2,'0');
const chunks=(a,n)=>a.length?Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,(i+1)*n)):[[]];
const pad=n=>String(n).padStart(2,'0');
const fullBounds={x:0,y:0,w:1,h:1};
function CropPlan({source,bounds,points,routes=[],maxHeight=600,selected,onMove}){
 const [aspect,setAspect]=useState(1.414);
 const ratio=aspect*bounds.w/bounds.h;
 // Reposition overlapping point labels without changing the original anchor.
 const used=[];
 const annotated=points.map(p=>{
  const pos=cropPosition(p,bounds);const x=pos.x*100,y=pos.y*100;
  const candidates=[[3,-3],[3,3],[-3,-3],[-3,3],[7,-6],[-7,6],[0,-9],[0,9],[10,4],[-10,-4]];
  const choices=candidates.map(([dx,dy])=>({x:Math.max(5,Math.min(95,x+dx)),y:Math.max(4,Math.min(96,y+dy))}));
  const dest=choices.find(q=>used.every(u=>Math.abs(u.x-q.x)>8||Math.abs(u.y-q.y)>5))||choices[0];used.push(dest);
  return {...p,x,y,lx:dest.x,ly:dest.y};
 });
 return <div className="mep-plan-wrap"><div className="mep-plan" style={{width:'min(100%, '+Math.round(ratio*maxHeight)+'px)',aspectRatio:ratio}} onClick={onMove?e=>{const rect=e.currentTarget.getBoundingClientRect();onMove(bounds.x+(e.clientX-rect.left)/rect.width*bounds.w,bounds.y+(e.clientY-rect.top)/rect.height*bounds.h);}:undefined}>
  <img src={source.image} alt={source.name} style={{width:100/bounds.w+'%',height:100/bounds.h+'%',left:-100*bounds.x/bounds.w+'%',top:-100*bounds.y/bounds.h+'%'}} onLoad={e=>{const {naturalWidth:w,naturalHeight:h}=e.currentTarget;if(w&&h)setAspect(w/h);}}/>
  <svg className="mep-leaders" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{routes.map(r=><polyline key={r.id} points={(r.points||[]).map(p=>{const q=cropPosition(p,bounds);return q.x*100+','+q.y*100;}).join(' ')} stroke={r.type==='water'?'#1769ac':r.type==='drain'?'#805731':'#ad541e'} fill="none" strokeWidth="2.5" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>)}{annotated.map(p=><line key={p.id} x1={p.x} y1={p.y} x2={p.lx} y2={p.ly} stroke={color(p)} strokeWidth="1.4" vectorEffect="non-scaling-stroke"/>)}</svg>
  {annotated.map(p=><React.Fragment key={p.id}><span className="mep-anchor" style={{left:p.x+'%',top:p.y+'%',background:color(p)}}/><span className={'mep-tag '+(selected===p.id?'mep-tag-selected':'')} style={{left:p.lx+'%',top:p.ly+'%',background:color(p)}}>{p.code}</span></React.Fragment>)}
 </div></div>;
}
function numbered(points){return points.map((m,i)=>({...m,code:pointCode(m,i)}));}
function PointTable({points,onMove,onDelete,selected}){
 return <table className="mep-point-table"><thead><tr><th>الرمز</th><th>النقطة / الاستخدام</th><th>مرجع الموضع</th>{onMove&&<th>تعديل</th>}</tr></thead><tbody>{points.map(p=><tr key={p.id}><td><b className="mep-table-code" style={{color:color(p)}}>{p.code}</b></td><td><b>{symbolName(p)}</b><small>{p.note||'—'}</small></td><td>{p.evidence||'موضع مدخل يدوياً'}</td>{onMove&&<td><button className="package-link" onClick={()=>onMove(selected===p.id?'':p.id)}>{selected===p.id?'إلغاء':'نقل'}</button> · <button className="package-link" onClick={()=>onDelete(p.id)}>حذف</button></td>}</tr>)}</tbody></table>;
}
const roomRoutes=(draft,sourceId,group,zone)=> (draft.routes||[]).filter(r=>r.sourceId===sourceId&&mepGroups[group].includes(r.discipline)&&r.room===zone.name);
export function MEPEditor({draft,setDraft,sources,busy,aiReady,onGenerate,onPDF}){
 const plans=sources.filter(s=>s.kind==='plan'),[sid,setSid]=useState(''),[group,setGroup]=useState('EL'),[zoneId,setZoneId]=useState(''),[moving,setMoving]=useState(''),[adding,setAdding]=useState(false),[symbol,setSymbol]=useState(''),[note,setNote]=useState('');
 const source=plans.find(p=>p.id===sid)||plans[0],data=source&&draft.mepPlans?.[source.id]?.[group],zone=data?.zones.find(z=>z.id===zoneId)||data?.zones[0];
 const points=zone?numbered(roomMEP(draft,source.id,group,zone)):[];
 const choices=mepGroups[group].flatMap(d=>disciplines.find(item=>item.id===d).symbols.map((label,i)=>({value:d+':'+i,label}))).filter(x=>!['RCP:0','PL:6'].includes(x.value));
 const selectedSymbol=choices.some(x=>x.value===symbol)?symbol:choices[0].value;
 const canExport=g=>plans.some(p=>draft.mepPlans?.[p.id]?.[g]?.zones?.length);
 if(!source)return null;
 const generate=g=>{setGroup(g);setZoneId('');setMoving('');setAdding(false);setSymbol('');onGenerate(source,g);};
 return <div className="package-drawing-editor mep-editor"><div className="takeoff-section-head"><h3>شوب دروينج الكهرباء والسباكة لكل فراغ</h3></div>
 <div className="package-filters"><label>البلان <select value={source.id} onChange={e=>{setSid(e.target.value);setZoneId('');setMoving('');setAdding(false);setSymbol('');}}>{plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
 <div className="takeoff-actions"><Button disabled={busy||!aiReady} onClick={()=>generate('EL')}>{draft.mepPlans?.[source.id]?.EL?'إعادة اقتراح الكهرباء':'توليد توزيع الكهرباء'}</Button><Button disabled={busy||!aiReady} onClick={()=>generate('PL')}>{draft.mepPlans?.[source.id]?.PL?'إعادة اقتراح السباكة':'توليد توزيع السباكة'}</Button><Button variant="outline" disabled={busy||!canExport('EL')} onClick={()=>onPDF('mep-el')}>PDF A3 كهرباء</Button><Button variant="outline" disabled={busy||!canExport('PL')} onClick={()=>onPDF('mep-pl')}>PDF A3 سباكة</Button></div>
 <p className="takeoff-note">يستخدم البلان المحدد ونتائج التحليل المحفوظة فقط. النقاط اقتراحات تنسيق قابلة للمراجعة، ولا تحدد الدوائر أو المسارات المخفية. ملفات PDF تشمل كل البلانات التي تم توليد التخصص لها.</p>
 <div className="package-filters"><label>التخصص <select value={group} onChange={e=>{setGroup(e.target.value);setZoneId('');setMoving('');setAdding(false);setSymbol('');}}>{Object.keys(titles).map(g=><option key={g} value={g}>{titles[g]}</option>)}</select></label>{zone&&<label>الفراغ <select value={zone.id} onChange={e=>{setZoneId(e.target.value);setMoving('');setAdding(false);}}>{data.zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}</div>
 {zone?<><div className="mep-preview-title"><b>{zone.name}</b><span>{points.length} نقطة · {data.zones.length} فراغ</span></div><div className="package-filters"><label>رمز جديد <select value={selectedSymbol} onChange={e=>setSymbol(e.target.value)}>{choices.map(c=><option value={c.value} key={c.value}>{c.label}</option>)}</select></label><label>الاستخدام <input value={note} onChange={e=>setNote(e.target.value)} placeholder="مثلاً مفتاح أباجورة"/></label><Button variant="outline" disabled={busy} onClick={()=>{setAdding(!adding);setMoving('');}}>{adding?'إلغاء الإضافة':'إضافة نقطة يدوياً'}</Button></div>{(moving||adding)&&<p className="package-help">اضغط داخل معاينة الفراغ لتحديد الموضع {adding?'الجديد':'البديل'}.</p>}<CropPlan key={source.id+group+zone.id} source={source} bounds={zone.bounds} points={points} selected={moving} routes={roomRoutes(draft,source.id,group,zone)} maxHeight={520} onMove={(moving||adding)&&!busy?(x,y)=>{if(adding){const [discipline,index]=selectedSymbol.split(':');setDraft(d=>({...d,markers:[...(d.markers||[]),{id:uid(),sourceId:source.id,discipline,symbol:Number(index),room:zone.name,x,y,note:note.trim().slice(0,100),evidence:'موضع مدخل يدوياً',ai:false}]}));setAdding(false);setNote('');}else{setDraft(d=>({...d,markers:d.markers.map(m=>m.id===moving?{...m,x,y,evidence:'موضع معدّل يدوياً'}:m)}));setMoving('');}}:undefined}/><div className="takeoff-scroll"><PointTable points={points} selected={moving} onMove={busy?undefined:id=>{setAdding(false);setMoving(id);}} onDelete={id=>{setDraft(d=>({...d,markers:d.markers.filter(m=>m.id!==id)}));setMoving('');}}/></div>{!points.length&&<p>لا توجد نقاط قابلة للتحديد في هذا الفراغ؛ راجع البلان أو أضفها يدوياً من محرر اللوحات.</p>}{zone.note&&<p className="takeoff-note">{zone.note}</p>}{!!data.missing?.length&&<details><summary>بيانات ومواقع تحتاج استكمال ({data.missing.length})</summary>{data.missing.map((x,i)=><p key={i}>{x}</p>)}</details>}</>:<p className="takeoff-note">ولّد توزيع التخصص لعرض لوحات الفراغات.</p>}
 </div>;
}
const Header=({logo,draft,title,code,subtitle})=><header className="pkg-doc-header"><div className="pkg-brand">{logo?<img src={logo} alt="AE Designs"/>:<b>AE DESIGNS</b>}</div><div><small>{subtitle}</small><h2>{title}</h2><span>{draft.project||'مشروع بدون اسم'}</span></div><div className="pkg-code"><b>{code}</b><small>REV 00 / DRAFT</small></div></header>;
const Footer=({code})=><footer className="pkg-doc-footer"><span>AE DESIGNS · {code} · A3</span><span>مقترح تنسيق هندسي · غير معتمد للتنفيذ</span></footer>;
export function MEPSheets({draft,sources,logo,group:only}){
 const plans=sources.filter(s=>s.kind==='plan');
 return <>{plans.flatMap((source,i)=>Object.keys(titles).filter(group=>(!only||only===group)&&draft.mepPlans?.[source.id]?.[group]?.zones?.length).flatMap(group=>{
  const data=draft.mepPlans[source.id][group],root=group+'-R'+pad(i+1),all=data.zones.flatMap(z=>roomMEP(draft,source.id,group,z));
  const missing=data.missing||[],indexPages=chunks(data.zones,16),notePages=missing.length?chunks(missing,12):[];
  return [
  ...indexPages.map((zones,j)=><div className="takeoff-sheet pkg-sheet mep-sheet" key={root+'index'+j}><Header logo={logo} draft={draft} title={titles[group]+' — فهرس الفراغات'} code={root+'-I'+pad(j+1)} subtitle={english[group]}/><div className="mep-sheet-grid"><main><CropPlan source={source} bounds={fullBounds} points={data.zones.map((z,j)=>({id:z.id,discipline:group,symbol:group==='PL'?4:0,x:z.bounds.x+z.bounds.w/2,y:z.bounds.y+z.bounds.h/2,code:'R'+pad(j+1)}))} maxHeight={680}/><p className="pkg-plan-caption">{source.name} · مواقع الفراغات على البلان</p></main><aside><h3>لوحات الفراغات</h3>{zones.map(z=><div className="mep-index-row" key={z.id}><span>{root+'-'+pad(data.zones.indexOf(z)+1)} · {z.name}</span><b>{roomMEP(draft,source.id,group,z).length}</b></div>)}<p>{data.zones.length} فراغ · {all.length} نقطة مقترحة</p><p>الرموز R تحدد الفراغات؛ النقاط مرقمة داخل كل لوحة تفصيلية.</p>{missing.length>0&&<p>راجع صفحات البيانات الناقصة في نهاية التخصص.</p>}</aside></div><Footer code={root+'-I'+pad(j+1)}/></div>),
  ...data.zones.flatMap((zone,j)=>{
   const pts=numbered(roomMEP(draft,source.id,group,zone)),code=root+'-'+pad(j+1);
   return chunks(pts,8).map((part,k)=><div className="takeoff-sheet pkg-sheet mep-sheet" key={code+'-'+k}><Header logo={logo} draft={draft} title={zone.name+' — '+titles[group]} code={code+(k?'-'+pad(k+1):'')} subtitle={english[group]}/><div className="mep-sheet-grid"><main><CropPlan source={source} bounds={zone.bounds} points={part} routes={roomRoutes(draft,source.id,group,zone)} maxHeight={675}/><p className="pkg-plan-caption">{source.name} · تكبير الفراغ من البلان المرفوع · {pts.length} نقطة إجمالية</p></main><aside><h3>جدول النقاط · {k+1}/{Math.max(1,Math.ceil(pts.length/8))}</h3><PointTable points={part}/>{!pts.length&&<p>لا توجد نقاط موثوقة للتوزيع؛ يلزم مراجعة البلان.</p>}{zone.note&&<p>{zone.note}</p>}<p>الرموز مواقع مقترحة. خطوط المسارات، إن ظهرت، مدخلة يدوياً. لا تقاس أبعاد من الورقة.</p></aside></div><Footer code={code}/></div>);
  }),
  ...notePages.map((notes,j)=><div className="takeoff-sheet pkg-sheet mep-sheet" key={root+'notes'+j}><Header logo={logo} draft={draft} title={titles[group]+' — بيانات تحتاج استكمال'} code={root+'-N'+pad(j+1)} subtitle="COORDINATION / REVIEW NOTES"/><div className="mep-notes">{notes.map((n,k)=><p key={k}>{j*12+k+1}. {n}</p>)}</div><Footer code={root+'-N'+pad(j+1)}/></div>)
  ];
 }))}</>;
}
