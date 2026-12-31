// Rebuild after changing the compact transformer. No GPU readback at runtime.
const fs = require('node:fs')
const path = require('node:path')
require('node:module').registerHooks({
  resolve(name,ctx,next) {
    return next(name.startsWith('./') && !path.extname(name) ? name+'.js' : name,ctx)
  }
})
const T = require('three')
const {assembly} = require('../src/gridAtlas/kit.js')
const {transformer} = require('../src/gridAtlas/transformer.js')
const root = assembly(transformer,true)
const size=64, stride=size*size, grid=new Uint8Array(stride*size)
const origin=new T.Vector3(2.65,1.84,2.65)
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),v=new T.Vector3()
function triangle() {
  const steps = Math.max(1,Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))*1.7))
  b.sub(a)
  c.sub(a)
  for (let y=0;y<=steps;y++) for (let x=0;x<=steps-y;x++) {
    v.copy(a).addScaledVector(b,x/steps).addScaledVector(c,y/steps)
    if (Math.min(v.x,v.y,v.z)>=0 && Math.max(v.x,v.y,v.z)<size)
      grid[Math.floor(v.x)+size*Math.floor(v.y)+stride*Math.floor(v.z)]=1
  }
}
const mat=new T.Matrix4()
root.traverse(mesh=>{
  if (!mesh.isInstancedMesh || mesh.name==='轴流风扇叶片') return
  const {index,attributes:{position}}=mesh.geometry
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,mat)
    for(let j=0;j<(index?.count||position.count);j+=3) {
      for(const [n,p] of [a,b,c].entries())
        p.fromBufferAttribute(position,index?index.getX(j+n):j+n).applyMatrix4(mat).add(origin).multiplyScalar(size/5.3)
      triangle()
    }
  }
})
// Fibonacci sphere. Attenuate near-field hits by distance and suppress self occlusion.
const directions=Array.from({length:48},(_,i)=>{
  const y=1-2*(i+.5)/48,r=Math.sqrt(1-y*y),angle=i*2.399963
  return [Math.cos(angle)*r,y,Math.sin(angle)*r]
})
function visibility(x,y,z) {
  let blocked=0
  for (const [dx,dy,dz] of directions) {
    for(let k=1;k<=12;k++) {
      const a=Math.round(x+dx*k),b=Math.round(y+dy*k),c=Math.round(z+dz*k)
      if (Math.min(a,b,c)<0 || Math.max(a,b,c)>=size) break
      if (!grid[a+b*size+c*stride]) continue
      blocked+=(13-k)/12
      break
    }
  }
  return Math.round(255*(1-blocked/directions.length))
}
const bytes=Buffer.alloc(grid.length)
for(let i=0;i<grid.length;i++) bytes[i]=visibility(i%size,Math.floor(i/size)%size,Math.floor(i/stride))
fs.writeFileSync('public/atlas/transformer.ao',bytes)
