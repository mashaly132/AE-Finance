import {visibleLighting} from './takeoff-services.js';
// Budget estimates, not installation specifications. All provisional factors/rates are editable.
import {geometry,num,round} from './takeoff-model.js';
import {markerPosition,packageRows} from './takeoff-package.js';
import {frontQuantities} from './takeoff-shop.js';
import {materialForRoom,wallPlasterAllowed,materialSpec,materialRate,specPriceKey} from './takeoff-materials.js';
const ref=(rate,unit,source,date,range='')=>({rate,unit,source,date,range});
const plasterSrc='https://kaydc-eg.com/%D8%AD%D8%B3%D8%A7%D8%A8-%D8%B3%D8%B9%D8%B1-%D9%85%D8%AA%D8%B1-%D8%A7%D9%84%D9%85%D8%AD%D8%A7%D8%B1%D8%A9/';
const mortarSrc='https://almajd-sianuh.com/plaster-dots/';
const tilesSrc='https://kammfinishing.com/eg/ceramic-price-per-meter/';
const gypsumSrc='https://kammfinishing.com/eg/gypsum-board-price-per-meter/';
const official='https://img.mhuc.gov.eg/images/a26042f8-907f-4c16-a919-aa68fc300d51.pdf';
const pipeSrc='https://almajd-sianuh.com/kitchen-plumbing/';
const elSrc='https://kaydc-eg.com/%D8%B3%D8%B9%D8%B1-%D9%85%D8%B5%D9%86%D8%B9%D9%8A%D8%A9-%D9%86%D9%82%D8%B7%D8%A9-%D8%A7%D9%84%D9%83%D9%87%D8%B1%D8%A8%D8%A7%D8%A1/';
const paintSrc='https://cylesta-interiors.com/blog/paint-finishing-guide/';
export const priceBook={
 cement:{name:'أسمنت (شكارة 50 كجم)',...ref(212.5,'شكارة',mortarSrc,'ديسمبر 2026','4250 ج/طن')},
 sand:{name:'رمل',...ref(175,'م³',mortarSrc,'ديسمبر 2026')},
 plasterLabor:{name:'مصنعية محارة حوائط بؤج وأوتار',...ref(65,'م²',plasterSrc,'2026','55–75')},
 ceilingPlasterLabor:{name:'مصنعية محارة أسقف',...ref(80,'م²',plasterSrc,'2026','60–100')},
 ceramic:{name:'سيراميك أرضيات مرجعي 60×60 فرز أول',...ref(250,'م²',tilesSrc,'09 ديسمبر 2026')},
 porcelain:{name:'بورسلين مرجعي فرز أول',...ref(575,'م²',tilesSrc,'09 ديسمبر 2026')},
 wallCeramic:{name:'سيراميك حوائط مرجعي',...ref(199,'م²',tilesSrc,'09 ديسمبر 2026')},
 adhesive:{name:'لاصق سيراميك رمادي مرجعي (25 كجم/171 ج)',...ref(6.84,'كجم',tilesSrc,'23 ديسمبر 2026')},
 porcelainAdhesive:{name:'لاصق بورسلين مرجعي (20 كجم/495 ج)',...ref(24.75,'كجم',tilesSrc,'23 ديسمبر 2026')},
 tileLabor:{name:'مصنعية سيراميك أرضيات',...ref(110,'م²',tilesSrc,'24 ديسمبر 2026','70–150')},
 porcelainLabor:{name:'مصنعية بورسلين أرضيات',...ref(200,'م²',tilesSrc,'24 ديسمبر 2026','120–280')},
 wallTileLabor:{name:'مصنعية سيراميك حوائط',...ref(140,'م²',tilesSrc,'24 ديسمبر 2026','100–180')},
 paint:{name:'دهان داخلي مط عالي الجودة أبيض',...ref(143.9,'لتر',official+'#page=55','نوفمبر 2026')},
 paintLabor:{name:'مصنعية نقاشة',...ref(75,'م²',paintSrc,'15 نوفمبر 2026','50–100')},
 gypsum:{name:'لوح جبس بورد عادي 1.2×2.4 م',...ref(275,'لوح',gypsumSrc,'18 ديسمبر 2026','250–300')},
 gypsumWet:{name:'لوح مقاوم للرطوبة 1.2×2.4 م',...ref(350,'لوح',gypsumSrc,'18 ديسمبر 2026','320–380')},
 gypsumLabor:{name:'مصنعية جبس بورد مسطح',...ref(120,'م²','https://nadertricks.com/gypsum-board-ceiling-price-per-meter-egypt-2026/','أغسطس 2026','تعريفة منشورة، ليست متوسطاً رسمياً')},
 coveLabor:{name:'مصنعية بيت نور / ديكور جبس',...ref(100,'م ط','https://nadertricks.com/gypsum-board-ceiling-price-per-meter-egypt-2026/','أغسطس 2026')},
 waterPipe:{name:'ماسورة تغذية – مثال تسعير PPR قطر 20 مم فقط',...ref(61.3,'م ط',official+'#page=100','نوفمبر 2026','القطر يحتاج تحديداً هندسياً')},
 drainPipe:{name:'ماسورة صرف – مثال تسعير قطر 50 مم فقط',...ref(78.75,'م ط',official+'#page=115','نوفمبر 2026','القطر يحتاج تحديداً هندسياً')},
 plumbingLabor:{name:'مصنعية نقطة مياه أو صرف',...ref(300,'نقطة',pipeSrc,'ديسمبر 2026','250–350')},
 electricalLabor:{name:'مصنعية نقطة كهرباء عادية (مرجع تقديري)',...ref(115,'نقطة',elSrc,'2026','80–150؛ راجع فصل التأسيس والتشطيب')},
};
const unknown=(key,name,unit)=>{priceBook[key]={name,...ref(null,unit,'','')};};
for(const [key,name,unit] of [
 ['traditionalGypsum','خامة جبس بلدي حسب النظام','كجم'],['traditionalLabor','مصنعية جبس بلدي','م²'],['screedLabor','مصنعية تسوية أرضيات','م²'],['grout','روبة / حشو فواصل','كجم'],['mesh','شبك معالجة فواصل','م²'],['skirting','وزرة جاهزة / خامة','م ط'],['skirtingLabor','مصنعية وزرات','م ط'],
 ['primer','سيلر / أساس دهانات','لتر'],['putty','معجون','كجم'],['metal','قطاعات معدنية للجبس (موازنة فقط)','م ط'],['gypsumFix','ملحقات تثبيت وتعليق (موازنة)','م²'],['joint','معجون فواصل جبس','كجم'],['tape','شريط فواصل','م ط'],
 ['waterFitting','وصلات تغذية متنوعة (تقدير عدد)','عدد'],['drainFitting','وصلات صرف متنوعة (تقدير عدد)','عدد'],['valve','محابس / مخارج حسب جدول الأجهزة','عدد'],['waterproof','خامة عزل حسب النظام المعتمد','كجم'],['waterproofLabor','مصنعية عزل','م²'],
 ['boxes','علب كهرباء','عدد'],['conduit','مواسير / خراطيم كهرباء (بدون تحديد قطر)','م ط'],['cable','أسلاك وكابلات (دون تحديد قطاع)','م ط'],['switchFinish','مفاتيح وبرايز حسب الماركة والسلسلة','عدد'],['light','وحدات إنارة وفق التصميم','عدد'],['lightLabor','مصنعية تركيب وحدات إنارة','عدد'],
 ['sanitary','أداة صحية حسب المواصفة','عدد'],['sanitaryLabor','تركيب أداة صحية','عدد'],['clad','خامات التجاليد','م²'],['cladLabor','مصنعية التجاليد','م²'],['panel','خامة بانوهات / قطاعات','م ط'],['panelLabor','مصنعية البانوهات','م ط'],
 ['hdf','ألواح HDF','م²'],['hdfUnderlay','طبقة عزل أسفل HDF','م²'],['hdfTrim','فواصل وقطاعات نهاية HDF','م ط'],['hdfLabor','مصنعية تركيب HDF','م²'],['wallPorcelain','بورسلين حوائط','م²'],['wallPorcelainLabor','مصنعية بورسلين حوائط','م²'],['woodFloor','أرضية خشب / بديل','م²'],['woodFloorLabor','مصنعية أرضية خشب','م²'],['coveMaterial','خامة تشكيلات / بيت نور','م ط'],['acMaterial','خامات تأسيس تكييف حسب المواصفة','م ط'],['acLabor','مصنعية تأسيس التكييف','م ط'],['acUnit','جهاز تكييف حسب السعة','عدد'],['acUnitLabor','تركيب جهاز تكييف','عدد'],
 ['door','باب وحلق واكسسوارات','عدد'],['doorLabor','مصنعية تركيب باب','عدد'],['window','شبابيك وزجاج','م²'],['windowLabor','مصنعية شبابيك','م²'],['fixture','أثاث وإكسسوارات حسب القطعة','عدد'],['fixtureLabor','تركيب وتجميع الأثاث','عدد'],['cleanLabor','تنظيف وتسليم','م²'],['siteLabor','عمالة تجهيز الموقع','مقطوعية'],['siteSupply','خامات حماية الموقع','مقطوعية']
])unknown(key,name,unit);
export const factorBook={
 openingPct:['نسبة خصم فتحات الحوائط عند غياب قياسها (%)',12,0,90],plasterCm:['سمك محارة الحوائط المقدر (سم)',2,0,10],ceilingCm:['سمك محارة السقف المقدر (سم)',1.5,0,10],screedCm:['سمك مونة التسوية المقدر (سم)',3,0,20],
 dryFactor:['معامل حجم جاف للمونة (تقدير ميزانية)',1.33,1,2],mixSand:['أجزاء الرمل لكل جزء أسمنت — ميزانية فقط',4,1,10],mortarWaste:['هالك المونة (%)',10,0,100],
 tileWaste:['هالك البلاط (%)',10,0,100],adhesiveKg:['لاصق / كجم لكل م² سيراميك',3,0,20],porcelainKg:['لاصق / كجم لكل م² بورسلين',4.5,0,25],groutKg:['روبة / كجم لكل م²',.35,0,5],wetTileHeight:['ارتفاع كسوة الحوائط المفترض للأماكن الرطبة (م)',2.4,0,8],
 paintCoats:['أوجه دهان نهائية (تقدير)',2,1,5],paintCoverage:['تغطية لتر دهان م²/وجه',10,1,40],primerCoverage:['تغطية لتر أساس م²',10,1,40],puttyKg:['معجون كجم/م²',1.5,0,10],
 traditionalKg:['استهلاك جبس بلدي كجم/م² (تقدير ميزانية)',8,0,30],gypsumWaste:['هالك الجبس بورد (%)',10,0,100],gypsumMetal:['مجموع قطاعات/م² (موازنة خامات وليست تصميم تعليق)',3,0,20],gypsumJoint:['معجون فواصل كجم/م²',.35,0,10],gypsumTape:['شريط فواصل م ط/م²',1.4,0,20],
 waterM:['متر تغذية تقديري لكل نقطة مياه دون قطر',2.5,0,30],drainM:['متر صرف تقديري لكل نقطة صرف دون قطر',2,0,30],waterFittings:['متوسط وصلات لكل نقطة مياه (عدد)',3,0,20],drainFittings:['متوسط وصلات لكل نقطة صرف (عدد)',2,0,20],mepWaste:['هالك مسارات وخامات (%)',10,0,50],
 conduitM:['متوسط طول مواسير لكل نقطة كهرباء (تقدير)',4,0,50],cableM:['متوسط مجموع أطوال الموصلات لكل نقطة (تقدير لا يحدد قطاعاً)',12,0,100],
 waterproofKg:['خامة عزل كجم/م² حسب النظام (تقدير)',2,0,20],waterproofUp:['ارتفاع وزرة العزل المفترض (م)',.2,0,2],cladWaste:['هالك ألواح التجاليد (%)',10,0,100],skirtDeduct:['خصم أبواب مفترض من الوزرات (م لكل فراغ)',.9,0,10]
};
const norm=x=>String(x??'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065f]/g,'').trim();
const mul=(a,b)=>a===null||b===null?null:a*b;
const F=(draft,k)=>{const v=num(draft.estimateFactors?.[k]);const [,d,min,max]=factorBook[k];return v===null?d:Math.min(max,Math.max(min,v));};
export function estimateParameters(draft){return Object.fromEntries(Object.keys(factorBook).map(k=>[k,F(draft,k)]));}
const bounds=(v,low,high)=>Math.min(high,Math.max(low,v));
const withWaste=(v,p)=>mul(v,1+p/100);
const val=(draft,key)=>{const n=num(draft.estimateRates?.[key]);return Object.hasOwn(draft.estimateRates||{},key)?n:priceBook[key]?.rate??null;};
function guessRoom(r){const name=norm(r.name);return /حمام|bath|toilet|wc/.test(name)?'bath':/مطبخ|kitchen/.test(name)?'kitchen':/نوم|bed/.test(name)?'bed':/معيش|ريسبشن|صالون|living|reception|salon|سفر/.test(name)?'living':'other';}
const finishType=r=>/بورسلين|porcelain/.test(norm(r.floorFinish))?'porcelain':/hdf|اتش دي اف|اتش دى اف/.test(norm(r.floorFinish))?'hdf':/باركيه|خشب|wood|parquet|laminate/.test(norm(r.floorFinish))?'wood':'ceramic';
const ceilingType=r=>/جبس بلدي|traditional gypsum/.test(norm(r.ceilingFinish))?'traditional':/جبس|gypsum|جبسمبورد|جبسوم|plasterboard/.test(norm(r.ceilingFinish))?'gypsum':'plaster';
export function routeLength(route,calibration){if(!route?.points||route.points.length<2)return null;const ps=route.points.map(p=>markerPosition(p,calibration));if(ps.some(p=>!p))return null;return round(ps.slice(1).reduce((a,p,i)=>a+Math.hypot(p.x-ps[i].x,p.y-ps[i].y)/1000,0));}
function traced(draft,name,type){const routes=(draft.routes||[]).filter(r=>norm(r.room)===norm(name)&&r.type===type);if(!routes.length)return null;const lengths=routes.map(r=>routeLength(r,draft.calibrations?.[r.sourceId]));if(lengths.some(x=>x===null))return null;return lengths.reduce((a,x)=>a+x,0);}
export function deriveEstimate(draft){
 const factor=estimateParameters(draft),out=[],manual=draft.estimateEdits||{};
 const line=(r,code,trade,bucket,key,qty,basis,quality='تقديري',name=null,unit=null)=>{
  const id=r.id+'-'+code,edit=manual[id]||{},spec=bucket==='خامات'?materialSpec(draft,r,key,code):{},pricing=materialRate(draft,key,spec,priceBook[key]),manualRate=Object.hasOwn(edit,'rate')&&(!edit.rateSpec||edit.rateSpec===specPriceKey(key,spec)),rate=manualRate?num(edit.rate):pricing.rate,q=Object.hasOwn(edit,'qty')?num(edit.qty):qty,excluded=edit.excluded===true;
  out.push({id,roomId:r.id,room:r.name||'عام المشروع',trade,bucket,key,name:edit.name||[name||priceBook[key]?.name||code,spec.brand,spec.type].filter(Boolean).join(' · '),specKey:specPriceKey(key,spec),brand:spec.brand||'',unit:unit||priceBook[key]?.unit||'تحدد',qty:q===null?null:round(q),rate,amount:excluded||q===null||rate===null?null:Math.round(round(q)*rate*100)/100,excluded,basis:edit.basis||basis,quality:Object.hasOwn(edit,'qty')?'كمية مدخلة':quality,source:edit.source||(manualRate?'سعر مدخل من المكتب':pricing.source),priceStatus:!manualRate&&pricing.generic?'مرجع عام وليس سعر الشركة':'',date:priceBook[key]?.date||''});
 };
 const per=(r,code,trade,key,q,basis,quality)=>line(r,code,trade,'خامات',key,q,basis,quality);
 const labor=(r,code,trade,key,q,basis,quality)=>line(r,code,trade,'مصنعية',key,q,basis,quality);
 const mortar=(r,code,trade,area,cm)=>{
  const vol=area===null?null:area*cm/100*factor.dryFactor*(1+factor.mortarWaste/100);
  const basis='المساحة × '+cm+' سم × '+factor.dryFactor+' × هالك '+factor.mortarWaste+'%؛ معامل مونة تقديري 1:'+factor.mixSand;
  // 1440 kg/m³ is a budgeting conversion for bulk cement; not a mix specification.
  per(r,code+'-cement',trade,'cement',vol===null?null:vol/(1+factor.mixSand)*1440/50,basis+'؛ أسمنت /50 كجم');
  per(r,code+'-sand',trade,'sand',vol===null?null:vol*factor.mixSand/(1+factor.mixSand),basis+'؛ حصة الرمل');
 };
 const roomInputs=draft.estimateRooms||{};
 for(const r of draft.rooms){
  const g=geometry(r,draft.height),cfg=roomInputs[r.id]||{},kind=guessRoom(r),wet=['bath','kitchen'].includes(kind),get=(k,def)=>Object.hasOwn(cfg,k)?num(cfg[k]):def;
  const area=g.area,wall=g.gross===null?null:g.openings===null?g.gross*(1-factor.openingPct/100):g.walls,wallBasis=g.openings===null?'محيط × ارتفاع الخرسانة − خصم فتحات تقديري '+factor.openingPct+'%':'محيط × ارتفاع الخرسانة − مساحة الفتحات المدخلة';
  const choice=materialForRoom(draft,r),floor=choice.floorType&&choice.floorType!=='design'?choice.floorType:finishType(r),wallPorcelain=choice.wallType==='porcelain',ceiling=cfg.ceilingType||ceilingType(r);
  const tileWall=get('wallTileArea',wet&&choice.wallType!=='none'&&g.perimeter!==null&&g.H!==null?Math.min(wall??Infinity,g.perimeter*Math.min(g.H,factor.wetTileHeight)*(1-factor.openingPct/100)):0);
  const detail=draft.detailConfigs?.[r.id]||{},detailArea=num(detail.wallW)!==null&&num(detail.wallH)!==null?Number(detail.wallW)*Number(detail.wallH):null;
  const fq=frontQuantities(draft.shopFrontRecords||[],r.id);
  const clad=get('cladArea',fq.clad!==undefined?fq.clad:/تجاليد|تجليد|خشب|clad|panel/.test(norm(r.wallFinish))?detailArea:0),panel=get('panelLength',fq.panel!==undefined?fq.panel:/بانوه|بانوهات|mould/.test(norm(r.wallFinish))?null:0);
  const rawPaint=wall===null||tileWall===null||clad===null?null:Math.max(0,wall-tileWall-clad),paintArea=get('paintArea',rawPaint);
  const geomQuality=r.verified?'محسوب من أبعاد مراجعة':'أبعاد غير مراجعة';
  const doPlaster=cfg.plaster===true||(cfg.plaster!==false&&!['محارة','نصف تشطيب'].includes(draft.construction));
  if(doPlaster&&wallPlasterAllowed(draft,r)){
   mortar(r,'plasterWalls','محارة الحوائط',wall,factor.plasterCm);labor(r,'plasterWalls-labor','محارة الحوائط','plasterLabor',wall,wallBasis,g.openings===null?'خصم فتحات تقديري':geomQuality);
   per(r,'plaster-mesh','محارة الحوائط','mesh',get('meshArea',null),'شبك الفواصل حسب المعاينة');
  }
  if(doPlaster&&(ceiling==='plaster'||cfg.rawCeiling===true)){mortar(r,'plasterCeiling','محارة السقف',area,factor.ceilingCm);labor(r,'plasterCeiling-labor','محارة السقف','ceilingPlasterLabor',area,'مساحة مسقط السقف',geomQuality);}
  mortar(r,'screed','تأسيس الأرضيات',area,factor.screedCm);labor(r,'screed-labor','تأسيس الأرضيات','screedLabor',area,'مساحة الأرضية',geomQuality);
  if(floor==='hdf'){per(r,'floor-material','الأرضيات','hdf',withWaste(area,factor.tileWaste),'مساحة الأرضية × الهالك');per(r,'floor-underlay','الأرضيات','hdfUnderlay',area,'مساحة طبقة العزل أسفل HDF');per(r,'floor-trim','الأرضيات','hdfTrim',get('floorTrimLength',null),'أطوال فواصل الانتقال المراجعة');labor(r,'floor-labor','الأرضيات','hdfLabor',area,'مساحة التركيب',geomQuality);}
  else if(floor==='wood'){per(r,'floor-material','الأرضيات','woodFloor',withWaste(area,factor.tileWaste),'مساحة الأرضية × الهالك');labor(r,'floor-labor','الأرضيات','woodFloorLabor',area,'مساحة الأرضية',geomQuality);}
  else{
   const porcelain=floor==='porcelain';
   per(r,'floor-material','الأرضيات',porcelain?'porcelain':'ceramic',withWaste(area,factor.tileWaste),'مساحة الأرضية × (1 + '+factor.tileWaste+'% هالك)');
   per(r,'floor-adhesive','الأرضيات',porcelain?'porcelainAdhesive':'adhesive',mul(area,porcelain?factor.porcelainKg:factor.adhesiveKg),'المساحة × استهلاك اللاصق كجم/م²');
   per(r,'floor-grout','الأرضيات','grout',mul(area,factor.groutKg),'المساحة × استهلاك الروبة');
   labor(r,'floor-labor','الأرضيات',porcelain?'porcelainLabor':'tileLabor',area,'مساحة التركيب الصافية',geomQuality);
  }
  if(tileWall===null||tileWall>0){per(r,'wall-tile','كسوة الحوائط',wallPorcelain?'wallPorcelain':'wallCeramic',withWaste(tileWall,factor.tileWaste),'مساحة الكسوة المدخلة أو فرضية المنطقة الرطبة × الهالك');per(r,'wall-adhesive','كسوة الحوائط',wallPorcelain?'porcelainAdhesive':'adhesive',mul(tileWall,wallPorcelain?factor.porcelainKg:factor.adhesiveKg),'مساحة الكسوة × استهلاك اللاصق');per(r,'wall-grout','كسوة الحوائط','grout',mul(tileWall,factor.groutKg),'مساحة الكسوة × استهلاك الروبة');labor(r,'wall-tile-labor','كسوة الحوائط',wallPorcelain?'wallPorcelainLabor':'wallTileLabor',tileWall,'مساحة الكسوة', 'تقديرية أو مدخلة');}
  const skirting=get('skirtingLength',wet?0:g.perimeter===null?null:Math.max(0,g.perimeter-factor.skirtDeduct));
  if(skirting===null||skirting>0){per(r,'skirt','الوزرات','skirting',withWaste(skirting,factor.tileWaste),'المحيط − خصم أبواب مفترض؛ أو مدخل');labor(r,'skirt-labor','الوزرات','skirtingLabor',skirting,'طول الوزرة الصافي');}
  const paint=(code,trade,q,why)=>{if(q===0)return;per(r,code+'-primer',trade,'primer',q===null?null:q/factor.primerCoverage,why+' ÷ تغطية الأساس');per(r,code+'-putty',trade,'putty',mul(q,factor.puttyKg),why+' × استهلاك المعجون');per(r,code+'-paint',trade,'paint',q===null?null:q*factor.paintCoats/factor.paintCoverage,why+' × الأوجه ÷ التغطية');labor(r,code+'-labor',trade,'paintLabor',q,why);};
  paint('wallPaint','دهانات الحوائط',paintArea,'صافي الحوائط بعد الكسوة والتجاليد');
  paint('ceilPaint','دهانات الأسقف',get('ceilingPaintArea',area),'مساحة السقف المخصصة للدهان');
  if(ceiling==='traditional'){const ga=get('gypsumArea',area);per(r,'traditional-gypsum','جبس بلدي','traditionalGypsum',mul(ga,factor.traditionalKg),'مساحة الجبس × استهلاك تقديري قابل للتعديل حسب نظام التنفيذ');labor(r,'traditional-gypsum-labor','جبس بلدي','traditionalLabor',ga,'مساحة الجبس حسب التصميم');const cove=get('coveLength',null);per(r,'cove-material','جبس وبيت نور','coveMaterial',cove,'أطوال الكرانيش/الأشكال');labor(r,'cove-labor','جبس وبيت نور','coveLabor',cove,'طول التشكيلات');}
  if(ceiling==='gypsum'){
   const ga=get('gypsumArea',area);per(r,'gypsum-board','جبس بورد',wet?'gypsumWet':'gypsum',ga===null?null:withWaste(ga,factor.gypsumWaste)/2.88,'مساحة السقف والجوانب × الهالك ÷ 2.88 م²/لوح (تجميع قبل التقريب للشراء)');
   per(r,'gypsum-metal','جبس بورد','metal',mul(ga,factor.gypsumMetal),'معدل موازنة قطاعات/م²؛ نظام التعليق حسب المخطط');
   per(r,'gypsum-fix','جبس بورد','gypsumFix',ga,'موازنة ملحقات لكل م²');per(r,'gypsum-joint','جبس بورد','joint',mul(ga,factor.gypsumJoint),'مساحة × استهلاك معجون الفواصل');per(r,'gypsum-tape','جبس بورد','tape',mul(ga,factor.gypsumTape),'مساحة × معدل الشريط');
   labor(r,'gypsum-labor','جبس بورد','gypsumLabor',ga,'مساحة ألواح السقف والجوانب','تقديري');
   const cove=get('coveLength',null);per(r,'cove-material','جبس وبيت نور','coveMaterial',cove,'طول التشكيلات وفق رسومات التفاصيل');labor(r,'cove-labor','جبس وبيت نور','coveLabor',cove,'طول التشكيلات');
  }
  if(wet||cfg.waterproof===true){const wa=get('waterproofArea',area===null||g.perimeter===null?null:area+g.perimeter*factor.waterproofUp);per(r,'wp-material','العزل','waterproof',mul(wa,factor.waterproofKg),'مساحة الأرضية + ارتفاع الوزرة × المحيط؛ معامل النظام قابل للتعديل');labor(r,'wp-labor','العزل','waterproofLabor',wa,'مساحة العزل المقدرة');}
  const markerCount=(disc,codes)=>(draft.markers||[]).filter(m=>norm(m.room)===norm(r.name)&&m.discipline===disc&&codes.includes(m.symbol)).length;
  const hasPL=Object.values(draft.mepPlans||{}).some(p=>p.PL?.zones?.some(z=>norm(z.name)===norm(r.name)));
  const hasEL=Object.values(draft.mepPlans||{}).some(p=>p.EL?.zones?.some(z=>norm(z.name)===norm(r.name)));
  const water=get('waterPoints',wet?hasPL?(markerCount('PL',[0,1])||null):draft.workflowVersion?null:markerCount('PL',[0,1])||(kind==='bath'?4:3):0),drain=get('drainPoints',wet?hasPL?(markerCount('PL',[2,7])||null):draft.workflowVersion?null:markerCount('PL',[2,7])||(kind==='bath'?3:2):0);
  if(water===null||drain===null||water>0||drain>0){const measuredWater=traced(draft,r.name,'water'),measuredDrain=traced(draft,r.name,'drain'),waterLen=withWaste(measuredWater??mul(water,factor.waterM),factor.mepWaste),drainLen=withWaste(measuredDrain??mul(drain,factor.drainM),factor.mepWaste);
   per(r,'water-pipe','تأسيس السباكة','waterPipe',waterLen,measuredWater!==null?'طول المسار الأفقي المرسوم والمعاير × الهالك؛ أضف الأطوال الرأسية':'نقاط المياه × متوسط طول النقطة × الهالك؛ دون تحديد قطر');
   per(r,'drain-pipe','تأسيس السباكة','drainPipe',drainLen,measuredDrain!==null?'طول المسار الأفقي المرسوم والمعاير × الهالك؛ أضف الأطوال الرأسية':'نقاط الصرف × متوسط طول النقطة × الهالك؛ دون تحديد قطر');
   per(r,'water-fittings','تأسيس السباكة','waterFitting',mul(water,factor.waterFittings),'نقاط المياه × متوسط الوصلات');per(r,'drain-fittings','تأسيس السباكة','drainFitting',mul(drain,factor.drainFittings),'نقاط الصرف × متوسط الوصلات');per(r,'valves','تأسيس السباكة','valve',water,'موازنة محابس ومخارج حسب النقاط');
   labor(r,'plumbing-labor','تأسيس السباكة','plumbingLabor',water===null||drain===null?null:water+drain,'مجموع نقاط مياه وصرف — تعريف النقطة يحتاج اتفاق المقاول');
   const sanitary=get('sanitaryCount',hasPL?(markerCount('PL',[3,4,5])||null):draft.workflowVersion?null:kind==='bath'?3:kind==='kitchen'?1:null);per(r,'sanitary','تشطيب السباكة','sanitary',sanitary,'عدد أدوات صحيّة مبدئي حسب نوع الفراغ؛ يراجع المخطط');labor(r,'sanitary-labor','تشطيب السباكة','sanitaryLabor',sanitary,'عدد الأجهزة');
  }
  const visible=visibleLighting(draft,r.name),wallPoints=markerCount('EL',[0,1,2,3,4]),spot=visible?Math.max(visible.spot,markerCount('RCP',[1])):null,pendant=visible?Math.max(visible.pendant,markerCount('RCP',[3])):null,led=visible?Math.max(visible.led,markerCount('RCP',[2])):null,wallLight=visible?.wall??null,visibleTotal=visible?spot+pendant+led+wallLight:null,lightBasis=visible?'الرندر: سبوت '+visible.spot+'، معلق '+visible.pendant+'، LED '+visible.led+'، جداري '+visible.wall+'؛ أعلى عدد ظاهر بين الزوايا لكل نوع، دون جمع المكرر؛ مقارنة برموز البلان، حد أدنى يحتاج مراجعة':'عدد وحدات إنارة تقديري أو من الرموز';
  const lights=get('lightCount',visibleTotal??(hasEL?markerCount('RCP',[1,2,3]):draft.workflowVersion?null:markerCount('RCP',[1,3])||null));
  const electric=get('electricPoints',hasEL?(wallPoints+(lights??0)||null):draft.workflowVersion?null:wallPoints+(lights??0)||({bath:3,kitchen:8,bed:6,living:10,other:4})[kind]);
  const sockets=get('switchSocketCount',hasEL?markerCount('EL',[0,1,2,3]):draft.workflowVersion?null:markerCount('EL',[0,1,2,3])||Math.max(1,Math.floor((electric??0)*.65)));
  const conduitLen=traced(draft,r.name,'conduit');
  per(r,'boxes','تأسيس الكهرباء','boxes',sockets,'عدد علب المفاتيح والبرايز تقديري أو من الرموز');
  per(r,'conduit','تأسيس الكهرباء','conduit',withWaste(conduitLen??mul(electric,factor.conduitM),factor.mepWaste),conduitLen===null?'النقاط × متوسط طول الماسورة × الهالك':'طول أفقي مرسوم ومعاير + هالك؛ الأطوال الرأسية تحتاج إدخال');
  per(r,'cable','تأسيس الكهرباء','cable',withWaste(mul(electric,factor.cableM),factor.mepWaste),'موازنة إجمالي أطوال الموصلات؛ المقاطع والدوائر من مهندس الكهرباء');
  labor(r,'el-labor','تأسيس الكهرباء','electricalLabor',electric,'نقاط العلب والإنارة دون تكرار؛ '+lightBasis);
  per(r,'switches','تشطيب الكهرباء','switchFinish',sockets,'عدد المفاتيح والبرايز؛ '+[draft.electrical?.brand,draft.electrical?.series,draft.electrical?.color].filter(Boolean).join(' / '));
  per(r,'lights','تشطيب الكهرباء','light',lights,lightBasis);labor(r,'lights-labor','تشطيب الكهرباء','lightLabor',lights,'تركيب وحدات الإنارة إن لم يشمله سعر النقطة');
  if(clad===null||clad>0){per(r,'clad-material','التجاليد','clad',withWaste(clad,factor.cladWaste),'مساحة التجليد من الواجهات المرئية (تقديري) أو الإدخال × الهالك');labor(r,'clad-labor','التجاليد','cladLabor',clad,'مساحة التجليد الصافية');}
  if(panel===null||panel>0){per(r,'panel-material','البانوهات','panel',withWaste(panel,factor.cladWaste),'مجموع محيط إطارات البانوهات من الواجهات المرئية (تقديري) أو الإدخال × الهالك');labor(r,'panel-labor','البانوهات','panelLabor',panel,'طول القطاعات الصافي');}
  const ac=get('acCount',/نوم|bed|معيش|ريسبشن|living/.test(norm(r.name))?1:0);
  if(ac===null||ac>0){const path=get('acLength',traced(draft,r.name,'hvac'));per(r,'ac-pipe','تأسيس التكييف','acMaterial',path,'طول المسار من الرسم أو المدخل؛ السعة والمقاسات تحدد لاحقاً');labor(r,'ac-labor','تأسيس التكييف','acLabor',path,'طول المسار');per(r,'ac-unit','تشطيب التكييف','acUnit',ac,'عدد أجهزة تخطيطي');labor(r,'ac-install','تشطيب التكييف','acUnitLabor',ac,'عدد الأجهزة');}
  for(const [code,trade,key,lab,q,why] of [['door','النجارة','door','doorLabor',get('doorCount',1),'عدد أبواب مفترض لكل فراغ، راجع جدول الأبواب'],['window','الألوميتال والزجاج','window','windowLabor',get('windowArea',null),'مساحة فتحات الشبابيك المدخلة'],['furniture','الأثاث والتجهيزات','fixture','fixtureLabor',get('furnitureCount',null),'عدد القطع حسب جدول الفرش']]){
   if(q===0)continue;per(r,code+'-mat',trade,key,q,why);labor(r,code+'-labor',trade,lab,q,why);
  }
  labor(r,'clean','التنظيف والتسليم','cleanLabor',area,'مساحة الفراغ',geomQuality);
 }
 const project={id:'estimated-project',name:'عام المشروع'};
 per(project,'site-mat','تجهيز الموقع','siteSupply',1,'مقطوعية تقديرية؛ سعر حسب المعاينة');
 labor(project,'site-labor','تجهيز الموقع','siteLabor',1,'مقطوعية تقديرية؛ سعر حسب المعاينة');
 // Include all remaining work explicitly as pending scope, without duplicating estimated recipe costs.
 for(const row of packageRows(draft)){
  if(row.excluded)continue;
  const related=row.id.startsWith('project-')||row.id.startsWith('obs-')||(draft.extras||[]).some(x=>x.id===row.id);
  if(!related)continue;
  if(row.id==='project-site'||row.id==='project-clean'||row.id==='project-ceilingPlaster')continue;
  const id='scope-'+row.id,edit=manual[id]||{};
  const qty=Object.hasOwn(edit,'qty')?num(edit.qty):row.qty,rate=Object.hasOwn(edit,'rate')?num(edit.rate):null,excluded=edit.excluded===true;
  out.push({id,room:row.room,trade:row.trade,bucket:'بند تكميلي',key:id,name:edit.name||row.description,unit:row.unit,qty,rate,amount:excluded||qty===null||rate===null?null:Math.round(qty*rate*100)/100,excluded,basis:edit.basis||row.formula+'؛ استبعد المتداخل مع التحليل التفصيلي',quality:'مطلوب مراجعة النطاق',source:edit.source||row.source||'مصدر مطلوب',date:''});
 }
 return out;
}
export const roomEstimateFields=[['wallTileArea','مساحة كسوة الحوائط (م²)'],['paintArea','مساحة دهان الحوائط (م²)'],['cladArea','مساحة التجاليد (م²)'],['panelLength','أطوال البانوهات (م ط)'],['ceilingPaintArea','مساحة دهان السقف (م²)'],['gypsumArea','مساحة الجبس والجوانب (م²)'],['coveLength','طول بيت النور / الأشكال (م)'],['skirtingLength','طول الوزرات (م)'],['meshArea','مساحة الشبك (م²)'],['waterproofArea','مساحة العزل (م²)'],['waterPoints','نقاط المياه'],['drainPoints','نقاط الصرف'],['sanitaryCount','عدد الأدوات الصحية'],['electricPoints','نقاط الكهرباء'],['switchSocketCount','المفاتيح والبرايز'],['lightCount','وحدات الإنارة'],['acCount','عدد التكييفات'],['acLength','مسار التكييف (م)'],['doorCount','عدد الأبواب'],['windowArea','مساحة الشبابيك (م²)'],['furnitureCount','عدد قطع الأثاث']];
export function estimateSummary(rows){return {known:rows.reduce((a,r)=>a+(r.amount??0),0),materials:rows.filter(r=>r.bucket==='خامات').reduce((a,r)=>a+(r.amount??0),0),labor:rows.filter(r=>r.bucket==='مصنعية').reduce((a,r)=>a+(r.amount??0),0),missing:rows.filter(r=>!r.excluded&&(r.qty===null||r.rate===null)).length};}
