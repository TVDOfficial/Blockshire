// Dedicated background heartbeat. At most one message is outstanding.
let timer=null,waiting=false,period=200;
self.onmessage=e=>{let m=e.data;if(m?.type==='start'){if(timer!==null)clearInterval(timer);waiting=false;period=Math.max(100,Math.min(1000,Number(m.interval)||200));timer=setInterval(()=>{if(waiting)return;waiting=true;self.postMessage({type:'tick'})},period)}else if(m?.type==='ack')waiting=false;else if(m?.type==='stop'){if(timer!==null)clearInterval(timer);timer=null;waiting=false}};
