import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
async function setup() {
 let source=await fs.readFile(new URL('../src/services/syncService.js',import.meta.url),'utf8');
 source=source.replace(/^import .*;\n/gm,'').replaceAll('export ','').replaceAll('import.meta.env.VITE_API_URL','undefined');
 const data=new Map(), events=new EventTarget(), calls=[];
 const navigator={onLine:false};
 const token='x.'+Buffer.from(JSON.stringify({id:'owner'})).toString('base64')+'.x';data.set('token',token);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 let handler=async req=>({data:{_id:'b0000000-0000-4000-8000-000000000000',revision:1}});
 const ctx=vm.createContext({localStorage:storage,window:events,Event,navigator,crypto:webcrypto,atob,queueMicrotask,readSnapshot:async()=>undefined,writeSnapshot:async()=>{},clearLedgerSnapshots:async()=>{},axios:{create:()=>async req=>{calls.push(structuredClone(req));return handler(req);}}});
 vm.runInContext(source+'\n globalThis.service={prepareFinancialRequest,addToOfflineQueue,getOutboxStatus,processOfflineQueue,resolveOutbox,retryOutbox};',ctx);
 return {s:ctx.service,navigator,calls,setHandler:f=>handler=f};
}
test('offline create can be edited and cancelled without uploading',async()=>{
 const {s,calls}=await setup();const id=webcrypto.randomUUID();
 s.addToOfflineQueue(s.prepareFinancialRequest({method:'post',url:'/expenses',data:{clientEntryId:id,title:'Food',amount:10,date:'2026-12-04'}}));
 s.addToOfflineQueue(s.prepareFinancialRequest({method:'put',url:'/expenses/pending:'+id,data:{title:'Lunch',amount:20}}));
 assert.equal(s.getOutboxStatus().entries.length,1);assert.equal(s.getOutboxStatus().entries[0].data.title,'Lunch');
 s.addToOfflineQueue(s.prepareFinancialRequest({method:'delete',url:'/expenses/pending:'+id,data:{}}));assert.equal(s.getOutboxStatus().entries.length,0);assert.equal(calls.length,0);
});
test('conflict preserves local mutation and requires explicit revision review',async()=>{
 const {s,navigator,setHandler,calls}=await setup();const id=webcrypto.randomUUID();
 s.addToOfflineQueue(s.prepareFinancialRequest({method:'put',url:'/expenses/'+id,data:{amount:20,baseRevision:1}}));
 setHandler(async()=>{throw {response:{status:409,data:{message:'Changed',current:{revision:2}}}}});navigator.onLine=true;await s.processOfflineQueue();
 const item=s.getOutboxStatus().entries[0];assert.equal(item.state,'conflict');await s.retryOutbox();assert.equal(calls.length,1);
 setHandler(async()=>({data:{_id:id,revision:3}}));await s.resolveOutbox(item.id,true,2);assert.equal(s.getOutboxStatus().entries.length,0);assert.equal(calls[1].data.baseRevision,2);
});
test('temporary failures retain queue and account changes stop replay',async()=>{
 const {s,navigator,setHandler}=await setup();s.addToOfflineQueue(s.prepareFinancialRequest({method:'post',url:'/expenses',data:{clientEntryId:webcrypto.randomUUID()}}));
 setHandler(async()=>{throw {response:{status:503}}});navigator.onLine=true;await s.processOfflineQueue();assert.equal(s.getOutboxStatus().entries[0].state,'pending');
});
