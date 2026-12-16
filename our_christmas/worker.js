const base=new URL('./',self.location.href);
const privatePrefix=base.pathname+'private/';
let key=null,manifestPromise=null,recoveryPromise=null,keyGeneration=0;
const cipherCacheName='atelier-cipher-v1:'+base.pathname;
const maxCipherCacheBytes=96*1024*1024,inFlightCiphers=new Map();
const cipherCacheSizes=new Map();
let cipherCachePromise=null,cacheWriteQueue=Promise.resolve();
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
async function decrypt(path,using=key,keepAlive){
  const entry=(await manifest())[path];if(!entry)throw Error('文件不存在');
  const result=await cipherBytes(entry),bytes=result.bytes;
  // 密文只读；WebCrypto立即读取BufferSource，视图避免为每个资源复制整段密文。
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(path)},using,bytes.subarray(12));
  // 只缓存通过摘要和GCM认证的密文；缓存故障不影响已解锁资源。
  if(result.cache&&!result.cached){
    const stored=storeCipher(result);
    // 认证后的密文写盘由事件保活，资源响应不排队等待缓存I/O。
    if(keepAlive)keepAlive(stored);else await stored;
  }
  const unpacked=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(unpacked,{headers:{'Content-Type':entry.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
async function trimCipherCache(cache){
  let total=Array.from(cipherCacheSizes.values()).reduce((sum,size)=>sum+size,0);
  for(const [url,size] of cipherCacheSizes){
    if(total<=maxCipherCacheBytes)break;
    await cache.delete(url);cipherCacheSizes.delete(url);total-=size;
  }
}
function openCipherCache(){
  if(cipherCachePromise)return cipherCachePromise;
  const pending=(async()=>{
    const cache=await caches.open(cipherCacheName),requests=await cache.keys();
    const sizes=await Promise.all(requests.map(async request=>({url:request.url,
      size:Number((await cache.match(request))?.headers.get('Content-Length'))||maxCipherCacheBytes})));
    cipherCacheSizes.clear();for(const {url,size} of sizes)cipherCacheSizes.set(url,size);
    await trimCipherCache(cache);return cache;
  })().catch(error=>{if(cipherCachePromise===pending)cipherCachePromise=null;throw error});
  cipherCachePromise=pending;return pending;
}
function storeCipher(result){
  const pending=cacheWriteQueue.then(async()=>{
    if(cipherCacheSizes.has(result.url))return;
    await result.cache.put(result.url,new Response(result.bytes,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(result.bytes.length)}}));
    cipherCacheSizes.set(result.url,result.bytes.length);await trimCipherCache(result.cache);
  }).catch(()=>{});
  cacheWriteQueue=pending;return pending;
}
function cipherBytes(entry){
  // 旧清单继续走原网络路径；只有内容寻址的新密文参与持久缓存。
  const verified=typeof entry.sha256==='string'&&/^[a-f0-9]{64}$/.test(entry.sha256)&&entry.file===entry.sha256+'.enc';
  const url=new URL('secure/'+entry.file,base).href;
  if(inFlightCiphers.has(url))return inFlightCiphers.get(url);
  const pending=(async()=>{
    let cache=null;
    if(verified){try{cache=await openCipherCache()}catch{}}
    const valid=async bytes=>bytes.length===entry.bytes&&Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')===entry.sha256;
    if(cache){try{
      const response=await cache.match(url);
      if(response){const bytes=new Uint8Array(await response.arrayBuffer());if(await valid(bytes))return{bytes,cache,cached:true,url};await cache.delete(url);cipherCacheSizes.delete(url)}
    }catch{cache=null}}
    const response=await fetch(url,{cache:verified?'default':'no-store'});
    if(!response.ok)throw Error('私人资产无法加载');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(verified&&!await valid(bytes))throw Error('私人密文校验失败');
    return{bytes,cache,cached:false,url};
  })().finally(()=>{if(inFlightCiphers.get(url)===pending)inFlightCiphers.delete(url)});
  inFlightCiphers.set(url,pending);return pending;
}
self.addEventListener('message',event=>{
  const respond=value=>event.ports[0]?.postMessage(value);
  event.waitUntil((async()=>{
    try{
      if(event.data?.type==='activate'){await self.skipWaiting();respond({ok:true});return}
      if(event.data?.type==='claim'){await self.clients.claim();respond({ok:true});return}
      if(event.data?.type==='lock'){keyGeneration++;key=null;manifestPromise=null;recoveryPromise=null;respond({ok:true});return}
      if(event.data?.type!=='unlock')return;
      // 同一地址更新后仍可能运行旧 worker；新口令派生和资源清单须属于本次解锁。
      const generation=++keyGeneration;key=null;manifestPromise=null;recoveryPromise=null;
      const candidate=await importKey(event.data.key);
      const check=await decrypt('index.html',candidate,pending=>event.waitUntil(pending));await check.text();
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
    try{return await decrypt(decodeURIComponent(url.pathname.slice(privatePrefix.length)),key,pending=>event.waitUntil(pending))}
    catch{return new Response('文件无法读取',{status:404,headers:{'Cache-Control':'no-store'}})}
  })());
});
