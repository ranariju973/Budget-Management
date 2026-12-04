const {test}=require('node:test');const assert=require('node:assert/strict');const {createHash}=require('node:crypto');const {verifyPublicApk}=require('../utils/downloadApk');
test('bounded range verification verifies every byte and rejects corruption',async()=>{
 const bytes=Buffer.alloc(2500000,42),hash=createHash('sha256').update(bytes).digest('hex');let calls=0;
 const fetcher=async(_url,{headers})=>{calls++;const [start,end]=headers.Range.match(/\d+/g).map(Number);return new Response(bytes.subarray(start,end+1),{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}});};
 await verifyPublicApk('https://example.test',bytes.length,hash,fetcher);assert.equal(calls,3);
 await assert.rejects(verifyPublicApk('https://example.test',bytes.length,'wrong',fetcher),/does not match/);
 await assert.rejects(verifyPublicApk('https://example.test',bytes.length,hash,async()=>new Response(bytes)),/range verification/);
});
