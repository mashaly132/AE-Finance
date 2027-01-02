import {visibleLighting} from './takeoff-services.js';
import {estimateSummary,priceBook,factorBook,estimateParameters} from './takeoff-estimate.js';
// ExcelJS is already used by AE Finance. Separate sheets preserve editable quantities and rates.
export async function estimateWorkbook(draft,rows){
 const mod=await import('exceljs');const ExcelJS=mod.default||mod;
 const wb=new ExcelJS.Workbook();wb.creator='AE Designs';wb.created=new Date();
 const roomSummary=wb.addWorksheet('ملخص الفراغات',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const details=wb.addWorksheet('تفصيل المقايسة',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const summary=wb.addWorksheet('ملخص البنود',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const material=wb.addWorksheet('تجميع الخامات',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const labor=wb.addWorksheet('تجميع المصنعيات',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const lighting=wb.addWorksheet('حصر الإنارة 3D',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const assumptions=wb.addWorksheet('افتراضات وأسعار',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]});
 const headers=(ws,values,widths)=>{ws.addRow(values);ws.columns.forEach((c,i)=>c.width=widths[i]||18);ws.getRow(1).height=26;ws.getRow(1).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF203B48'}};c.font={bold:true,color:{argb:'FFFFFFFF'}};c.alignment={horizontal:'center',vertical:'middle'};});};
 headers(details,['الكود','الفراغ','البند','التصنيف','الخامة أو العمل','الوحدة','الكمية','سعر الوحدة ج.م','الإجمالي ج.م','المعادلة / طريقة القياس','الحالة','مصدر السعر','تاريخ السعر','استبعاد'],[15,22,22,15,45,12,14,16,17,65,25,65,18,12]);
 const groups=new Map();for(const r of rows){const key=r.roomId||r.room;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const sourceRows=[...groups.values()].flat().map((r,i)=>({...r,serial:i+1}));
 sourceRows.forEach((r,i)=>{
  const n=i+2;const row=details.addRow([r.serial,r.room,r.trade,r.bucket,r.name,r.unit,r.qty,r.rate,{formula:'IF(OR(G'+n+'="",H'+n+'="",N'+n+'="نعم"),"",ROUND(G'+n+'*H'+n+',2))',result:r.amount??undefined},r.basis,r.quality,[r.source,r.priceStatus].filter(Boolean).join(' | '),r.date,r.excluded?'نعم':'لا']);
  row.getCell(7).numFmt='#,##0.000';row.getCell(8).numFmt='#,##0.00';row.getCell(9).numFmt='#,##0.00';
  for(const idx of [7,8,14])row.getCell(idx).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF3DA'}};
  row.alignment={vertical:'top',wrapText:true};row.height=44;
 });
 headers(roomSummary,['الفراغ','خامات','مصنعية','إجمالي محسوب','بنود غير مستكملة وقت التصدير'],[30,20,20,23,32]);
 let start=2;for(const rs of groups.values()){
  const end=start+rs.length-1,n=roomSummary.rowCount+1,q="'تفصيل المقايسة'!";
  if(end>start)details.mergeCells('B'+start+':B'+end);
  details.getCell('B'+start).alignment={vertical:'middle',horizontal:'center',wrapText:true};
  const sum=b=>({formula:'SUMIF('+q+'D'+start+':D'+end+',"'+b+'",'+q+'I'+start+':I'+end+')',result:rs.filter(r=>r.bucket===b).reduce((a,r)=>a+(r.amount??0),0)});
  roomSummary.addRow([rs[0].room,sum('خامات'),sum('مصنعية'),{formula:'SUM('+q+'I'+start+':I'+end+')',result:rs.reduce((a,r)=>a+(r.amount??0),0)},estimateSummary(rs).missing]);
  for(let j=2;j<=4;j++)roomSummary.getRow(n).getCell(j).numFmt='#,##0.00';start=end+1;
 }
 const last=Math.max(2,rows.length+1),q="'تفصيل المقايسة'!";
 headers(summary,['البند','خامات','مصنعية','تكميلي','الإجمالي الفعلي المحسوب'],[34,20,20,20,23]);
 for(const [i,trade] of [...new Set(rows.map(r=>r.trade))].entries()){
  const n=i+2;const r=summary.addRow([trade,...['خامات','مصنعية','بند تكميلي'].map((bucket)=>({formula:'SUMIFS('+q+'$I$2:$I$'+last+','+q+'$C$2:$C$'+last+',A'+n+','+q+'$D$2:$D$'+last+',"'+bucket+'")',result:rows.filter(x=>x.trade===trade&&x.bucket===bucket).reduce((s,x)=>s+(x.amount??0),0)})),{formula:'SUM(B'+n+':D'+n+')',result:rows.filter(x=>x.trade===trade).reduce((s,x)=>s+(x.amount??0),0)}]);for(let j=2;j<=5;j++)r.getCell(j).numFmt='#,##0.00';
 }
 const totalRow=summary.rowCount+1;const totals=estimateSummary(rows);
 summary.addRow(['إجمالي جزئي (غير شامل البنود غير المسعرة)','','','',{formula:'SUM(E2:E'+(totalRow-1)+')',result:totals.known}]);summary.getRow(totalRow).font={bold:true};
 summary.addRow(['بنود غير مستكملة (عند التصدير)',totals.missing]);
 summary.addRow(['تنبيه','تقديرات للميزانية وليست مقايسة تنفيذ معتمدة. سعر الوحدة والكمية قابلة للتعديل؛ إجمالي جزئي.']);
 headers(material,['الخامة','الوحدة','إجمالي الكمية المعروفة','إجمالي التكلفة المعروفة'],[52,15,26,25]);
 const grouped=new Map();
 for(const r of rows.filter(r=>r.bucket==='خامات'&&!r.excluded)){const k=r.name+'|'+r.unit;if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);}
 for(const rs of grouped.values()){
  const n=material.rowCount+1;const quantity=rs.some(r=>r.qty!==null)?rs.reduce((s,r)=>s+(r.qty??0),0):null;
  material.addRow([rs[0].name,rs[0].unit,{formula:'SUMIFS('+q+'$G$2:$G$'+last+','+q+'$E$2:$E$'+last+',A'+n+','+q+'$F$2:$F$'+last+',B'+n+','+q+'$D$2:$D$'+last+',"خامات",'+q+'$N$2:$N$'+last+',"لا")',result:quantity??0},{formula:'SUMIFS('+q+'$I$2:$I$'+last+','+q+'$E$2:$E$'+last+',A'+n+','+q+'$F$2:$F$'+last+',B'+n+','+q+'$D$2:$D$'+last+',"خامات",'+q+'$N$2:$N$'+last+',"لا")',result:rs.reduce((s,r)=>s+(r.amount??0),0)}]);material.getRow(n).getCell(3).numFmt='#,##0.000';material.getRow(n).getCell(4).numFmt='#,##0.00';
 }
 headers(labor,['المصنعية','الوحدة','إجمالي الكمية المعروفة','إجمالي التكلفة المعروفة'],[52,15,26,25]);
 const laborGroups=new Map();
 for(const r of rows.filter(r=>r.bucket==='مصنعية'&&!r.excluded)){const k=r.name+'|'+r.unit;if(!laborGroups.has(k))laborGroups.set(k,[]);laborGroups.get(k).push(r);}
 for(const rs of laborGroups.values()){
  const n=labor.rowCount+1;
  const f=(col)=>'SUMIFS('+q+'$'+col+'$2:$'+col+'$'+last+','+q+'$E$2:$E$'+last+',A'+n+','+q+'$F$2:$F$'+last+',B'+n+','+q+'$D$2:$D$'+last+',"مصنعية",'+q+'$N$2:$N$'+last+',"لا")';
  labor.addRow([rs[0].name,rs[0].unit,{formula:f('G'),result:rs.reduce((s,r)=>s+(r.qty??0),0)},{formula:f('I'),result:rs.reduce((s,r)=>s+(r.amount??0),0)}]);labor.getRow(n).getCell(3).numFmt='#,##0.000';labor.getRow(n).getCell(4).numFmt='#,##0.00';
 }
 headers(lighting,['الفراغ','سبوتات ظاهرة','وحدات معلقة','شرائط LED ظاهرة','إنارة جدارية','الإجمالي الظاهر الأدنى','المرجع'],[30,18,18,21,18,24,65]);
 for(const r of draft.rooms||[]){const v=visibleLighting(draft,r.name);lighting.addRow([r.name,v?.spot??null,v?.pendant??null,v?.led??null,v?.wall??null,v?Object.values(v).reduce((a,b)=>a+b,0):null,v?'أكبر عدد مرئي لكل نوع عبر الزوايا؛ ليس حصر الأجزاء المخفية':'لا يوجد تحليل مرئي مرتبط بهذا الفراغ']);}
 headers(assumptions,['نوع','البيان','القيمة / السعر','الوحدة','مرجع','تاريخ / ملاحظة'],[15,57,17,14,65,35]);
 const factors=estimateParameters(draft);
 for(const [k,f] of Object.entries(factorBook))assumptions.addRow(['معامل تقدير',f[0],factors[k],'','','يعدل من البرنامج؛ الكميات في ورقة التفاصيل قابلة للتعديل']);
 for(const [k,v] of Object.entries(priceBook))assumptions.addRow(['سعر مرجعي',v.name,Object.hasOwn(draft.estimateRates||{},k)?(draft.estimateRates[k]===''?null:Number(draft.estimateRates[k])):v.rate,v.unit,v.source,v.date+' '+v.range]);
 for(const [k,v] of Object.entries(draft.materialRates||{}))assumptions.addRow(['سعر مواصفة مختارة',k,v===''?null:Number(v),'','سعر مدخل من المكتب','']);
 assumptions.eachRow((r,i)=>{if(i>1)r.alignment={vertical:'top',wrapText:true};});
 return wb.xlsx.writeBuffer();
}
