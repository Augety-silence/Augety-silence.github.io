let currentKey = null;
const base = new URL('./',location.href);
const gate=document.querySelector('#gate'),home=document.querySelector('#home');
const lock=document.querySelector('#lock'),status=document.querySelector('#status');
const button=document.querySelector('#submit'),input=document.querySelector('#key');
// 慢网络或后台标签可能在首次等待超时之后才接管；接管成功即可恢复入口。
navigator.serviceWorker?.addEventListener('controllerchange',()=>{
  if(!navigator.serviceWorker.controller)return;
  if(button.textContent!=='打开中…')button.disabled=false;
  if(status.textContent==='暂时无法连接，请刷新重试。')status.textContent='';
});
try {
  if (!('serviceWorker' in navigator)) throw Error('unsupported');
  const registration=await navigator.serviceWorker.register(new URL('worker.js?v=e997a2ac81e783ed',base),{scope:base.pathname,updateViaCache:'none'});
  registration.waiting?.postMessage({type:'activate'});
  const ready=await navigator.serviceWorker.ready;
  ready.active?.postMessage({type:'claim'});
  if(!navigator.serviceWorker.controller) await new Promise((resolve,reject)=>{
    const ready=()=>{clearTimeout(timer);resolve()};
    const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',ready);reject(Error('timeout'))},15000);
    navigator.serviceWorker.addEventListener('controllerchange',ready,{once:true});
  });
  button.disabled=false;
} catch {
  status.textContent='暂时无法连接，请刷新重试。';
}
const ask = (type,key) => new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  const timer=setTimeout(()=>{channel.port1.close();reject(Error('连接超时，请重试'))},20000);
  channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();event.data.ok?resolve(event.data):reject(Error(event.data.error||'解锁失败'))};
  navigator.serviceWorker.controller.postMessage({type,key},[channel.port2]);
});
navigator.serviceWorker.addEventListener('message',event=>{
  if(event.source===navigator.serviceWorker.controller&&event.data?.type==='need-key')event.ports[0]?.postMessage({key:currentKey});
});
document.querySelector('#unlock').addEventListener('submit',async event=>{
  event.preventDefault();button.disabled=true;button.textContent='打开中…';input.removeAttribute('aria-invalid');status.textContent='';
  try{
    const key=input.value.trim();await ask('unlock',key);currentKey=key;input.value='';
    home.src=new URL('private/index.html',base);home.hidden=false;lock.hidden=false;gate.hidden=true;status.textContent='';
  }catch(error){status.textContent=error.message;input.setAttribute('aria-invalid','true');input.focus();currentKey=null}
  finally{button.disabled=false;button.textContent='进入'}
});
lock.addEventListener('click',async()=>{
  currentKey=null;home.src='about:blank';home.hidden=true;lock.hidden=true;gate.hidden=false;
  await ask('lock');input.focus();
});
