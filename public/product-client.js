import {createFinder} from "./product-finder.js?v=20270101-21b";

let cached;
async function loadFinder(release,stamp) {
  for(const cache of ["no-cache","reload"]){
    const response=await fetch(new URL("./data/product-index.json",import.meta.url),{cache});
    if(!response.ok) continue;
    const index=await response.json();
    if(index.release===release && stamp && index.htsFetchedAt===stamp)return createFinder(index);
  }
  throw Error("品名索引与税表版本不一致或暂不可用，请刷新重试。");
}

async function local({release,stamp,query}){
  if(!cached || cached.stamp!==stamp || cached.release!==release)
    cached={release,stamp,ready:loadFinder(release,stamp)};
  const active=cached;
  try{
    const find=await active.ready;
    return query?find(query):null;
  }catch(error){
    if(active===cached)cached=null;
    throw error;
  }
}

// The same module is used as a worker and as a fallback for browsers that
// disallow module workers. Queries stay on the device.
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  self.onmessage=async ({data})=>{
    const id=data.id;
    try{self.postMessage({id,result:await local(data)});}
    catch(error){self.postMessage({id,error:error.message});}
  };
}
let worker,seq=0,unsupported=false;
const pending=new Map();
function startWorker(){
  worker=new Worker(import.meta.url,{type:"module"});
  worker.onmessage=({data})=>{
    const job=pending.get(data.id);
    if(!job)return;
    pending.delete(data.id);
    clearTimeout(job.timer);
    if(data.error)job.reject(new Error(data.error));
    else job.resolve(data.result);
  };
  worker.onerror=event=>{
    event.preventDefault();
    unsupported=true;
    worker.terminate();
    for(const job of pending.values()){
      clearTimeout(job.timer);
      job.resolve(local(job.payload));
    }
    pending.clear();
  };
}
export async function productLookup(manifest,query=""){
  const payload={query,release:manifest.release?.name,
    stamp:manifest.htsFetchedAt,id:++seq};
  if(!worker&&!unsupported){
    try{startWorker();}catch{unsupported=true;}
  }
  if(unsupported)return local(payload);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
      pending.delete(payload.id);
      reject(Error("品名索引加载超时，请重试或直接输入税号。"));
    },16000);
    pending.set(payload.id,{payload,resolve,reject,timer});
    worker.postMessage(payload);
  });
}
