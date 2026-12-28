import React,{useState} from 'react';
import {geometry,num} from './takeoff-model';
const val=x=>{const n=num(x);return n>0?n:null;};
function GridDetail({width,height,moduleW,moduleH,title}){
 const valid=[width,height,moduleW,moduleH].every(x=>Number.isFinite(x)&&x>0);
 if(!valid)return <p>تحتاج أبعاداً صحيحة ورقم مقاس وحدة.</p>;
 const k=Math.min(720/width,445/height),w=width*k,h=height*k,x=100+(720-w)/2,y=65+(445-h)/2,columns=Math.ceil(width/moduleW),rows=Math.ceil(height/moduleH);
 if(columns>160||rows>160)return <p>الموديول صغير جداً بالنسبة للفراغ؛ راجع البيانات.</p>;
 return <svg className="takeoff-drawing" viewBox="0 0 920 620" role="img" aria-label={title}>
  <rect x={x} y={y} width={w} height={h} fill="#f5f2eb" stroke="#203b48" strokeWidth="3"/>
  {Array.from({length:Math.max(0,columns-1)},(_,i)=><line key={'x'+i} x1={x+(i+1)*moduleW*k} x2={x+(i+1)*moduleW*k} y1={y} y2={y+h} stroke="#9a8c75" strokeWidth="1.3"/>)}
  {Array.from({length:Math.max(0,rows-1)},(_,i)=><line key={'y'+i} x1={x} x2={x+w} y1={y+(i+1)*moduleH*k} y2={y+(i+1)*moduleH*k} stroke="#9a8c75" strokeWidth="1.3"/>)}
  <g stroke="#203b48" strokeWidth="1.5" fill="none"><path d={'M'+x+' '+(y+h+18)+'V'+(y+h+42)+' M'+(x+w)+' '+(y+h+18)+'V'+(y+h+42)+' M'+x+' '+(y+h+30)+'H'+(x+w)}/><path d={'M'+(x-18)+' '+y+'H'+(x-42)+' M'+(x-18)+' '+(y+h)+'H'+(x-42)+' M'+(x-30)+' '+y+'V'+(y+h)}/></g>
  <g fill="#203b48" fontFamily="Arial" fontSize="16" textAnchor="middle"><text x={x+w/2} y={y+h+51}>{Math.round(width*1000)} mm</text><text x={x-46} y={y+h/2} transform={'rotate(-90 '+(x-46)+' '+(y+h/2)+')'}>{Math.round(height*1000)} mm</text><text x="460" y="26" fontSize="20" fontWeight="bold">{title}</text><text x="460" y="603">MODULE {Math.round(moduleW*1000)} × {Math.round(moduleH*1000)} mm · {columns} × {rows} GRID</text></g>
  <circle cx={x} cy={y+h} r="5" fill="#b3915c"/><text x={x+9} y={y+h-8} fontSize="12" fill="#6e5838">START (PROPOSED)</text>
 </svg>;
}
export function DetailEditor({draft,setDraft}){
 const [id,setId]=useState('');const room=draft.rooms.find(r=>r.id===id),v=draft.detailConfigs?.[id]||{};
 const edit=(k,value)=>setDraft(d=>({...d,detailConfigs:{...d.detailConfigs,[id]:{...d.detailConfigs?.[id],[k]:value}}}));
 return <details><summary>تفاصيل التبليط والتجاليد والبانوهات والأسقف</summary><div className="package-filters"><label>الفراغ <select value={id} onChange={e=>setId(e.target.value)}><option value="">اختر فراغ</option>{draft.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label></div>{room&&<>
 <p className="takeoff-note">حدّد الموديول الحقيقي والعرض والارتفاع من التصميم. اللوحة تُخرج توزيعاً هندسياً مقترحاً وفق المقاسات المدخلة؛ أما الفتحات ومواضع البداية الفعلية فتحتاج مراجعة.</p>
 <div className="takeoff-fields">{[['tileW','عرض البلاطة (م)'],['tileH','طول البلاطة (م)'],['wallW','عرض منطقة التجليد أو البانوه (م)'],['wallH','ارتفاع المنطقة (م)'],['panelW','عرض الموديول (م)'],['panelH','ارتفاع الموديول (م)'],['ceilW','عرض موديول السقف (م)'],['ceilH','طول موديول السقف (م)']].map(([k,label])=><label className="takeoff-field" key={k}><span>{label}</span><input value={v[k]??''} type="number" step="any" min="0" onChange={e=>edit(k,e.target.value)}/></label>)}</div><label className="takeoff-field"><span>تفاصيل الخامة / نظام التركيب / المرجع</span><input value={v.source||''} onChange={e=>edit('source',e.target.value)}/></label>
 {val(v.wallW)&&val(v.wallH)&&val(v.panelW)&&val(v.panelH)&&<GridDetail width={val(v.wallW)} height={val(v.wallH)} moduleW={val(v.panelW)} moduleH={val(v.panelH)} title="WALL MODULE / ELEVATION"/>}
 </>}</details>;
}
export function detailSchedules(draft){
 const out=[];
 for(const r of draft.rooms){const c=draft.detailConfigs?.[r.id]||{},g=geometry(r,draft.height);
  if(g.rectangle&&val(c.tileW)&&val(c.tileH))out.push({id:r.id+'-FL',name:r.name,title:'تفصيل توزيع بلاط الأرضية',en:'FLOOR TILE SETTING OUT',w:g.L,h:g.W,mw:val(c.tileW),mh:val(c.tileH),source:c.source||r.source});
  if(val(c.wallW)&&val(c.wallH)&&val(c.panelW)&&val(c.panelH))out.push({id:r.id+'-JN',name:r.name,title:'واجهة التجاليد والبانوهات / توزيع الموديول',en:'WALL CLADDING / PANEL ELEVATION',w:val(c.wallW),h:val(c.wallH),mw:val(c.panelW),mh:val(c.panelH),source:c.source||r.source});
  if(g.rectangle&&val(c.ceilW)&&val(c.ceilH))out.push({id:r.id+'-RCP',name:r.name,title:'تفصيل توزيع موديولات السقف',en:'CEILING MODULE SETTING OUT',w:g.L,h:g.W,mw:val(c.ceilW),mh:val(c.ceilH),source:c.source||r.source});
 }return out;
}
export function DetailDrawing({item}){return <GridDetail width={item.w} height={item.h} moduleW={item.mw} moduleH={item.mh} title={item.en}/>;}
