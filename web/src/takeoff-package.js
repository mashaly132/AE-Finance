// Build a traceable package from cached analysis. No additional AI request is required.
import {buildBOQ,geometry,newRoom,num,round} from './takeoff-model.js';
export const disciplines=[
 {id:'AR',title:'المعماري والأبعاد',en:'Architectural plan',color:'#213a49',symbols:['D · مرجع بعد','OP · فتحة','WL · حائط']},
 {id:'FL',title:'الأرضيات والوزرات',en:'Floor & skirting plan',color:'#926233',symbols:['F · خامة أرضية','SK · وزرة','TH · فاصل']},
 {id:'RCP',title:'الأسقف والإضاءة',en:'Reflected ceiling plan',color:'#76648a',symbols:['CL · سقف','SP · سبوت','LED · شريط','PD · وحدة معلقة']},
 {id:'EL',title:'توزيع الكهرباء',en:'Electrical points layout',color:'#b7622d',symbols:['S · مفتاح','SO · بريزة','TV · تلفزيون','DA · بيانات','AC · تكييف','DB · لوحة']},
 {id:'PL',title:'السباكة والعزل',en:'Plumbing & waterproofing',color:'#27798b',symbols:['CW · مياه باردة','HW · مياه ساخنة','FD · صرف أرضية','WC · مرحاض','B · حوض','SH · دش','WP · عزل','DW · صرف جهاز صحي']},
 {id:'HV',title:'التكييف والتهوية',en:'HVAC & ventilation',color:'#2e7861',symbols:['AC · وحدة داخلية','OU · وحدة خارجية','DR · صرف تكثيف','EX · شفاط']},
 {id:'JN',title:'النجارة والتجاليد',en:'Joinery & wall finishes',color:'#81594a',symbols:['DR · باب','WD · تجليد','CB · خزانة','PN · بانل','GL · زجاج']},
 {id:'FF',title:'الفرش والتجهيزات',en:'Furniture & fixtures',color:'#445b83',symbols:['F · قطعة أثاث','AP · جهاز','FX · إكسسوار']}
];
const normalize=x=>String(x??'').normalize('NFKC').trim().toLowerCase().replace(/[\u064b-\u065f\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/\s+/g,' ');
const clean=x=>String(x??'').trim();
const sameDimensions=(a,b)=>a.shape===b.shape&&(a.shape!=='rectangle'||((num(a.length)===num(b.length)&&num(a.width)===num(b.width))||(num(a.length)===num(b.width)&&num(a.width)===num(b.length))));
const stablePart=x=>encodeURIComponent(String(x??''));
export function assembleDraft(draft,sources,results){
 const rooms=[...draft.rooms],warnings=[],observations=[];
 const seen=new Map();
 for(const source of sources){
  const result=results[source.id];if(!result)continue;
  if(source.kind==='plan')for(const [index,r] of (result.rooms||[]).entries()){
   if(!clean(r.name))continue;
   const repeats=(result.rooms||[]).filter(x=>normalize(x.name)===normalize(r.name)).length;
   const candidateName=repeats>1?r.name+' · '+((result.rooms||[]).slice(0,index+1).filter(x=>normalize(x.name)===normalize(r.name)).length):r.name;
   const key=normalize(candidateName);
   const matches=rooms.filter(x=>normalize(x.name)===key);
   if(matches.length){
    if(!matches.some(x=>sameDimensions(x,r)))warnings.push(source.name+' — '+r.name+': أبعاد مختلفة عن الفراغ الموجود؛ راجع المصدر قبل الدمج.');
    else if(!matches.some(x=>x.source?.includes(source.name)))warnings.push(source.name+' — '+r.name+': اسم وأبعاد متكررة؛ راجع إن كان نفس الفراغ أو فراغاً مستقلاً.');
    continue;
   }
   rooms.push({...newRoom(),id:'auto-'+stablePart(source.id)+'-'+stablePart(candidateName),name:candidateName,shape:r.shape==='rectangle'?'rectangle':'irregular',length:r.length??'',width:r.width??'',source:source.name+' | '+(r.source||'بعد يحتاج مراجعة'),verified:false});
  }
  for(const o of result.observations||[]){
   if(!clean(o.description))continue;
   const key=[o.room,o.trade,o.description].map(normalize).join('|');
   if(seen.has(key)){const rec=seen.get(key);if(!rec.files.includes(source.name))rec.files.push(source.name);continue;}
   const rec={...o,files:[source.name],sourceId:source.id};seen.set(key,rec);observations.push(rec);
  }
 }
 // Transfer visible finish descriptions only to empty fields and uniquely matched rooms;
 // geometry verification remains separate from the finish specification.
 const enriched=rooms.map(r=>{
  const candidates=observations.filter(o=>normalize(o.room)===normalize(r.name)&&rooms.filter(x=>normalize(x.name)===normalize(r.name)).length===1);
  const next={...r};
  for(const [field,pattern] of [['floorFinish',/ارضيات|ارضية|floor/],['wallFinish',/حوائط|دهان|wall/],['ceilingFinish',/اسقف|سقف|ceiling|جبس/]]){
   if(!clean(next[field]))next[field]=candidates.filter(o=>pattern.test(normalize(o.trade))).map(o=>o.description).slice(0,2).join('؛ ');
  }
  return next;
 });
 return {...draft,rooms:enriched,packageGenerated:true,packageWarnings:[...new Set(warnings)],packageObservations:observations};
}
// A catalogue is a scope checklist, not an assertion that an item exists.
const roomScope=[
 ['wallPaint','حوائط ودهانات','دهان حوائط: معالجة / برايمر / معجون / أوجه نهائية','م²','مساحة الأسطح المخصصة للدهان بعد الخصومات','JN'],
 ['wallTile','حوائط ودهانات','كسوة حوائط سيراميك / بورسلين / حجر','م²','طول الكسوة × ارتفاعها − الفتحات','JN'],
 ['wallClad','أثاث وتجاليد وديكورات','تجاليد خشب / PVC / ألواح زخرفية','م²','مساحة الألواح الفعلية','JN'],
 ['wallTrim','حوائط ودهانات','كرانيش / بانوهات / قطاعات وزخارف','م ط','مجموع أطوال القطاعات','JN'],
 ['ceilingPaint','أسقف وجبس','معجون ودهانات الأسقف','م²','مساحة السطح المطلي فقط','RCP'],
 ['gypsumDrop','أسقف وجبس','جبس بورد: جوانب السقوط والتشكيلات','م²','مجموع أطوال الجوانب × الارتفاع','RCP'],
 ['ledCove','أسقف وجبس','بيت إضاءة / بيت ستارة / كرانيش','م ط','مجموع أطوال التفاصيل','RCP'],
 ['wetproof','عزل','عزل مائي أرضية ووزرة عزل','م²','مساحة المنطقة المعزولة + جوانب العزل','PL'],
 ['tileAdhesive','أرضيات','لاصق وروبة أو مونة تركيب (إذا منفصلة عن التركيب)','م²','مساحة التبليط المؤكدة، دون تكرار تكلفة التركيب','FL'],
 ['threshold','أرضيات','عتب وفواصل انتقال ومناسيب','م ط','مجموع الأطوال الفعلية','FL'],
 ['elBoxes','تأسيس كهرباء','علب مفاتيح وبرايز','عدد','عد نقاط العلب المعتمدة','EL'],
 ['elConduits','تأسيس كهرباء','مواسير كهرباء وسحب','م ط','أطوال المسارات الفعلية','EL'],
 ['elWires','تأسيس كهرباء','أسلاك وكابلات حسب القطاعات والدوائر','م ط','أطوال الدوائر بحسب مخطط الأحمال','EL'],
 ['switch','تشطيب كهرباء','مفاتيح إنارة حسب النوع','عدد','عد المفاتيح المعتمدة','EL'],
 ['socket','تشطيب كهرباء','برايز كهرباء حسب النوع','عدد','عد البرايز المعتمدة','EL'],
 ['data','تشطيب كهرباء','مخارج TV وData وهاتف','عدد','عد المخارج حسب النوع','EL'],
 ['lights','تشطيب كهرباء','وحدات الإضاءة: سبوت / معلقة / أبليك','عدد','عد الوحدات حسب النوع','RCP'],
 ['strip','تشطيب كهرباء','شريط LED وبروفايل وملحقاته','م ط','مجموع أطوال الإضاءة الخطية','RCP'],
 ['water','تأسيس سباكة','مواسير تغذية بارد وساخن حسب القطر','م ط','أطوال المسارات المعتمدة','PL'],
 ['drain','تأسيس سباكة','مواسير صرف وتهوية حسب القطر','م ط','أطوال المسارات المعتمدة','PL'],
 ['plumbingPoints','تأسيس سباكة','مخارج تغذية وصرف للأجهزة','عدد','عد نقاط التغذية والصرف','PL'],
 ['sanitary','تشطيب سباكة','أطقم صحية وأحواض وأجهزة','عدد','عد الأجهزة حسب النوع','PL'],
 ['faucets','تشطيب سباكة','خلاطات ومحابس وإكسسوارات صحية','عدد','عد القطع حسب النوع','PL'],
 ['acRoute','تأسيس تكييفات','مسارات نحاس وعزل وصرف تكثيف','م ط','أطوال المسارات حسب المقاس','HV'],
 ['acUnit','تشطيب تكييفات','وحدات تكييف وشفاطات حسب السعة','عدد','عد الوحدات بعد تحديد الأحمال','HV'],
 ['doors','نجارة وأبواب','أبواب وحلوق وملحقات','عدد','عد الفتحات حسب جدول الأبواب','JN'],
 ['glazing','ألوميتال وزجاج','شبابيك وزجاج وقواطيع زجاجية','م²','مجموع عرض × ارتفاع الفتحات','JN'],
 ['cabinet','أثاث وتجاليد وديكورات','دواليب ووحدات ثابتة (حسب تفاصيل الورشة)','عدد','عد الوحدات المنفصلة','JN'],
 ['loose','أثاث وتجاليد وديكورات','أثاث متحرك وقطع ديكور وستائر','عدد','عد القطع غير المكررة حسب جدول الفرش','FF']
];
const projectScope=[
 ['site','أعمال مباني وتكسير','حماية الموقع والتجهيزات المؤقتة','مقطوعية','نطاق الموقع المتفق عليه','AR'],
 ['demolition','أعمال مباني وتكسير','إزالة وتكسير ونقل مخلفات','م³','حجم الإزالات الفعلية','AR'],
 ['masonry','أعمال مباني وتكسير','مباني طوب جديدة وملء فتحات','م²','طول × ارتفاع − الفتحات','AR'],
 ['lintels','أعمال مباني وتكسير','أعتاب وفتحات وأعمال معالجة','عدد','عد التفاصيل المعتمدة','AR'],
 ['repairs','محارة','طرطشة وشبك فواصل ومعالجة شروخ','م²','مساحة مناطق المعالجة','AR'],
 ['ceilingPlaster','محارة','محارة أسقف خرسانية (إن وجدت)','م²','مساحة الأسقف المحددة','RCP'],
 ['panel','تأسيس كهرباء','لوحة توزيع وقواطع وتأريض','عدد','جدول اللوحات المعتمد','EL'],
 ['electricalTest','تأسيس كهرباء','اختبارات الكهرباء والتشغيل','مقطوعية','نطاق الاختبارات','EL'],
 ['waterTest','تأسيس سباكة','اختبار ضغط وتسريب وشبكة الصرف','مقطوعية','نطاق الاختبارات','PL'],
 ['waterproofTest','عزل','اختبار الغمر بعد العزل','مقطوعية','نطاق مناطق العزل','PL'],
 ['clean','تنظيف وتسليم','تنظيف ابتدائي ونهائي ورفع المخلفات','مقطوعية','نطاق التسليم المتفق عليه','AR'],
 ['handover','تنظيف وتسليم','اختبارات وتشغيل وملاحظات التسليم','مقطوعية','نطاق التسليم المتفق عليه','AR']
];
const baseDiscipline={'أرضيات':'FL','محارة':'AR','حوائط ودهانات':'JN','أسقف وجبس':'RCP','وزرات':'FL','تأسيس كهرباء':'EL','تشطيب كهرباء':'EL','تأسيس سباكة':'PL','تشطيب سباكة':'PL','عزل':'PL','تأسيس تكييفات':'HV','تشطيب تكييفات':'HV','نجارة وأبواب':'JN','ألوميتال وزجاج':'JN','أثاث وتجاليد وديكورات':'FF','تنظيف وتسليم':'AR','أعمال مباني وتكسير':'AR'};
const makeRow=(id,room,source,[code,trade,description,unit,formula,discipline])=>({id:id+'-'+code,room,trade,description,unit,qty:null,formula,source,discipline,price:null,verified:false});
export function packageRows(draft){
 const base=buildBOQ(draft.rooms,draft.height,draft.extras,draft.prices);
 const rows=base.map(r=>({...r,discipline:baseDiscipline[r.trade]||'AR'}));
 // Existing floor/ceiling geometry is a reference. Confirm applicable scope before pricing.
 for(const r of draft.rooms){
  const g=geometry(r,draft.height);
  // No inferred quantities for partial finishes, electrical, plumbing or HVAC.
  for(const item of roomScope)rows.push(makeRow(r.id,r.name||'فراغ بدون اسم',r.source,item));
  const screed=rows.find(x=>x.id===r.id+'-screed');if(screed&&g.area!==null)screed.description='تأسيس وتسوية الأرضية حسب المواصفة';
  const wall=rows.find(x=>x.id===r.id+'-wall');if(wall)wall.description='مرجع إجمالي كسوة الحوائط (استبعده عند التسعير التفصيلي)';
 }
 for(const item of projectScope)rows.push(makeRow('project','عام المشروع','',item));
 // Observed material references become separate candidate lines. No quantity is
 // inferred from a perspective image; review/exclude overlaps with catalogue lines.
 for(const o of draft.packageObservations||[]){
  const trade=Object.keys(baseDiscipline).find(t=>normalize(t)===normalize(o.trade))||
    (/ارض|floor/i.test(normalize(o.trade))?'أرضيات':/سقف|اسقف|ceiling|جبس/i.test(normalize(o.trade))?'أسقف وجبس':/حائط|حوائط|دهان|wall/i.test(normalize(o.trade))?'حوائط ودهانات':'أثاث وتجاليد وديكورات');
  const id='obs-'+stablePart([o.room,o.trade,o.description].map(normalize).join('|'));
  rows.push({id,room:o.room||'فراغ يحتاج تحديد',trade,description:o.description,unit:'تحدد',qty:null,price:null,formula:'تحديد الوحدة والقياس من البلان / التفاصيل؛ عدم تكرار بند النطاق',source:o.files.slice(0,3).join('، ')+(o.files.length>3?' +'+(o.files.length-3)+' مصادر':'')+' | '+(o.evidence||'رندر'),discipline:baseDiscipline[trade]||'FF',verified:false});
 }
 const edits=draft.boqEdits||{};
 return rows.map(row=>{
  const e=edits[row.id]||{},qty=Object.hasOwn(e,'qty')?num(e.qty):row.qty,price=Object.hasOwn(e,'price')?num(e.price):row.price,source=Object.hasOwn(e,'source')?e.source:row.source,formula=e.formula??row.formula;
  const excluded=e.scope==='excluded',signature=JSON.stringify([qty,source,formula,e.description??row.description,e.unit??row.unit]),verified=!excluded&&e.verified===true&&e.reviewSignature===signature&&qty!==null&&!!clean(source)&&!!clean(formula)&&(e.unit??row.unit)!=='تحدد';
  return {...row,description:e.description??row.description,unit:e.unit??row.unit,source,formula,qty,price,excluded,verified,reviewSignature:signature,total:!excluded&&qty!==null&&price!==null?Math.round(qty*price*100)/100:null,calculated:row.qty!==null&&!Object.hasOwn(e,'qty')};
 });
}
export function sectionRows(rows){return [...new Set(rows.map(r=>r.trade))].map(trade=>({trade,rows:rows.filter(r=>r.trade===trade)}));}
export function proposedPoints(name){
 const n=normalize(name);if(!n)return [];
 if(/حمام|bath|toilet|wc/.test(n))return ['مفتاح خارج منطقة البلل','إنارة','شفاط','نقطة سخان إن وجدت'];
 if(/مطبخ|kitchen/.test(n))return ['إنارة','برايز سطح العمل','مخارج الأجهزة حسب المخطط','شفاط'];
 if(/نوم|bed/.test(n))return ['مفتاح عند المدخل','برايز بجوار السرير','برايز خدمة','إنارة','نقطة تكييف إن وجدت'];
 if(/ريسبشن|استقبال|living|salon|سفره|سفرة|معيشة/.test(n))return ['مفاتيح إنارة','برايز خدمة','TV / Data حسب الفرش','إنارة','تكييف إن وجد'];
 return ['مفتاح إنارة','برايز خدمة حسب الاستخدام','إنارة'];
}
export function annotationCode(discipline,symbol){return (disciplines.find(d=>d.id===discipline)?.symbols[symbol]||'P').split(' · ')[0];}
export function addMarker(markers,{sourceId,discipline,symbol,x,y,room='',note='',id}){
 if(!sourceId||!disciplines.some(d=>d.id===discipline)||!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)return markers;
 return [...markers,{id,sourceId,discipline,symbol,x,y,room,note}];
}
export function markerPosition(m,calibration){
 if(!calibration||!Number.isFinite(calibration.aspect)||calibration.aspect<=0||!Number.isFinite(calibration.metres)||calibration.metres<=0)return null;
 const {a,b,aspect,metres}=calibration;if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))return null;
 const distance=Math.hypot((b.x-a.x)*aspect,b.y-a.y);if(distance<.0001)return null;
 const factor=metres*1000/distance;return {x:round((m.x-a.x)*aspect*factor),y:round((a.y-m.y)*factor)};
}
export function makeOverlayDxf(markers,calibration,sourceId,routes=[]){
 const p=[],put=(a,b)=>p.push(String(a),String(b));put(0,'SECTION');put(2,'HEADER');put(9,'$ACADVER');put(1,'AC1015');put(9,'$INSUNITS');put(70,4);put(0,'ENDSEC');put(0,'SECTION');put(2,'ENTITIES');
 for(const m of markers.filter(x=>x.sourceId===sourceId)){
  const pos=markerPosition(m,calibration);if(!pos)continue;const layer=disciplines.some(d=>d.id===m.discipline)?m.discipline:'AR';
  put(0,'CIRCLE');put(8,layer);put(10,pos.x);put(20,pos.y);put(30,0);put(40,70);
  put(0,'TEXT');put(8,layer);put(10,pos.x+90);put(20,pos.y);put(30,0);put(40,100);put(1,annotationCode(layer,m.symbol));
 }
 for(const route of routes.filter(r=>r.sourceId===sourceId)){
  const pts=(route.points||[]).map(x=>markerPosition(x,calibration));if(pts.length<2||pts.some(x=>!x))continue;
  const layer=disciplines.some(d=>d.id===route.discipline)?route.discipline+'_ROUTE':'ROUTE';
  for(let i=1;i<pts.length;i++){put(0,'LINE');put(8,layer);put(10,pts[i-1].x);put(20,pts[i-1].y);put(30,0);put(11,pts[i].x);put(21,pts[i].y);put(31,0);}
 }
 put(0,'ENDSEC');put(0,'EOF');return p.join('\r\n')+'\r\n';
}
