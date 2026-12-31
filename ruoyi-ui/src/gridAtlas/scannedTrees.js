import * as T from 'three'
import scans from './wood'

// Wytham TLS was collected in winter. Only the branch paths come from the
// scans. Summer leaves use the existing atlas and the same world wind field.
export function crownGeometry(paths,low) {
  const points=[],uv=[],index=[]
  const nodes=paths.map(([x,y,z])=>new T.Vector3(x,y,z).multiplyScalar(.001))
  const axis=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  function ribbon(a,b,r,width) {
    const k=points.length/3
    for(const p of [a,b]) for(const sign of [-1,1]){
      const w=width*sign*(p===a ? 1 : .84)
      points.push(p.x+w*r.x,p.y+w*r.y,p.z+w*r.z)
      uv.push(-1,0)
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  paths.forEach(([,,,parent,load,tip],i)=>{
    const p=nodes[i]
    if(parent>=0 && (load>1 || !low)){
      const a=nodes[parent]
      axis.subVectors(p,a).normalize()
      right.set(axis.y,-axis.x,0)
      if(right.lengthSq()<.001) right.set(1,0,0)
      right.normalize()
      const width=.0024+.00153*Math.sqrt(load)
      ribbon(a,p,right,width)
      if(load>2) ribbon(a,p,up.crossVectors(axis,right).normalize(),width)
    }
    if(!tip) return
    for(let j=0;j<(low?1:2);j++){
      const angle=i*2.4+j*1.57
      const k=points.length/3,w=.105+.028*Math.sin(i*7.)
      for(const x of [-1,1]) for(const y of [-1,1]){
        points.push(p.x+w*x*Math.cos(angle),p.y+w*(.79*y+.14*x),p.z+w*x*Math.sin(angle)+.022*y)
        uv.push(.5+.31*x,.65+.32*y)
      }
      index.push(k,k+1,k+2,k+2,k+1,k+3)
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  return geo
}

export function scannedTrees(root,low,elevation) {
  const material=root.getObjectByName('远景林带').material
  const groups=[
    ['325','夏栎',[[-13,19,3.6],[11,23,3.3],[-21,10,3.7],[22,-10,3.6],[-31,21,4.2]]],
    ['833','槭树',[[9,17,3.1],[-17,-9,3.5],[16,22,3.7],[-13,25,3.9],[22,6,3.7]]],
    ['8138b','榛树',[[-10,16,1.8],[6,20,1.6],[13,13,2.1],[-19,14,1.7],[-13,-12,2.1]]]
  ]
  for(const [id,name,sites] of groups){
    const mesh=new T.InstancedMesh(crownGeometry(scans[id],low),material,low?3:sites.length)
    mesh.name=name
    const m=new T.Matrix4(),s=new T.Vector3(),tint=new T.Color()
    for(let i=0;i<mesh.count;i++){
      const [x,z,h]=sites[i]
      m.makeRotationY(i*2.4).scale(s.set(h,h,h)).setPosition(x,elevation(x,z)-.035*h,z)
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,tint.set(i%2?0x687844:0x4e6445))
    }
    root.add(mesh)
  }
}
