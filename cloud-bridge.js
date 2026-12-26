/* The existing Apps Script page bridges only the teacher's GitHub origin.
   Classroom authentication and score validation remain in the existing server. */
(function(root){'use strict';
if(!root.google?.script?.run||!root.google?.script?.url)return;
const allowed=['https://ken9456.github.io'];
root.google.script.url.getLocation(function(location){
 const p=location.parameter||{},origin=p.parentOrigin,nonce=p.bridgeNonce;
 if(p.voyageBridge!=='1'||!allowed.includes(origin)||!/^vb-[a-zA-Z0-9-]{16,100}$/.test(nonce||''))return;
 let peer=null;
 root.addEventListener('message',function(event){
  const m=event.data;
  if(event.origin!==origin||!m||m.channel!=='voyage-board-v1'||m.nonce!==nonce)return;
  if(m.type==='hello'){if(!peer)peer=event.source;return;}
  if(event.source!==peer||m.type!=='request'||!/^rq-\d+$/.test(m.id||'')||!['voyagePing','voyageBoard','voyageSubmit'].includes(m.method))return;
  try{if(JSON.stringify(m.payload).length>12000)return;}catch(_){return;}
  const reply=r=>peer.postMessage({channel:'voyage-board-v1',type:'response',nonce,id:m.id,result:r},origin);
  root.google.script.run.withSuccessHandler(reply).withFailureHandler(()=>reply({ok:false,code:'SERVICE_ERROR'}))[m.method](m.payload);
 });
 // Apps Script adds its own iframe. Announce to ancestors at the exact permitted origin.
 let ancestor=root;
 for(let i=0;i<8;i++){try{if(ancestor===ancestor.parent)break;ancestor=ancestor.parent;ancestor.postMessage({channel:'voyage-board-v1',type:'ready',nonce},origin);}catch(_){break;}}
});
})(window);
