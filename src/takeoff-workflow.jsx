import React,{useState} from 'react';
import {Button} from './components';
import {floorTypes,floorBrands,defaultMaterials,materialsFields,roomKind,materialForRoom} from './takeoff-materials.js';
import {geometry} from './takeoff-model.js';
export function MaterialEditor({draft,setDraft,busy,sources,onGenerate,children}){
 const m={...defaultMaterials,...draft.materials};
 const update=(k,v)=>setDraft(d=>({...d,materials:{...defaultMaterials,...d.materials,[k]:v}}));
 const changeType=(k,brand,v)=>setDraft(d=>({...d,materials:{...defaultMaterials,...d.materials,[k]:v,[brand]:''}}));
 const [roomId,setRoomId]=useState(''),room=draft.rooms.find(r=>r.id===roomId),rc=room?draft.estimateRooms?.[room.id]||{}:{};
 const editRoom=(k,v)=>setDraft(d=>({...d,estimateRooms:{...d.estimateRooms,[roomId]:{...d.estimateRooms?.[roomId],[k]:v}}}));
 const select=(label,k,options,onChange=update)=><label className="takeoff-field"><span>{label}</span><select disabled={busy} value={m[k]} onChange={e=>onChange(k,e.target.value)}>{Object.entries(options).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
 const brand=(label,k,options=[])=> <label className="takeoff-field" key={k}><span>{label}</span><input disabled={busy} value={m[k]||''} list={'mat-'+k} placeholder="اختر أو اكتب الشركة" onChange={e=>update(k,e.target.value)}/><datalist id={'mat-'+k}>{options.map(x=><option key={x} value={x}/>)}</datalist></label>;
 const wallOptions={ceramic:'سيراميك',porcelain:'بورسلين',none:'بدون كسوة'};
 return <section className="panel takeoff-section materials-step"><div className="takeoff-section-head"><h3>اختيار الخامات والمواصفات</h3></div>
 <div className="material-group"><h4>الأرضيات</h4><div className="takeoff-fields">
 {select('غرف ومعيشة — نوع الأرضية','floorType',floorTypes,(_,v)=>changeType('floorType','floorBrand',v))}
 {brand('شركة أرضيات الغرف','floorBrand',floorBrands[m.floorType]||[])}
 {select('حمام ومطبخ — نوع الأرضية','wetFloorType',floorTypes,(_,v)=>changeType('wetFloorType','wetFloorBrand',v))}
 {brand('شركة أرضيات الحمام والمطبخ','wetFloorBrand',floorBrands[m.wetFloorType]||[])}
 </div></div>
 <div className="material-group"><h4>كسوة الحوائط والمحارة</h4><div className="takeoff-fields">
 {select('حوائط الحمام','bathWallType',wallOptions,(_,v)=>changeType('bathWallType','bathWallBrand',v))}
 {brand('شركة كسوة الحمام','bathWallBrand',floorBrands[m.bathWallType]||[])}
 {select('حوائط المطبخ','kitchenWallType',wallOptions,(_,v)=>changeType('kitchenWallType','kitchenWallBrand',v))}
 {brand('شركة كسوة المطبخ','kitchenWallBrand',floorBrands[m.kitchenWallType]||[])}
 </div><p className="takeoff-note">محارة حوائط الحمام والمطبخ تُحتسب فقط عند اختيار بورسلين للحوائط، بغض النظر عن نوع الأرضية. محارة السقف بند مستقل.</p></div>
 <div className="material-group"><h4>تأسيس السباكة</h4><div className="takeoff-fields">
 {select('نظام التغذية','waterSystem',{PPR:'PPR',PEX:'PEX',other:'أخرى'})}{brand('شركة التغذية','waterBrand',materialsFields[0][2])}
 {select('نظام الصرف','drainSystem',{PVC:'PVC',PP:'PP',other:'أخرى'})}{brand('شركة الصرف','drainBrand',materialsFields[1][2])}
 </div></div>
 <div className="material-group"><h4>تأسيس الكهرباء</h4><div className="takeoff-fields">
 {select('نوع الأسلاك','wireSystem',{'نحاس':'نحاس','أخرى':'أخرى'})}{brand('شركة الأسلاك','wireBrand',materialsFields[2][2])}
 {select('نظام المواسير','conduitSystem',{'مواسير / خراطيم':'مواسير / خراطيم','مواسير صلبة':'مواسير صلبة','خراطيم':'خراطيم'})}{brand('شركة المواسير','conduitBrand',materialsFields[3][2])}{brand('شركة العلب','boxBrand')}
 </div></div>
 {children}
 <details><summary>باقي خامات التشطيب</summary><div className="takeoff-fields">{materialsFields.slice(5).map(([k,label,options])=>brand(label,k,options))}</div></details>
 {!!draft.rooms.length&&<details><summary>تخصيص أرضيات وحوائط فراغ معين</summary><div className="takeoff-fields"><label className="takeoff-field"><span>الفراغ</span><select value={roomId} disabled={busy} onChange={e=>setRoomId(e.target.value)}><option value="">اختر فراغاً</option>{draft.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>{room&&<><label className="takeoff-field"><span>أرضية الفراغ</span><select disabled={busy} value={rc.floorType||''} onChange={e=>{const v=e.target.value;setDraft(d=>({...d,estimateRooms:{...d.estimateRooms,[roomId]:{...d.estimateRooms?.[roomId],floorType:v,floorBrand:''}}}));}}><option value="">إعداد المشروع</option>{Object.entries(floorTypes).map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label><label className="takeoff-field"><span>شركة الأرضية</span><input disabled={busy} value={rc.floorBrand??materialForRoom(draft,room).floorBrand??''} onChange={e=>editRoom('floorBrand',e.target.value)}/></label>{roomKind(room.name)!=='dry'&&<><label className="takeoff-field"><span>كسوة الحوائط</span><select disabled={busy} value={rc.wallTileType||''} onChange={e=>editRoom('wallTileType',e.target.value)}><option value="">إعداد المشروع</option>{Object.entries(wallOptions).map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label><label className="takeoff-field"><span>شركة الكسوة</span><input disabled={busy} value={rc.wallTileBrand??materialForRoom(draft,room).wallBrand??''} onChange={e=>editRoom('wallTileBrand',e.target.value)}/></label></>}</>}</div></details>}
 <p className="takeoff-note">الشركات اختيارات قابلة للكتابة، والأسعار المرجعية ليست عروض أسعار من الشركة. ستقدر تعدل أسعار المواصفة المختارة في المقايسة وفي Excel.</p>
 </section>;
}
export function WorkflowAction({draft,sources,results,busy,ready,onGenerate}){
 const plans=sources.filter(s=>s.kind==='plan'),renders=sources.filter(s=>s.kind==='render'),analyzed=sources.filter(s=>results[s.id]).length;
 return <section className="panel takeoff-section workflow-action"><div className="takeoff-section-head"><div><h3>الحصر والتسعير واللوحات</h3><p className="takeoff-note">{plans.length} بلان · {renders.length} صورة · {analyzed}/{sources.length} محللة</p></div><Button disabled={busy||!ready||!plans.length||!Number(draft.height)} onClick={onGenerate}>{draft.workflowVersion?'تحديث / استكمال الحصر واللوحات':'ابدأ الحصر والتسعير واللوحات'}</Button></div>
 <div className="workflow-steps"><span>تحليل الملفات الناقصة</span><span>حصر الإنارة من التصميم</span><span>توزيع الكهرباء</span><span>قراءة السباكة من البلان</span><span>واجهات التجاليد والبانوهات</span><span>الحصر والمقايسة</span></div>
 {!plans.length&&<p className="takeoff-note">ارفع بلان PDF بالأبعاد أولاً.</p>}{!!draft.workflowErrors?.length&&<details open><summary>أجزاء تحتاج استكمال ({draft.workflowErrors.length})</summary>{draft.workflowErrors.map((x,i)=><p className="takeoff-note" key={i}>{x}</p>)}</details>}
 </section>;
}
