import React,{useEffect,useState} from 'react';
import { Download, Smartphone, Share2, CheckCircle2, WifiOff, RefreshCw } from 'lucide-react';

const isStandalone=()=>window.matchMedia?.('(display-mode: standalone)')?.matches||
  window.navigator.standalone===true;
const isiOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

export function PwaInstallControl({compact=false}){
  const [prompt,setPrompt]=useState(null);
  const [installed,setInstalled]=useState(isStandalone);
  const [showInstructions,setShowInstructions]=useState(false);
  useEffect(()=>{
    const onPrompt=event=>{event.preventDefault();setPrompt(event);};
    const onInstalled=()=>{setInstalled(true);setPrompt(null);setShowInstructions(false);};
    window.addEventListener('beforeinstallprompt',onPrompt);
    window.addEventListener('appinstalled',onInstalled);
    return()=>{window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onInstalled);};
  },[]);
  if(installed||(!prompt&&!isiOS()))return null;
  const install=async()=>{
    if(prompt){
      await prompt.prompt();
      await prompt.userChoice;
      setPrompt(null);
    }else setShowInstructions(v=>!v);
  };
  return <div className={`pwa-install-control ${compact?'compact':''}`}>
    <button className="pwa-install-button" onClick={install} type="button">
      <Smartphone size={17}/> تثبيت AE-Finance على الجهاز
      <Download size={15}/>
    </button>
    {showInstructions&&<div className="pwa-install-instructions" role="status">
      <Share2 size={17}/>
      <span>على الآيفون: افتح الموقع في Safari، واضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».</span>
    </div>}
  </div>;
}

export function OfflineQueueBanner({online,pending,onSync,busy}){
  if(online&&pending===0)return null;
  return <div className={`pwa-queue-banner ${online?'pending':'offline'}`} role="status">
    <WifiOff size={18}/>
    <div><strong>{!online?'أنت حاليًا بدون إنترنت':'فيه معاملات مستنية المزامنة'}</strong>
      <span>{pending>0?`${pending} تغيير محفوظ على الجهاز لم يتم تأكيد وصوله للسيرفر`:
        'لو البرنامج مفتوح ومهندس مسجّل دخوله، تقدر تكمل تسجيل المعاملات على نفس الجهاز.'}</span>
    </div>
    {online&&pending>0&&<button type="button" className="pwa-queue-sync" disabled={busy} onClick={onSync}>
      <RefreshCw className={busy?'spin':''} size={16}/> مزامنة
    </button>}
  </div>;
}

const tableName=t=>t==='clients'?'بيانات عميل':'معاملة مالية';
export function SyncConflicts({conflicts=[],busy,onResolve}){
  if(!conflicts.length)return null;
  return <section className="sync-conflicts" aria-label="تعارضات المزامنة">
    <h3>تعديلات محتاجة مراجعة ({conflicts.length})</h3>
    <p>نفس السجل اتغير على السيرفر وعلى الجهاز. التعديل المحلي محفوظ ومش هيتبعت فوق النسخة الأخرى تلقائيًا. اختار النسخة الصحيحة بعد مراجعتها.</p>
    {conflicts.map(conflict=><div className="sync-conflict-item" key={conflict.table+conflict.id}>
      <strong>{tableName(conflict.table)} — {conflict.local?.name||conflict.local?.description||conflict.id}</strong>
      <div className="sync-conflict-values">
        <span>على الجهاز: {conflict.table==='transactions'?conflict.local?.amount+' ج.م':'تعديل غير متزامن'}</span>
        <span>على السيرفر: {conflict.remote?
          (conflict.table==='transactions'?conflict.remote.amount+' ج.م':'نسخة مختلفة'):
          'السجل غير موجود على السيرفر'}</span>
      </div>
      <div className="sync-conflict-actions">
        <button disabled={busy||!conflict.remote} type="button" onClick={()=>onResolve(conflict,'remote')}>
          <CheckCircle2 size={15}/> اعتماد نسخة السيرفر
        </button>
        <button disabled={busy||!conflict.remote} type="button" onClick={()=>onResolve(conflict,'local')}>
          <RefreshCw size={15}/> اعتماد نسخة الجهاز
        </button>
      </div>
    </div>)}
  </section>;
}
