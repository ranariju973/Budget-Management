const {test}=require('node:test');const assert=require('node:assert/strict');const {createHash}=require('node:crypto');const {verifyPublicApk}=require('../utils/downloadApk');
test('bounded range verification verifies every byte and rejects corruption',async()=>{
 const bytes=Buffer.alloc(2500000,42),hash=createHash('sha256').update(bytes).digest('hex');let calls=0;
 const fetcher=async(_url,{headers})=>{calls++;const [start,end]=headers.Range.match(/\d+/g).map(Number);return new Response(bytes.subarray(start,end+1),{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}});};
 await verifyPublicApk('https://example.test',bytes.length,hash,fetcher);assert.equal(calls,3);
 await assert.rejects(verifyPublicApk('https://example.test',bytes.length,'wrong',fetcher),/does not match/);
 await assert.rejects(verifyPublicApk('https://example.test',bytes.length,hash,async()=>new Response(bytes)),/range verification/);
});
test('verification recovers from a reset while reading a range body',async()=>{
 const bytes=Buffer.from('signed apk bytes'),hash=createHash('sha256').update(bytes).digest('hex');let calls=0;
 await verifyPublicApk('https://example.test',bytes.length,hash,async()=>{
   calls++;
   if(calls===1)return {status:206,headers:new Headers({'Content-Range':`bytes 0-${bytes.length-1}/${bytes.length}`}),arrayBuffer:async()=>{throw Error('terminated');}};
   return new Response(bytes,{status:206,headers:{'Content-Range':`bytes 0-${bytes.length-1}/${bytes.length}`}});
 });assert.equal(calls,2);
});
