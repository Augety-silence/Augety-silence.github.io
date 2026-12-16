const base=new URL('./',self.location.href);
const privatePrefix=base.pathname+'private/';
let key=null,manifestPromise=null,recoveryPromise=null,keyGeneration=0;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const manifest=()=>{
  if(manifestPromise)return manifestPromise;
  const pending=fetch(new URL('secure/manifest.json',base),{cache:'no-store'})
    .then(response=>{if(!response.ok)throw Error('私人资产清单无法加载');return response.json()})
    .catch(error=>{if(manifestPromise===pending)manifestPromise=null;throw error});
  manifestPromise=pending;return pending;
};
async function importKey(value){
  if(typeof value!=='string'||!value.length||value.length>256)throw Error('访问口令无效');
  const response=await fetch(new URL('secure/key.json',base),{cache:'no-store'});
  if(!response.ok)throw Error('访问配置无法加载');
  const config=await response.json();
  if(config.version!==2||config.algorithm!=='PBKDF2'||config.hash!=='SHA-256'||config.iterations!==600000)throw Error('访问配置无效');
  const encoded=config.salt.replace(/-/g,'+').replace(/_/g,'/');
  const salt=Uint8Array.from(atob(encoded+'='.repeat((4-encoded.length%4)%4)),x=>x.charCodeAt(0));
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:config.iterations,hash:config.hash},material,{name:'AES-GCM',length:256},false,['decrypt']);
}
async function decrypt(path,using=key){
  const entry=(await manifest())[path];if(!entry)throw Error('文件不存在');
  const response=await fetch(new URL('secure/'+entry.file,base),{cache:'no-store'});
  if(!response.ok)throw Error('私人资产无法加载');
  const bytes=new Uint8Array(await response.arrayBuffer());
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(path)},using,bytes.slice(12));
  const unpacked=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(unpacked,{headers:{'Content-Type':entry.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
self.addEventListener('message',event=>{
  const respond=value=>event.ports[0]?.postMessage(value);
  event.waitUntil((async()=>{
    try{
      if(event.data?.type==='lock'){keyGeneration++;key=null;manifestPromise=null;recoveryPromise=null;respond({ok:true});return}
      if(event.data?.type!=='unlock')return;
      // 同一地址更新后仍可能运行旧 worker；新口令派生和资源清单须属于本次解锁。
      const generation=++keyGeneration;key=null;manifestPromise=null;recoveryPromise=null;
      const candidate=await importKey(event.data.key);
      const check=await decrypt('index.html',candidate);await check.text();
      if(generation!==keyGeneration)throw Error('会话已变更');
      key=candidate;respond({ok:true});
    }catch{respond({ok:false,error:'访问口令不正确，或私人资产暂时无法加载'})}
  })());
});
async function recoverKey(generation){
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients){
    const url=new URL(client.url);
    if(![base.pathname,base.pathname+'index.html'].includes(url.pathname))continue;
    const value=await new Promise(resolve=>{
      const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(null)},1500);
      channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data.key)};
      client.postMessage({type:'need-key'},[channel.port2]);
    });
    if(value){try{const candidate=await importKey(value);if(generation===keyGeneration)key=candidate;return}catch{}}
  }
}
function ensureKey(){
  if(key)return Promise.resolve();
  if(recoveryPromise)return recoveryPromise;
  const pending=recoverKey(keyGeneration).finally(()=>{if(recoveryPromise===pending)recoveryPromise=null});
  recoveryPromise=pending;return pending;
}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==base.origin||!url.pathname.startsWith(privatePrefix))return;
  event.respondWith((async()=>{
    if(!key)await ensureKey();
    if(!key)return new Response('请先解锁个人版本',{status:401,headers:{'Cache-Control':'no-store'}});
    try{return await decrypt(decodeURIComponent(url.pathname.slice(privatePrefix.length)))}
    catch{return new Response('文件无法读取',{status:404,headers:{'Cache-Control':'no-store'}})}
  })());
});
