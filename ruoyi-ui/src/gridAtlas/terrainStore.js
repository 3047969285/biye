// Local imports belong to the signed-in user and the full region/city/site key.
// Never send an operator's station terrain to a public mapping service.
export function localTerrain(key,data) {
  return new Promise((resolve,reject)=>{
    if (!key) return reject(new Error('未选定场站'))
    const request=indexedDB.open('atlas-site-relief',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('dem')
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error('地形库被占用'))
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('dem',data===undefined?'readonly':'readwrite')
      const store=tx.objectStore('dem')
      const result=data===undefined ? store.get(key) : data===null ? store.delete(key) : store.put(data,key)
      tx.oncomplete=()=>{db.close(); resolve(result.result)}
      tx.onabort=()=>{db.close(); reject(tx.error)}
    }
  })
}

export function checkTerrain(data,regional=false) {
  if(!(data instanceof ArrayBuffer) || data.byteLength!==(regional ? 9410 : 111362))
    throw Error('地形文件规格不符')
  const heights=new Int16Array(data)
  if(heights.some(h=>h < -500 || h>9000)) throw Error('高程超出范围')
  return heights
}
