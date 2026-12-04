// Verify large public downloads in bounded ranges so slow connections do not
// require one response body to finish inside a single request timeout.
const {createHash}=require('node:crypto');
async function verifyPublicApk(url, size, sha256, fetcher=fetch) {
  const chunkSize=1024*1024, chunks=new Array(Math.ceil(size/chunkSize));
  let next=0;
  await Promise.all(Array.from({length:4},async()=>{
    while(next<chunks.length){const index=next++,start=index*chunkSize,end=Math.min(size-1,start+chunkSize-1);
      for(let attempt=0;attempt<3;attempt++) {
        try {
          const response=await fetcher(url,{headers:{Range:`bytes=${start}-${end}`},signal:AbortSignal.timeout(60000)});
          if(response.status!==206 || response.headers.get('content-range')!==`bytes ${start}-${end}/${size}`)throw Error('Public APK range verification failed.');
          const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length!==end-start+1)throw Error('Public APK download was incomplete.');chunks[index]=bytes;break;
        } catch(error) {if(attempt===2)throw error;}
      }
    }
  }));
  if(createHash('sha256').update(Buffer.concat(chunks)).digest('hex')!==sha256)throw Error('Downloaded APK does not match the signed local artifact.');
}
module.exports={verifyPublicApk};
