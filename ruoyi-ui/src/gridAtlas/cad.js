import * as T from 'three'

export function readDrawing(bytes,ext) {
  return new Promise((resolve,reject) => {
    const worker = new Worker(process.env.BASE_URL+'cad/read.js')
    const timer = setTimeout(() => finish({error:'工程文件解析超时'}),45000)
    function finish(data) {
      clearTimeout(timer)
      worker.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.onerror = () => finish({error:'工程文件解析器不可用'})
    worker.onmessage = e => finish(e.data)
    worker.postMessage({bytes,ext},[bytes])
  })
}

export function geometry({parts,skipped}) {
  const root = new T.Group()
  const groups = new Map()
  root.rotation.x = -Math.PI/2
  root.userData.skipped = skipped
  for (const p of parts) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(p.position,3))
    if (p.index) geo.setIndex(new T.BufferAttribute(p.index,1))
    if (p.normal) geo.setAttribute('normal',new T.BufferAttribute(p.normal,3))
    else if (!p.lines) geo.computeVertexNormals()
    const color = p.color ? new T.Color().fromArray(p.color) : new T.Color(0x90b2c9)
    const mesh = p.lines ? new T.LineSegments(geo,new T.LineBasicMaterial({color:0x80ece2}))
      : new T.Mesh(geo,new T.MeshStandardMaterial({color,metalness:.32,roughness:.46,side:T.DoubleSide}))
    let group = groups.get(p.name)
    if (!group || p.index) {
      group = new T.Group()
      group.name = p.name
      groups.set(p.name,group)
      root.add(group)
    }
    group.add(mesh)
  }
  return root
}

// Each translation is derived from the original assembly, never from the last slider value.
export function expansion(root) {
  const groups = root.children
  const center = new T.Box3().setFromObject(root).getCenter(new T.Vector3())
  root.worldToLocal(center)
  const rows = groups.map(group => {
    const point = new T.Box3().setFromObject(group).getCenter(new T.Vector3())
    const axis = root.worldToLocal(point).sub(center)
    return {group,start:group.position.clone(),axis}
  })
  return (fraction,only) => {
    rows.forEach(({group,start,axis},index) => {
      group.visible = only < 0 || only === index
      group.position.copy(start).addScaledVector(axis,fraction)
    })
  }
}
