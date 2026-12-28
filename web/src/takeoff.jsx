import React,{useState,useEffect,useRef} from 'react';
import {flushSync} from 'react-dom';
import {Ruler,FileText,Download,Plus,Trash2,ScanLine,LoaderCircle} from 'lucide-react';
import {supabase} from './data';
import {loadOfficeLogo} from './brand';
import {Button} from './components';
import {geometry,buildBOQ,makeDxf,newRoom,newItem,num,trades,round,uid} from './takeoff-model';
import {importSources,toDataURL,analyzeQueue,retryTransientAnalysis,restoreSources,saveSource,deleteSource} from './takeoff-sources';
import {assembleDraft,packageRows} from './takeoff-package';
import {PackageEditor,DrawingEditor,PackageBOQPages,PackageDrawingPages} from './takeoff-package.jsx';
import {deriveEstimate} from './takeoff-estimate';
import {EstimateEditor,EstimatePages} from './takeoff-estimate.jsx';
import {estimateWorkbook} from './takeoff-estimate-export';
import {DetailEditor} from './takeoff-details';
import {MEPEditor,MEPSheets} from './takeoff-mep.jsx';
import {mergeMEP,mergeGeneralMarkers,mepContext} from './takeoff-mep.js';
import './takeoff.css';
const providerNames={gemini:'Gemini',cloudflare:'Cloudflare'};
const electricDefault={brand:'',series:'',color:'',discount:'0'};
const electricSeries={'كيون':['Piano','Curve','Curve Pro'],'ساس':['NUOVO','NEXT'],'فينوس':[],'بيانوفا':[],'أخرى':[]};
const empty=()=>({project:'',height:'',construction:'',electrical:{...electricDefault},rooms:[],extras:[],prices:{},observations:[],missing:[]});
const money=v=>v===null?'—':Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const value=v=>v===null?'—':round(v).toLocaleString('en-US',{maximumFractionDigits:3});
function loadDraft(key){try{return {...empty(),...JSON.parse(localStorage.getItem(key)||'{}')};}catch{return empty();}}
function saveFile(name,content,type){const a=document.createElement('a');const u=URL.createObjectURL(new Blob([content],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
async function api(body){
 const {data}=await supabase.auth.getSession();const token=data.session?.access_token;
 const r=await fetch('/api/takeoff-ai',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
 const j=await r.json().catch(()=>({error:'خدمة التحليل غير متاحة'}));if(!r.ok){const error=Error(j.error||'فشل الاتصال');error.status=r.status;error.code=j.code;error.retryAfter=j.retryAfter;throw error;}return j;
}
const Field=({label,value,onChange,type='text'})=><label className="takeoff-field"><span>{label}</span><input type={type} step={type==='number'?'any':undefined} min={type==='number'?0:undefined} value={value??''} onChange={e=>onChange(e.target.value)}/></label>;
function RoomDrawing({room,height}){
 const g=geometry(room,height);if(!g.rectangle||!g.H)return <p>لا توجد هندسة مستطيلة مؤكدة للرسم.</p>;
 const sw=420,sh=220,k=Math.min(sw/g.L,sh/g.W),w=g.L*k,h=g.W*k,x=65,y=54;
 const elevK=Math.min(420/Math.max(g.L,g.W),178/g.H),eh=g.H*elevK;
 return <svg className="takeoff-drawing" viewBox="0 0 1000 660" xmlns="http://www.w3.org/2000/svg" dir="ltr" role="img" aria-label="مسقط فراغ وواجهتان بأبعاد الخرسانة">
  <defs><pattern id={'grid-'+room.id} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#e6edf0" strokeWidth=".5" fill="none"/></pattern></defs>
  <rect x="0" y="0" width="1000" height="660" fill="#fff"/><rect x="20" y="20" width="960" height="620" fill={'url(#grid-'+room.id+')'} stroke="#a5b5bf"/>
  <g stroke="#233e50" strokeWidth="2" fill="none"><rect x={x} y={y} width={w} height={h} strokeWidth="4"/><path d={`M ${x} ${y+h+25} H ${x+w} M ${x} ${y+h+17} V ${y+h+33} M ${x+w} ${y+h+17} V ${y+h+33} M ${x+w+25} ${y} V ${y+h} M ${x+w+17} ${y} H ${x+w+33} M ${x+w+17} ${y+h} H ${x+w+33}`}/><rect x="65" y="372" width={g.L*elevK} height={eh} strokeWidth="4"/><rect x="550" y="372" width={g.W*elevK} height={eh} strokeWidth="4"/>{g.clear!==null&&<path d={`M65 ${372+Number(room.ceilingDrop)*elevK}h${g.L*elevK} M65 ${372+eh-Number(room.floorBuild)*elevK}h${g.L*elevK} M550 ${372+Number(room.ceilingDrop)*elevK}h${g.W*elevK} M550 ${372+eh-Number(room.floorBuild)*elevK}h${g.W*elevK}`} stroke="#b89562" strokeDasharray="6 4"/>}</g>
  <g fontFamily="Arial, sans-serif" fontSize="17" fill="#233e50" textAnchor="middle"><text x={x+w/2} y={y+h+46}>{round(g.L*1000)} mm</text><text x={x+w+42} y={y+h/2} transform={`rotate(90 ${x+w+42} ${y+h/2})`}>{round(g.W*1000)} mm</text><text x="260" y="38" fontWeight="bold">ROOM PLAN</text><text x="260" y="350" fontWeight="bold">ELEVATION A</text><text x="745" y="350" fontWeight="bold">ELEVATION B</text><text x={65+g.L*elevK/2} y={372+eh+25}>{round(g.L*1000)} mm</text><text x={550+g.W*elevK/2} y={372+eh+25}>{round(g.W*1000)} mm</text><text x="260" y="615">RAW HEIGHT: {round(g.H*1000)} mm</text><text x="745" y="615">{g.clear!==null?'FINISHED HEIGHT: '+round(g.clear*1000)+' mm':'FINISHED HEIGHT: NOT SET'}</text></g>
 </svg>;
}
async function pdfFromPages(nodes,name,format,landscape){
 const [{jsPDF},{default:html2canvas}]=await Promise.all([import('jspdf'),import('html2canvas')]);
 const pdf=new jsPDF({orientation:landscape?'landscape':'portrait',format,unit:'mm',compress:true});
 const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight();
 for(let i=0;i<nodes.length;i++){const canvas=await html2canvas(nodes[i],{scale:2,backgroundColor:'#fff',useCORS:true,logging:false});const scale=Math.min((w-12)/canvas.width,(h-12)/canvas.height);if(i)pdf.addPage();pdf.addImage(canvas.toDataURL('image/jpeg',.96),'JPEG',6,6,canvas.width*scale,canvas.height*scale);}
 pdf.save(name);
}
function DocHeader({logo,title,project,index}){return <header className="takeoff-doc-head"><img src={logo} alt="شعار المكتب"/><div><b>{title}</b><small>{project||'مشروع بدون اسم'}</small></div><span>AE DESIGNS<br/>{index} · REV 00</span></header>;}
export default function Takeoff({userId,clients=[]}){
 const key='ae-takeoff-v1-'+userId;const [draft,setDraft]=useState(()=>loadDraft(key));const [sources,setSources]=useState([]),[status,setStatus]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[logo,setLogo]=useState(''),[selected,setSelected]=useState(''),[results,setResults]=useState({});const exportRef=useRef(null), objectUrls=useRef(new Set()), mounted=useRef(true), stopQueue=useRef(false), operation=useRef(false);const [exportKind,setExportKind]=useState(null);const [queue,setQueue]=useState(null),[notice,setNotice]=useState(''),[restoring,setRestoring]=useState(true),[storageWarning,setStorageWarning]=useState('');
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(draft));}catch{setError('تعذر حفظ المسودة على الجهاز؛ صدّر نسخة JSON.');}},[draft,key]);
 useEffect(()=>{mounted.current=true;api({action:'status'}).then(x=>setStatus(x)).catch(()=>setStatus({configured:false}));loadOfficeLogo().then(setLogo);return ()=>{mounted.current=false;stopQueue.current=true;objectUrls.current.forEach(URL.revokeObjectURL);objectUrls.current.clear();};},[]);
 useEffect(()=>{let cancelled=false;
  restoreSources(key).then(records=>{
   if(cancelled)return;
   const ordered=records.sort((a,b)=>(a.savedAt||0)-(b.savedAt||0));
   const restored=ordered.map(({result,draftKey,...source})=>{const image=URL.createObjectURL(source.blob);objectUrls.current.add(image);return {...source,image};});
   setSources(restored);setSelected(restored[0]?.id||'');setResults(Object.fromEntries(ordered.filter(r=>r.result).map(r=>[r.id,r.result])));
  }).catch(()=>{if(!cancelled)setStorageWarning('تعذر استرجاع الملفات المحفوظة على الجهاز.');}).finally(()=>{if(!cancelled)setRestoring(false);});
  return ()=>{cancelled=true;};
 },[key]);
 const cacheWarning=()=>{if(mounted.current)setStorageWarning('مساحة حفظ الملفات أو صلاحية التخزين غير متاحة؛ لا تغادر القسم قبل الانتهاء.');};
 const update=(k,v)=>setDraft(d=>({...d,[k]:v}));const patchRoom=(id,k,v)=>setDraft(d=>({...d,rooms:d.rooms.map(r=>r.id===id?{...r,[k]:v,verified:k==='verified'?v:false}:r)}));const patchItem=(id,k,v)=>setDraft(d=>({...d,extras:d.extras.map(r=>r.id===id?{...r,[k]:v,verified:k==='verified'?v:k==='price'?r.verified:false}:r)}));
 const electrical={...electricDefault,...draft.electrical};const patchElectrical=(k,v)=>setDraft(d=>({...d,electrical:{...electricDefault,...d.electrical,[k]:v,...(k==='brand'?{series:''}:{})}}));
 const rows=draft.packageGenerated?packageRows(draft):buildBOQ(draft.rooms,draft.height,draft.extras,draft.prices);
 const estimated=draft.estimateEnabled?deriveEstimate(draft):[];
 const verifiedTotal=rows.filter(r=>r.verified&&r.total!==null).reduce((s,r)=>s+r.total,0);const pending=rows.filter(r=>!r.verified||r.qty===null||r.price===null).length;
 const sheets=draft.rooms.filter(r=>r.verified&&geometry(r,draft.height).rectangle&&geometry(r,draft.height).H);
 async function upload(files,kind){
  if(restoring||operation.current)return;operation.current=true;stopQueue.current=false;setError('');setNotice('');setBusy('قراءة الملفات…');let first=true;
  try{
   const outcome=await importSources(files,kind,{shouldStop:()=>!mounted.current||stopQueue.current,onSource:async source=>{
    source={...source,savedAt:Date.now()};
    try{await saveSource(key,source);}catch{cacheWarning();}
    if(!mounted.current)return;
    const image=URL.createObjectURL(source.blob);objectUrls.current.add(image);setSources(s=>[...s,{...source,image}]);if(first){setSelected(source.id);first=false;}
   },onProgress:p=>{if(mounted.current)setBusy('قراءة '+p.current+' / '+p.total+' · '+p.file+(p.pages?' · صفحة '+p.page+' / '+p.pages:'')+' · تمت إضافة '+p.added);}});
   if(mounted.current){setNotice('تمت إضافة '+outcome.added+' صفحة وصورة');if(outcome.errors.length)setError(outcome.errors.map(x=>x.file+': '+x.error).join(' | '));}
  }catch(e){if(mounted.current)setError(e.message);}finally{operation.current=false;if(mounted.current)setBusy('');}
 }
 async function analyze(sourcesToAnalyze){
  if(restoring||operation.current||!sourcesToAnalyze.length)return;operation.current=true;stopQueue.current=false;setError('');setNotice('');setBusy('تحليل الملفات…');setQueue({done:0,failed:0,attempted:0,total:sourcesToAnalyze.length});const failures=[],cooldowns={plan:{},render:{}},providerCounts={};const preferGeminiAlternate={plan:false,render:false};
  try{
   const ordered=[...sourcesToAnalyze].sort((a,b)=>Number(b.kind==='plan')-Number(a.kind==='plan'));
   const outcome=await analyzeQueue(ordered,{shouldStop:()=>!mounted.current||stopQueue.current,
    analyze:async source=>{
     const blocked=cooldowns[source.kind],skipProviders=Object.keys(blocked).filter(p=>blocked[p]>Date.now());
     const image=await toDataURL(source.blob), request={kind:source.kind,image,height:draft.height,construction:draft.construction,skipProviders,preferGeminiAlternate:preferGeminiAlternate[source.kind]};
     const result=await retryTransientAnalysis(()=>api(request),{shouldStop:()=>!mounted.current||stopQueue.current,onWait:seconds=>{if(mounted.current)setBusy('ازدحام مؤقت · إعادة المحاولة بعد '+seconds+' ثانية · '+source.name);}});
     if(result.provider==='gemini')preferGeminiAlternate[source.kind]=Boolean(result.geminiAlternate);
     for(const p of ['gemini','cloudflare']){const seconds=Number(result.cooldowns?.[p]);if(seconds>0)blocked[p]=Date.now()+Math.min(seconds,86400)*1000;}
     if(providerNames[result.provider])providerCounts[result.provider]=(providerCounts[result.provider]||0)+1;
     return result;
    },
    onProgress:p=>{if(mounted.current){setQueue(p);if(p.source)setBusy('تحليل '+(p.attempted+1)+' / '+p.total+' · '+p.source.name);}},
    onSuccess:async(source,result)=>{try{await saveSource(key,source,result);}catch{cacheWarning();}if(!mounted.current)return;setResults(r=>({...r,[source.id]:result}));setDraft(d=>({...d,observations:[...d.observations.filter(o=>o.sourceId!==source.id),...result.observations.map(o=>({...o,file:source.name,sourceId:source.id}))],missing:[...new Set([...d.missing,...result.missing.map(m=>source.name+': '+m)])]}));},
    onError:(source,e)=>{failures.push(source.name+': '+e.message);if(mounted.current)setError(failures.join(' | '));}
   });
   if(mounted.current)setNotice('تم تحليل '+outcome.done+' من '+sourcesToAnalyze.length+' · تعذر '+outcome.failed+' · متبقٍ '+outcome.remaining+Object.entries(providerCounts).map(([p,n])=>' · '+providerNames[p]+': '+n).join('')+(outcome.halted?' — يمكنك استكمال الملفات غير المحللة لاحقاً':''));
  }catch(e){if(mounted.current)setError(e.message);}finally{operation.current=false;if(mounted.current){setBusy('');setQueue(null);}}
 }
 async function removeSource(source){try{await deleteSource(key,source.id);}catch{cacheWarning();return;}if(!mounted.current)return;URL.revokeObjectURL(source.image);objectUrls.current.delete(source.image);setSources(s=>s.filter(x=>x.id!==source.id));setDraft(d=>{const mepPlans={...d.mepPlans};delete mepPlans[source.id];return {...d,mepPlans,markers:(d.markers||[]).filter(m=>m.sourceId!==source.id),routes:(d.routes||[]).filter(r=>r.sourceId!==source.id)};});setSelected('');setResults(r=>{const next={...r};delete next[source.id];return next;});}
 function addSuggestion(r,source){setDraft(d=>({...d,rooms:[...d.rooms,{...newRoom(),...r,length:r.length??'',width:r.width??'',source:source.name+' | '+r.source,verified:false}]}));}
 async function proposeLayout(source){
  if(operation.current||!source)return;operation.current=true;setBusy('اقتراح توزيع الرموز على البلان…');setError('');setNotice('');
  try{
   const result=await api({kind:'plan',purpose:'layout',image:await toDataURL(source.blob),height:draft.height,construction:draft.construction});
   if(!result.annotations?.length){setNotice('لم يتم اقتراح مواضع واضحة. '+(result.missing||[]).join('؛ '));return;}
   setDraft(d=>({...d,markers:mergeGeneralMarkers(d,source.id,result.annotations,uid)}));
   setNotice('تم اقتراح '+result.annotations.length+' رمزاً على البلان؛ راجع مواضعها حسب التخصص قبل الاعتماد. '+(result.missing||[]).join('؛ '));
  }catch(e){setError(e.message);}finally{operation.current=false;setBusy('');}
 }
 async function proposeMEP(source,group){
  if(operation.current||!source||restoring)return;operation.current=true;setBusy(group==='EL'?'توزيع مفاتيح الكهرباء ونقاط الإضاءة…':'تحديد نقاط تغذية وصرف السباكة…');setError('');setNotice('');
  try{
   const result=await api({kind:'plan',purpose:'mep',mepGroup:group,image:await toDataURL(source.blob),context:mepContext(draft)});
   if(!result.zones?.length||(!result.annotations?.length&&draft.mepPlans?.[source.id]?.[group])){setNotice('تعذر تحديد فراغات واضحة؛ تم الاحتفاظ بالنتائج السابقة. '+(result.missing||[]).join('؛ '));return;}
   setDraft(d=>mergeMEP(d,source.id,group,result,uid));
   setNotice('تم اقتراح '+result.annotations.length+' نقطة في '+result.zones.length+' فراغ. راجع المعاينة ثم صدّر PDF. '+(result.missing||[]).join('؛ '));
  }catch(e){setError(e.message);}finally{operation.current=false;setBusy('');}
 }
 async function output(kind){setBusy('تجهيز الملف…');setError('');try{
  flushSync(()=>setExportKind(kind));await document.fonts.ready;
  const nodes=Array.from(exportRef.current.querySelectorAll(kind==='estimate'?'.takeoff-estimate-page':kind==='boq'?'.takeoff-boq-page':'.takeoff-sheet'));
  if(!nodes.length)throw Error('أضف فراغات مؤكدة أولاً');
  await Promise.all(Array.from(exportRef.current.querySelectorAll('img')).map(img=>img.decode?.().catch(()=>{})));
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  await pdfFromPages(nodes,kind==='estimate'?'AE-Detailed-Estimate.pdf':kind==='boq'?'AE-BOQ.pdf':kind==='mep-el'?'AE-Electrical-Room-Drawings-A3.pdf':kind==='mep-pl'?'AE-Plumbing-Room-Drawings-A3.pdf':'AE-Shop-Drawings-A3.pdf',(kind==='shop'||kind.startsWith('mep-'))?'a3':'a4',kind==='shop'||kind.startsWith('mep-'));
 }catch(e){setError(e.message);}finally{setExportKind(null);setBusy('');}}
 async function outputExcel(){setBusy('تجهيز Excel…');setError('');try{const buffer=await estimateWorkbook(draft,estimated);saveFile('AE-Detailed-Estimate.xlsx',buffer,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}catch(e){setError(e.message||'تعذر استخراج Excel');}finally{setBusy('');}}
 const active=sources.find(s=>s.id===selected),result=active&&results[active.id];const pages=Array.from({length:Math.max(1,Math.ceil(rows.length/10))},(_,i)=>rows.slice(i*10,(i+1)*10));
 return <div className="takeoff-workspace" dir="rtl">
  <section className="takeoff-hero"><div><Ruler size={25}/><h2>حصر وشوب دروينج</h2><p>الملفات المرجعية ← مراجعة القياسات ← الحصر والمقايسة ← اللوحات</p></div><div className={'takeoff-status '+(status?.configured?'ready':'')}>{status===null?'جاري فحص الربط':status.configured?(status.providers?.gemini?'Gemini مهيأ'+(status.providers?.cloudflare?' · Cloudflare احتياطي':''):status.providers?.cloudflare?'Cloudflare مهيأ':'الذكاء الاصطناعي مهيأ'):'خدمة الذكاء الاصطناعي تحتاج ربط'}</div></section>
  {storageWarning&&<div className="takeoff-error" role="alert">{storageWarning}</div>}{error&&<div className="takeoff-error" role="alert">{error}</div>}{busy&&<div className="takeoff-busy" role="status"><LoaderCircle className="spin" size={18}/>{busy}{queue&&<><progress max={queue.total} value={queue.done+queue.failed}/><Button variant="outline" onClick={()=>{stopQueue.current=true;}}>إيقاف بعد الصورة الحالية</Button></>}</div>}{notice&&<p role="status" className="takeoff-note">{notice}</p>}
  <section className="panel takeoff-section"><h3>بيانات المشروع</h3><div className="takeoff-fields"><Field label="اسم المشروع" value={draft.project} onChange={v=>update('project',v)}/><label className="takeoff-field"><span>اختيار عميل (اختياري)</span><select value={draft.project} onChange={e=>update('project',e.target.value)}><option value="">اختر العميل</option>{clients.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select></label><Field label="ارتفاع وش الخرسانة إلى وش الخرسانة (متر)" type="number" value={draft.height} onChange={v=>setDraft(d=>({...d,height:v,rooms:d.rooms.map(r=>({...r,verified:false}))}))}/><label className="takeoff-field"><span>حالة الاستلام</span><select value={draft.construction||''} onChange={e=>update('construction',e.target.value)}><option value="">حدد الحالة</option><option value="طوب أحمر">طوب أحمر</option><option value="محارة">محارة</option><option value="نصف تشطيب">نصف تشطيب</option><option value="أخرى">أخرى</option></select></label></div><p className="takeoff-note">الأبعاد بالمتر. منسوب التشطيب النهائي لا يُفترض من ارتفاع الخرسانة؛ أدخل سماكة الأرضية وسقوط السقف لكل فراغ إن توفرت.</p></section>
  <section className="panel takeoff-section"><h3>ملفات التصميم</h3><div className="takeoff-upload"><label><ScanLine/><b>البلان المعماري بالأبعاد</b><span>PDF / JPG / PNG / WebP</span><input type="file" multiple accept=".pdf,image/jpeg,image/png,image/webp" disabled={!!busy||restoring} onChange={e=>{upload(e.target.files,'plan');e.target.value='';}}/></label><label><FileText/><b>رندرات التصميم 3D</b><span>صور مرجعية للتشطيبات</span><input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={!!busy||restoring} onChange={e=>{upload(e.target.files,'render');e.target.value='';}}/></label></div>
  <small>عدد الصور وصفحات PDF مفتوح؛ الحد لكل ملف 40 ميجابايت. يتم إرسال كل صورة منفردة إلى Gemini، أو Cloudflare عند تعذر Gemini. قد تستخدم Google محتوى الخطة المجانية لتحسين خدماتها؛ لا ترفع ملفات سرية أو غير مصرح بمشاركتها. النتائج تحتاج مراجعة؛ تحفظ الصور ونتائج التحليل محلياً لهذا الحساب لاستكمال العمل لاحقاً على نفس الجهاز. أزل الملفات عند انتهاء المشروع.</small><div className="takeoff-actions"><b>{restoring?'جاري استرجاع الملفات…':sources.length+' صفحة وصورة'} · {sources.filter(s=>results[s.id]).length} محللة</b><Button disabled={restoring||!!busy||!status?.configured||!sources.some(s=>!results[s.id])} onClick={()=>analyze(sources.filter(s=>!results[s.id]))}>تحليل كل الملفات غير المحللة</Button></div>
  {!!sources.length&&<div className="takeoff-source-grid"><div className="takeoff-files">{sources.map(s=><button type="button" key={s.id} className={selected===s.id?'active':''} onClick={()=>setSelected(s.id)}><span>{results[s.id]?'✓ '+(providerNames[results[s.id].provider]||'')+' · ':''}{s.kind==='plan'?'بلان':'رندر'} · {s.name}</span></button>)}</div>{active&&<div className="takeoff-preview"><img src={active.image} alt={active.name}/><div className="takeoff-actions"><Button disabled={!!busy||!status?.configured} onClick={()=>analyze([active])}>{result?'إعادة التحليل':'تحليل الصورة'}</Button><Button variant="outline" disabled={!!busy} onClick={()=>removeSource(active)}>إزالة</Button></div>{result&&<div>{result.provider&&<small>تم التحليل بواسطة {providerNames[result.provider]||result.provider}</small>}<h4>الأبعاد المستخرجة — راجع البلان</h4>{result.rooms.map((r,i)=><div className="takeoff-suggestion" key={i}><span>{r.name} · {r.length??'؟'} × {r.width??'؟'} م <small>{r.source}</small></span><Button variant="outline" onClick={()=>addSuggestion(r,active)}>إضافة للمراجعة</Button></div>)}{result.observations.map((o,i)=><div className="takeoff-suggestion" key={i}><span>{o.room} · {o.trade}: {o.description}<small>{o.evidence}</small></span><Button variant="outline" onClick={()=>setDraft(d=>({...d,extras:[...d.extras,{...newItem(),room:o.room,trade:trades.includes(o.trade)?o.trade:'أثاث وتجاليد وديكورات',description:o.description,source:active.name+' | '+o.evidence}]}))}>إضافة كبند للمراجعة</Button></div>)}</div>}</div>}</div>}
  </section>
  <PackageEditor draft={draft} rows={rows} setDraft={setDraft} sources={sources} results={results} busy={!!busy||restoring} onGenerate={()=>{setDraft(d=>assembleDraft(d,sources,results));setNotice('تم تجهيز الحزمة من نتائج التحليل المحفوظة؛ راجع البنود والمقاسات ومواضع الرموز قبل اعتمادها.');}}/>
  <EstimateEditor draft={draft} rows={estimated} setDraft={setDraft} busy={!!busy||restoring} onEnable={()=>setDraft(d=>({...d,estimateEnabled:true}))} onPDF={()=>output('estimate')} onExcel={outputExcel}/>
  <section className="panel takeoff-section"><div className="takeoff-section-head"><h3>الفراغات ومراجعة المقاسات</h3><Button onClick={()=>update('rooms',[...draft.rooms,newRoom()])}><Plus size={16}/>فراغ</Button></div>
   {draft.rooms.map((r,i)=>{const g=geometry(r,draft.height);return <article className="takeoff-room" key={r.id}><div className="takeoff-section-head"><b>R-{String(i+1).padStart(2,'0')} · {r.name||'فراغ جديد'}</b><button className="takeoff-delete" aria-label="حذف الفراغ" onClick={()=>update('rooms',draft.rooms.filter(x=>x.id!==r.id))}><Trash2 size={17}/></button></div><div className="takeoff-fields"><Field label="اسم الفراغ" value={r.name} onChange={v=>patchRoom(r.id,'name',v)}/><label className="takeoff-field"><span>الشكل</span><select value={r.shape} onChange={e=>patchRoom(r.id,'shape',e.target.value)}><option value="rectangle">مستطيل</option><option value="irregular">غير منتظم (حصر فقط)</option></select></label>{(r.shape==='rectangle'?[['length','الطول (م)'],['width','العرض (م)']]:[['area','المساحة (م²)'],['perimeter','المحيط (م)']]).concat([['openings','مساحة جميع الفتحات (م²)'],['floorBuild','سماكة الأرضية (م)'],['ceilingDrop','سقوط السقف (م)']]).map(([k,l])=><Field key={k} label={l} type="number" value={r[k]} onChange={v=>patchRoom(r.id,k,v)}/>)}{[['floorFinish','تشطيب الأرضية'],['wallFinish','تشطيب الحوائط'],['ceilingFinish','تشطيب السقف'],['source','مرجع القياس']].map(([k,l])=><Field key={k} label={l} value={r[k]} onChange={v=>patchRoom(r.id,k,v)}/>)}</div><div className="takeoff-summary"><span>الأرضية: {value(g.area)} م²</span><span>المحيط: {value(g.perimeter)} م</span><span>صافي الحوائط الخام: {value(g.walls)} م²</span><span>ارتفاع التشطيب: {value(g.clear)} م</span></div><label className="takeoff-confirm"><input type="checkbox" checked={!!r.verified} disabled={!r.name||!r.source||!g.area||!g.H} onChange={e=>patchRoom(r.id,'verified',e.target.checked)}/> راجعت الأبعاد الفعلية مع المرجع</label></article>})}
   {!draft.rooms.length&&<p className="takeoff-note">أضف فراغًا يدويًا أو استخرج المقاسات من بلان واضح. لا ترسم الأشكال غير المنتظمة كمستطيلات.</p>}
  </section>
  <section className="panel takeoff-section"><h3>تشطيب الكهرباء</h3><div className="takeoff-fields">
   <label className="takeoff-field"><span>الشركة</span><select value={electrical.brand} onChange={e=>patchElectrical('brand',e.target.value)}><option value="">حدد الشركة</option>{Object.keys(electricSeries).map(x=><option key={x}>{x}</option>)}</select></label>
   {electricSeries[electrical.brand]?.length?<label className="takeoff-field"><span>السلسلة</span><select value={electrical.series} onChange={e=>patchElectrical('series',e.target.value)}><option value="">تحدد لاحقاً</option>{electricSeries[electrical.brand].map(x=><option key={x}>{x}</option>)}</select></label>:<Field label="السلسلة" value={electrical.series} onChange={v=>patchElectrical('series',v)}/>}
   <label className="takeoff-field"><span>اللون</span><select value={electrical.color} onChange={e=>patchElectrical('color',e.target.value)}><option value="">حدد اللون</option>{['أبيض','أسود','رمادي','ذهبي','بني','أخرى'].map(x=><option key={x}>{x}</option>)}</select></label>
   <Field label="خصم المورد (%) — مرجعي" type="number" value={electrical.discount} onChange={v=>patchElectrical('discount',v===''?'':String(Math.min(100,Math.max(0,Number(v)||0))))}/>
   </div>{electrical.brand==='كيون'&&<p><a href="https://kionelectric.com/shop/" target="_blank" rel="noreferrer">كتالوج الأسعار الرسمي لكيون</a></p>}<p className="takeoff-note">الاختيار يحفظ مع المسودة. الأسعار حسب السلسلة والمقاس واللون؛ أدخل سعر الوحدة بعد الخصم في كشف البنود. لا يتم افتراض أسعار أو مواقع علب أو أحمال كهربائية دون مراجعة.</p>
   <Button variant="outline" onClick={()=>update('extras',[...draft.extras,{...newItem(),trade:'تشطيب كهرباء',source:[electrical.brand,electrical.series,electrical.color].filter(Boolean).join(' / ')}])}>إضافة بند تشطيب كهرباء</Button>
  </section>
  <section className="panel takeoff-section"><div className="takeoff-section-head"><h3>بنود يدوية إضافية</h3><Button variant="outline" onClick={()=>update('extras',[...draft.extras,newItem()])}><Plus size={16}/>بند إضافي</Button></div><p className="takeoff-note">أدخل البنود التنفيذية مثل التكسير، العزل، مسارات التأسيس، نقاط الكهرباء والسباكة، النجارة والأثاث. كميات البنود غير المقاسة لا تدخل في الإجمالي المؤكد.</p>
   {draft.extras.map(x=><article className="takeoff-room" key={x.id}><div className="takeoff-fields"><label className="takeoff-field"><span>البند</span><select value={x.trade} onChange={e=>patchItem(x.id,'trade',e.target.value)}>{trades.map(t=><option key={t}>{t}</option>)}</select></label>{[['room','الفراغ'],['description','الوصف'],['unit','الوحدة'],['qty','الكمية'],['price','سعر الوحدة (ج.م)'],['formula','طريقة الحساب'],['source','مرجع القياس']].map(([k,l])=><Field key={k} label={l} value={x[k]} type={['qty','price'].includes(k)?'number':'text'} onChange={v=>patchItem(x.id,k,v)}/>)}</div><div className="takeoff-actions"><label><input type="checkbox" checked={x.verified} disabled={!x.description||!x.formula||!x.source||num(x.qty)===null} onChange={e=>patchItem(x.id,'verified',e.target.checked)}/> كمية مراجعة</label><Button variant="outline" onClick={()=>update('extras',draft.extras.filter(r=>r.id!==x.id))}>حذف</Button></div></article>)}
   <div className="takeoff-totals"><div><small>إجمالي البنود المراجعة والمُسعّرة</small><strong>{money(verifiedTotal)} ج.م</strong></div><div><small>بنود تحتاج استكمال</small><strong>{pending}</strong></div></div>
   {!draft.packageGenerated&&<div className="takeoff-scroll"><table className="takeoff-table"><thead><tr><th>الفراغ / البند</th><th>معادلة القياس</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><b>{r.room} / {r.trade}</b><small>{r.description}</small></td><td>{r.formula}</td><td>{value(r.qty)}</td><td>{r.unit}</td><td><input aria-label={'سعر '+r.description} type="number" min="0" step="any" value={draft.extras.some(x=>x.id===r.id)?draft.extras.find(x=>x.id===r.id).price:draft.prices[r.id]??''} onChange={e=>draft.extras.some(x=>x.id===r.id)?patchItem(r.id,'price',e.target.value):update('prices',{...draft.prices,[r.id]:e.target.value})}/></td><td>{money(r.total)}</td><td>{r.verified?'كمية مراجعة':'تحتاج مراجعة'}</td></tr>)}</tbody></table></div>}
   <details><summary>قائمة نطاق التشطيبات (راجع المتطلبات لكل بند)</summary><div className="takeoff-checklist">{trades.map(t=><span key={t}>{rows.some(r=>r.trade===t&&r.verified)?'✓':'○'} {t}</span>)}</div></details>
   {!!draft.observations.length&&<details><summary>نتائج تحليل الرندرات والبلانات</summary>{draft.observations.map((o,i)=><p key={i}>{o.file} | {o.room} | {o.trade}: {o.description} — {o.evidence}</p>)}</details>}{!!draft.missing.length&&<details><summary>بيانات تحتاج استكمال</summary>{draft.missing.map((m,i)=><p key={i}>{m}</p>)}</details>}
  </section>
  <section className="panel takeoff-section"><h3>اللوحات والتصدير</h3><p className="takeoff-note">ولّد الحزمة أولاً لإخراج لوحات التخصصات على البلان الأصلي وفهرس اللوحات وجداول التشطيبات. يمكنك وضع الرموز على البلان ومعايرته. مسارات الخدمات والتفاصيل غير المتوفرة تحتاج تنسيقاً هندسياً؛ لا تعتبر اللوحات إصداراً تنفيذياً معتمداً.</p><div className="takeoff-actions"><Button disabled={!!busy||!rows.length} onClick={()=>output('boq')}><Download size={17}/>الحصر والمقايسة PDF</Button><Button disabled={!!busy||(!sheets.length&&!sources.some(s=>s.kind==='plan')&&!draft.packageGenerated)} onClick={()=>output('shop')}><Download size={17}/>لوحات A3 PDF</Button><Button variant="outline" disabled={!sheets.length||!!busy} onClick={()=>saveFile('AE-Room-Geometry.dxf',makeDxf(draft.rooms,draft.height),'application/dxf')}>DXF بالمليمتر</Button><Button variant="outline" onClick={()=>saveFile('AE-Takeoff-Draft.json',JSON.stringify(draft,null,2),'application/json')}>حفظ نسخة المسودة</Button></div>
  <MEPEditor draft={draft} setDraft={setDraft} sources={sources} busy={!!busy||restoring} aiReady={!!status?.configured} onGenerate={proposeMEP} onPDF={output}/>
  {draft.packageGenerated&&<DrawingEditor draft={draft} setDraft={setDraft} sources={sources} busy={!!busy} aiReady={!!status?.configured} onPropose={proposeLayout} onDownload={data=>saveFile('AE-Plan-Overlay.dxf',data,'application/dxf')}/>}
  {draft.packageGenerated&&<DetailEditor draft={draft} setDraft={setDraft}/>}
  {sheets.map(r=><details key={r.id}><summary>معاينة {r.name}</summary><RoomDrawing room={r} height={draft.height}/></details>)}
  </section>
  <div className="takeoff-export" ref={exportRef} aria-hidden="true">
   {exportKind?.startsWith('mep-')?<MEPSheets draft={draft} sources={sources} logo={logo} group={exportKind==='mep-el'?'EL':'PL'}/>:exportKind==='estimate'?<EstimatePages draft={draft} rows={estimated} logo={logo}/>:exportKind&&(draft.packageGenerated?<>{exportKind==='boq'?<PackageBOQPages draft={draft} rows={rows} logo={logo}/>:<><PackageDrawingPages draft={draft} logo={logo} sources={sources} rows={rows} RoomDrawing={RoomDrawing}/><MEPSheets draft={draft} logo={logo} sources={sources}/></>}</>:<>
   {pages.map((page,i)=><div className="takeoff-boq-page" key={i}><DocHeader logo={logo} title="حصر الكميات والمقايسة" project={draft.project} index={'BOQ '+(i+1)+'/'+pages.length}/><p>ارتفاع الخرسانة: {draft.height||'غير محدد'} م · حالة الاستلام: {draft.construction||'غير محددة'} · إجمالي مراجع ومُسعّر: {money(verifiedTotal)} ج.م · بنود غير مكتملة: {pending}</p>{electrical.brand&&<p>تشطيب الكهرباء: {electrical.brand} / {electrical.series||'تحدد لاحقاً'} / {electrical.color||'غير محدد'} · خصم مرجعي {electrical.discount||'0'}%</p>}<table><thead><tr><th>الفراغ / البند</th><th>البيان</th><th>المعادلة / المرجع</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>{page.map(r=><tr key={r.id}><td>{r.room} · {r.trade}</td><td>{r.description}</td><td>{r.formula}<br/>{r.source}</td><td>{value(r.qty)}</td><td>{r.unit}</td><td>{money(r.price)}</td><td>{money(r.total)}</td><td>{r.verified?'كمية مراجعة':'غير مراجعة'}</td></tr>)}</tbody></table><footer>مسودة حصر — الكميات والأسعار غير المكتملة لا تمثل مقايسة نهائية</footer></div>)}
   {sources.filter(s=>s.kind==='plan').map((source,i)=><div className="takeoff-sheet" key={source.id}><DocHeader logo={logo} title="البلان المرجعي المرفوع · REFERENCE PLAN" project={draft.project} index={'REF-'+(i+1)}/><img className="takeoff-reference" src={source.image} alt={source.name}/><footer>{source.name} · مرجع مستخدم — لا يمثل لوحة تنفيذية جديدة</footer></div>)}{sheets.map((r,i)=><div className="takeoff-sheet" key={r.id}><DocHeader logo={logo} title="لوحة أبعاد الفراغ · SHOP DRAWING DRAFT" project={draft.project} index={'SD-'+String(i+1).padStart(2,'0')}/><div className="takeoff-sheet-body"><RoomDrawing room={r} height={draft.height}/><aside><h2>{r.name}</h2><p>مرجع القياس: {r.source}</p><p>الأرضية: {r.floorFinish||'لم تحدد'}</p><p>الحوائط: {r.wallFinish||'لم تحدد'}</p><p>السقف: {r.ceilingFinish||'لم يحدد'}</p><p>المقاسات بالمليمتر. المسقط والواجهات توضيحية بمقياس متناسب مستقل، لا تستخدم القياس من الورقة.</p><p>الفتحات، الميول والتفاصيل التنفيذية ومسارات الخدمات غير موضحة. يلزم اعتماد المهندس المختص.</p></aside></div><footer>AE DESIGNS · PRELIMINARY / NOT FOR CONSTRUCTION · A3</footer></div>)}
   {exportKind==='shop'&&<MEPSheets draft={draft} logo={logo} sources={sources}/>}
  </>)}
  </div>
 </div>;
}
