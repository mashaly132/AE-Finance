// Source count is not capped. Each file is decoded incrementally and only one image
// is encoded for the provider at a time. Browser memory and provider quota still apply.
export const MAX_FILE_BYTES=40*1024*1024;
export const MAX_IMAGE_BYTES=2250000; // < 3.1 MB base64 JSON, within the server request limit.
async function defaultPdfLoader(bytes){
 const pdfjs=await import('pdfjs-dist');
 const {default:worker}=await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
 pdfjs.GlobalWorkerOptions.workerSrc=worker;
 return pdfjs.getDocument({data:bytes,isEvalSupported:false}).promise;
}
function canvasBlob(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('تعذر تجهيز الصورة')),'image/jpeg',quality));}
async function compress(canvas){
 let blob=await canvasBlob(canvas,.92);
 if(blob.size>MAX_IMAGE_BYTES)blob=await canvasBlob(canvas,.68);
 if(blob.size>MAX_IMAGE_BYTES)throw Error('الصورة كبيرة جداً، ارفع جزءاً أصغر من اللوحة');
 return blob;
}
function canvasFor(w,h){const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(w));canvas.height=Math.max(1,Math.ceil(h));return canvas;}
export async function* readSources(file,kind,{loadPdf=defaultPdfLoader,makeId=()=>crypto.randomUUID()}={}){
 if(file.size>MAX_FILE_BYTES)throw Error('حجم الملف أكبر من 40 ميجابايت؛ قسّمه إلى ملفات أصغر');
 if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
  if(kind!=='plan')throw Error('ارفع PDF في البلانات المعمارية');
  const pdf=await loadPdf(new Uint8Array(await file.arrayBuffer()));
  try{
   for(let n=1;n<=pdf.numPages;n++){
    const page=await pdf.getPage(n);
    try{
     const base=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(3.5,2500/Math.max(base.width,base.height))});
     const canvas=canvasFor(view.width,view.height);
     try{await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
      const blob=await compress(canvas);yield {id:makeId(),name:file.name+' — '+n,kind,blob,page:n,pages:pdf.numPages};
     }finally{canvas.width=canvas.height=1;}
    }finally{page.cleanup();}
   }
  }finally{await pdf.destroy();}
  return;
 }
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)&&!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('الصيغ المدعومة PDF و JPG و PNG و WebP');
 const bitmap=await createImageBitmap(file);
 try{
  const scale=Math.min(1,2500/Math.max(bitmap.width,bitmap.height)),canvas=canvasFor(bitmap.width*scale,bitmap.height*scale);
  try{const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);yield {id:makeId(),name:file.name,kind,blob:await compress(canvas)};}
  finally{canvas.width=canvas.height=1;}
 }finally{bitmap.close();}
}
export async function importSources(files,kind,{onSource,onProgress=()=>{},onError=()=>{},read=readSources,shouldStop=()=>false}={}){
 const list=Array.from(files),errors=[];let added=0;
 for(let i=0;i<list.length&&!shouldStop();i++){
  const file=list[i];onProgress({file:file.name,current:i+1,total:list.length,added});
  try{
   for await(const source of read(file,kind)){
    if(shouldStop())break;
    await onSource(source);added++;
    onProgress({file:file.name,current:i+1,total:list.length,added,page:source.page,pages:source.pages});
   }
  }catch(e){const failure={file:file.name,error:e.message||'تعذر قراءة الملف'};errors.push(failure);onError(failure);}
 }
 return {added,errors};
}
export function toDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('تعذر قراءة الصورة'));r.readAsDataURL(blob);});}
export async function analyzeQueue(sources,{analyze,onProgress=()=>{},onSuccess=()=>{},onError=()=>{},shouldStop=()=>false}={}){
 let done=0,failed=0,attempted=0,halted=false;
 for(const source of sources){
  if(shouldStop()){halted=true;break;}
  onProgress({done,failed,attempted,total:sources.length,source});
  attempted++;
  try{const result=await analyze(source);await onSuccess(source,result);done++;}
  catch(e){failed++;onError(source,e);if([401,403,429,503].includes(e.status)){halted=true;break;}}
 }
 onProgress({done,failed,attempted,total:sources.length});
 return {done,failed,attempted,remaining:sources.length-attempted,halted};
}
