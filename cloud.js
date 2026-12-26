/* Cross-device leaderboard via the existing authenticated Apps Script service. */
(function(root){'use strict';
const messages={NOT_CONFIGURED:'教師尚未完成雲端設定。',BAD_CLASS_CODE:'課堂碼不正確，請向教師核對。',CLASS_CLOSED:'這個課堂排行榜已關閉或到期。',INVALID_INPUT:'代號或成績格式不符。代號請用中文、英文字母及數字，不要填姓名或學號。',BUSY:'同學正同時上傳，請稍後重試。',RATE_LIMITED:'操作太頻密，請稍候。',RUN_CONFLICT:'這趟航程已提交另一份結果，不能覆寫。',CLASS_FULL:'排行榜已滿，請通知教師。',SCHEMA_MISMATCH:'排行榜欄位已改動，請通知教師檢查。',SERVICE_ERROR:'暫時未能連接服務，成績仍在本機。'};
const DEFAULT_URL='https://script.google.com/macros/s/AKfycbyJRvE1-Hpyw8J9SHgHprVu9brevIiuzmYXmyxBPu4ZFB8-LBCPPZRWU-ZDQaH_tHEzOA/exec';
function native(){return !!root.google?.script?.run;}
function endpoint(){const url=root.VOYAGE_CLOUD_URL||DEFAULT_URL;return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)?url:'';}
function available(){return native()||!!endpoint();}
let bridge=null,frame=null,peer=null,peerOrigin='',nonce='',sequence=0;
const pending=new Map();
function connect(){
 if(bridge)return bridge;
 bridge=new Promise((resolve,reject)=>{
  if(!root.document||root.location?.origin==='null'){reject(Error('跨裝置排行榜需要從 GitHub 遊戲網址開啟。'));return;}
  nonce='vb-'+root.crypto.randomUUID();
  const onMessage=event=>{
   const m=event.data;
   if(!/^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/.test(event.origin)||!m||m.channel!=='voyage-board-v1'||m.nonce!==nonce)return;
   if(m.type==='ready'&&!peer){peer=event.source;peerOrigin=event.origin;clearTimeout(timer);peer.postMessage({channel:'voyage-board-v1',type:'hello',nonce},peerOrigin);resolve();}
   if(m.type==='response'&&event.source===peer&&event.origin===peerOrigin&&pending.has(m.id)){const done=pending.get(m.id);pending.delete(m.id);done(m.result);}
  };
  root.addEventListener('message',onMessage);
  const timer=setTimeout(()=>{root.removeEventListener('message',onMessage);frame?.remove();frame=null;bridge=null;peer=null;reject(Error('未能連接跨裝置排行榜。請檢查網絡後按「更新班級排名」重試；本次成果仍在本機。'));},30000);
  frame=root.document.createElement('iframe');frame.hidden=true;frame.title='班級排行榜連線';frame.setAttribute('aria-hidden','true');
  const url=new URL(endpoint());url.searchParams.set('voyageBridge','1');url.searchParams.set('bridgeNonce',nonce);url.searchParams.set('parentOrigin',root.location.origin);frame.src=url.href;root.document.body.appendChild(frame);
 });
 return bridge;
}
async function call(method,payload){
 if(!native())await connect();
 return new Promise((resolve,reject)=>{
  let done=false,id='rq-'+(++sequence);
  const timer=setTimeout(()=>{if(done)return;done=true;pending.delete(id);reject(Error('未確認上傳／讀取結果。成績仍保存在本機；重試會沿用同一航程，不會重複加分。'));},25000);
  const finish=(error,r)=>{if(done)return;done=true;clearTimeout(timer);pending.delete(id);if(error)reject(Error('服務未回應，成績仍保存在本機。'));else if(!r||r.ok!==true)reject(Error(messages[r?.code]||'服務回應異常，請稍後重試。'));else resolve(r);};
  if(native())root.google.script.run.withSuccessHandler(r=>finish(null,r)).withFailureHandler(e=>finish(e))[method](payload);
  else {pending.set(id,r=>finish(null,r));peer.postMessage({channel:'voyage-board-v1',type:'request',nonce,id,method,payload},peerOrigin);}
 });
}
function payload(s,classCode,alias){const r=s.result;if(!s.finished||!r)throw Error('完成航程後才可分享成績。');return {protocol:1,gameVersion:'0.10.0',classCode,runId:s.id,alias:alias||s.name,route:s.route,ending:s.ending,completed:r.completed,days:r.days,steps:r.steps,elapsedSeconds:s.elapsed,cards:r.cards.slice(),places:r.places.slice(),resolved:r.resolved.slice(),improvements:r.improvements.slice()};}
root.VoyageCloud={available,payload,ping:()=>call('voyagePing',{protocol:1}),board:(classCode,metric='score',route='all')=>call('voyageBoard',{protocol:1,classCode,metric,route}),submit:async(s,code,alias)=>{const r=await call('voyageSubmit',payload(s,code,alias));if(r.runId!==s.id||!['stored','duplicate'].includes(r.status)||typeof r.receipt!=='string')throw Error('回應未能確認本次航程，請稍後重試。');return r;}};
})(typeof window!=='undefined'?window:globalThis);
