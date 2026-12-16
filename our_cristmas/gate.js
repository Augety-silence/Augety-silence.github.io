let currentKey = null;
const base = new URL('./',location.href);
const gate=document.querySelector('#gate'),home=document.querySelector('#home');
const lock=document.querySelector('#lock'),status=document.querySelector('#status');
const button=document.querySelector('#submit'),input=document.querySelector('#key');
const registration=await navigator.serviceWorker.register(new URL('worker.js',base),{scope:base.pathname,updateViaCache:'none'});
await navigator.serviceWorker.ready;
if(!navigator.serviceWorker.controller) await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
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
  event.preventDefault();button.disabled=true;status.textContent='正在打开我们的家…';
  try{
    const key=input.value.trim();await ask('unlock',key);currentKey=key;input.value='';
    home.src=new URL('private/index.html',base);home.hidden=false;lock.hidden=false;gate.hidden=true;status.textContent='';
  }catch(error){status.textContent=error.message;currentKey=null}
  finally{button.disabled=false}
});
lock.addEventListener('click',async()=>{
  currentKey=null;home.src='about:blank';home.hidden=true;lock.hidden=true;gate.hidden=false;
  await ask('lock');input.focus();
});
