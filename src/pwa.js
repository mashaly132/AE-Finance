// Register only the static-shell service worker. Auth/API responses are never cached.
export function registerPwaServiceWorker(){
  if(!import.meta.env.PROD||!('serviceWorker' in navigator))return;
  const register=()=>navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'})
    .then(registration=>{
      // Check for a newer app shell whenever the installed app comes back.
      const update=()=>{if(navigator.onLine)registration.update().catch(()=>{});};
      window.addEventListener('online',update);
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
    }).catch(error=>{console.warn('PWA service worker unavailable:',error?.message||error);});
  if(document.readyState==='complete')register();
  else window.addEventListener('load',register,{once:true});
}
