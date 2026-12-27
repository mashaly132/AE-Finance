export const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const positive=v=>{const n=num(v);return n>0?n:null;};
export const round=n=>Math.round(n*1000)/1000;
export const uid=()=>globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
export const newRoom=()=>({id:uid(),name:'',shape:'rectangle',length:'',width:'',area:'',perimeter:'',openings:'',floorBuild:'',ceilingDrop:'',floorFinish:'',wallFinish:'',ceilingFinish:'',source:'',verified:false});
export const newItem=()=>({id:uid(),room:'',trade:'تأسيس كهرباء',description:'',unit:'عدد',qty:'',price:'',formula:'',source:'',verified:false});
export const trades=['أعمال مباني وتكسير','تأسيس سباكة','تأسيس كهرباء','تأسيس تكييفات','عزل','محارة','أرضيات','حوائط ودهانات','أسقف وجبس','وزرات','نجارة وأبواب','ألوميتال وزجاج','تشطيب كهرباء','تشطيب سباكة','تشطيب تكييفات','أثاث وتجاليد وديكورات','تنظيف وتسليم'];
export function geometry(room,height){
 const L=positive(room.length),W=positive(room.width),H=positive(height);
 const rectangle=room.shape==='rectangle'&&L&&W;
 const area=rectangle?L*W:room.shape==='irregular'?positive(room.area):null;
 const perimeter=rectangle?2*(L+W):room.shape==='irregular'?positive(room.perimeter):null;
 const openings=num(room.openings),floor=num(room.floorBuild),drop=num(room.ceilingDrop);
 const clear=H!==null&&floor!==null&&drop!==null&&H>floor+drop?H-floor-drop:null;
 const gross=perimeter!==null&&H!==null?perimeter*H:null;
 const walls=gross!==null&&openings!==null&&openings<=gross?gross-openings:null;
 return {L,W,H,rectangle:!!rectangle,area,perimeter,openings,clear,walls,gross};
}
export function buildBOQ(rooms,height,extras,prices){
 const output=[];
 const add=(r,code,trade,description,unit,qty,formula)=>{const id=r.id+'-'+code;output.push({id,room:r.name||'فراغ بدون اسم',trade,description,unit,qty:qty===null?null:round(qty),formula,price:num(prices[id]),source:r.source,verified:!!r.verified&&qty!==null});};
 for(const r of rooms){const g=geometry(r,height),{area,perimeter,H,walls,L,W,openings}=g;
  const areaFormula=g.rectangle?L+' × '+W:'المساحة المدخلة من البلان';
  add(r,'floor','أرضيات',r.floorFinish||'مساحة الأرضية — نوع التشطيب يحتاج تحديد','م²',area,areaFormula);
  add(r,'screed','أرضيات','مساحة طبقات تأسيس الأرضية (حسب المواصفة)','م²',area,areaFormula);
  add(r,'plaster','محارة','صافي مساحة حوائط حتى الخرسانة قبل تحديد نظام المحارة','م²',walls,perimeter!==null&&H!==null&&openings!==null?`${perimeter} × ${H} − ${openings}`:'محيط × ارتفاع الخرسانة − الفتحات');
  add(r,'wall','حوائط ودهانات',r.wallFinish||'مساحة الحوائط المرجعية — يلزم تأكيد ارتفاع الكسوة الفعلي','م²',null,'تحديد ارتفاع كل تشطيب وخصم الفتحات؛ المحارة ليست كمية التشطيب النهائي');
  add(r,'ceiling','أسقف وجبس',r.ceilingFinish||'مساحة مسقط السقف — يلزم تحديد النظام','م²',area,areaFormula);
  add(r,'skirting','وزرات','محيط مرجعي للوزرات (الخصومات تحتاج قياس)','م ط',null,'المحيط − عروض الأبواب والأجزاء غير المطلوبة');
 }
 for(const r of extras){output.push({...r,qty:num(r.qty),price:num(r.price),verified:!!r.verified&&num(r.qty)!==null});}
 return output.map(r=>({...r,total:r.qty!==null&&r.price!==null?Math.round(r.qty*r.price*100)/100:null}));
}
export function makeDxf(rooms,height){
 // DXF R2000, model space in millimetres. Only reviewed rectangular geometry.
 const pairs=[];const p=(a,b)=>pairs.push(String(a),String(b));
 p(0,'SECTION');p(2,'HEADER');p(9,'$ACADVER');p(1,'AC1015');p(9,'$INSUNITS');p(70,4);p(0,'ENDSEC');p(0,'SECTION');p(2,'ENTITIES');
 const line=(layer,x1,y1,x2,y2)=>{p(0,'LINE');p(8,layer);p(10,x1);p(20,y1);p(30,0);p(11,x2);p(21,y2);p(31,0);};
 const label=(x,y,t)=>{p(0,'TEXT');p(8,'ANNOTATION');p(10,x);p(20,y);p(30,0);p(40,150);p(1,t);};
 const box=(layer,x,y,w,h)=>{line(layer,x,y,x+w,y);line(layer,x+w,y,x+w,y+h);line(layer,x+w,y+h,x,y+h);line(layer,x,y+h,x,y);};
 let offset=0,index=0;
 for(const r of rooms){const g=geometry(r,height);if(!r.verified||!g.rectangle||!g.H)continue;
  const L=round(g.L*1000),W=round(g.W*1000),H=round(g.H*1000);index++;
  box('ROOM_PLAN',offset,0,L,W);label(offset, W+400,'ROOM '+index+' PLAN '+L+' x '+W+' mm');
  line('DIMENSIONS',offset,-250,offset+L,-250);label(offset,-500,''+L);
  line('DIMENSIONS',offset-250,0,offset-250,W);label(offset-700,W/2,''+W);
  box('RAW_ELEVATION',offset,W+1100,L,H);label(offset,W+H+1450,'ELEVATION A - RAW '+H+' mm');
  box('RAW_ELEVATION',offset,W+H+2100,W,H);label(offset,W+2*H+2450,'ELEVATION B - RAW '+H+' mm');
  offset+=Math.max(L,W)+2500;
 }
 p(0,'ENDSEC');p(0,'EOF');return pairs.join('\r\n')+'\r\n';
}
