// Shared by the CAD worker and the on-demand scene loaders.
export async function payload(url) {
  const manifest=await fetch(url+'.json')
  if (!manifest.ok) throw Error('无法读取资源清单')
  const {size,gzip,parts}=await manifest.json()
  if (!parts.length || parts.length>32 || size>33554432) throw Error('资源清单异常')
  const chunks=[]
  let next=0
  async function load(){
    while(next<parts.length) {
      const i=next++, key=parts[i]
      if (!/^[a-f0-9]{20}$/.test(key)) throw Error('资源标识无效')
      for(let attempt=0;attempt<2;attempt++) {
        try {
          const res=await fetch(url+'.'+key+'.bin')
          if (!res.ok) throw Error('分块加载失败')
          chunks[i]=await res.blob()
          break
        } catch(e) {
          if(attempt) throw e
        }
      }
    }
  }
  await Promise.all([load(),load(),load()])
  const blob=new Blob(chunks)
  let data
  if (!gzip) data=await blob.arrayBuffer()
  else if (typeof DecompressionStream==='function') {
    const stream=blob.stream().pipeThrough(new DecompressionStream('gzip'))
    data=await new Response(stream).arrayBuffer()
  } else {
    const moduleUrl=new URL('/cad/inflate/fflate.module.js',manifest.url)
    const {gunzipSync}=await import(/* webpackIgnore: true */ moduleUrl.href)
    data=gunzipSync(new Uint8Array(await blob.arrayBuffer())).buffer
  }
  if(data.byteLength!==size) throw Error('资源长度不匹配')
  return data
}
