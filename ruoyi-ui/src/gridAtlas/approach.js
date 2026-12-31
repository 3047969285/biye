import * as T from 'three'
import { tower } from './equipment'
import { bays, span, phases, tower as entry } from './routes'
import { elevation } from './valley'

// Scenic continuation only. Reuse the yard's actual terminal coordinates and tower dimensions.
export function approach(root) {
  const supports = [entry, ...[-30, -58, -86].map(z => ({x:entry.x, z, scale:1.06}))]
  const beams = [], lines = []
  tower({
    compact:true, part() {}, cyl() {},
    box(color,center,size,bevel,rotation) {
      const q = new T.Quaternion().setFromEuler(new T.Euler(...(rotation || [])))
      beams.push(new T.Matrix4().compose(new T.Vector3(...center),q,new T.Vector3(...size)))
    }
  })
  const steel = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x819094}),beams.length*(supports.length-1))
  let index=0
  for (const {x,z,scale} of supports.slice(1)) {
    const towerPose=new T.Matrix4().makeScale(scale,scale,scale).setPosition(x,elevation(x,z)+2.695*scale,z)
    for (const beam of beams) steel.setMatrixAt(index++,new T.Matrix4().multiplyMatrices(towerPose,beam))
  }
  for (const x of bays) for (const phase of phases) {
    let [a,b,c] = span(x,phase)[0][0]
    for (const {x:base,z,scale} of supports.slice(1)) {
      const u=base+Math.sign(x-entry.x)*1.47*scale
      const v=elevation(base,z)+(2.695-.36+(phase+1)*.95)*scale
      const at=t=>[a+(u-a)*t,b+(v-b)*t-2.18*t*(1-t),c+(z-c)*t]
      for (let i=0;i<12;i++) lines.push(...at(i/12),...at((i+1)/12))
      lines.push(u,v,z,u,v+.7*scale,z)
      a=u
      b=v
      c=z
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  steel.name='进线走廊'
  root.add(steel,new T.LineSegments(geo,new T.LineBasicMaterial({color:0x495763,transparent:true,opacity:.66})))
}
