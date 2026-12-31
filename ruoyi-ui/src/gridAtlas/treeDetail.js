import * as T from 'three'

// Classify once by distance from the walkable perimeter. No swaps, buffer
// uploads or camera-facing rotations are needed while the observer moves.
function distance(m) {
  return Math.hypot(Math.max(0,Math.abs(m.elements[12])-8.85),Math.max(0,Math.abs(m.elements[14])-6.18))
}

export function poses(mesh,count=mesh.count) {
  return Array.from({length:count},(_,i)=>{
    const m=new T.Matrix4()
    mesh.getMatrixAt(i,m)
    return m
  })
}

export function treeBands(stand,count,forest,detailed) {
  const near=poses(stand,count)
  if(!detailed) return {near,detail:[]}
  near.sort((a,b)=>distance(a)-distance(b))
  const detail=near.splice(0,12)
  const far=poses(forest)
  const selected=far.filter(m=>m.elements[5]>1.6).sort((a,b)=>distance(a)-distance(b)).slice(0,16)
  const promoted=new Set(selected)
  const tint=new T.Color()
  let kept=0
  far.forEach((m,i)=>{
    if(promoted.has(m)) {
      m.elements[13]+=.055*m.elements[5]
      near.push(m)
    } else {
      forest.getColorAt(i,tint)
      forest.setMatrixAt(kept,m)
      forest.setColorAt(kept++,tint)
    }
  })
  forest.count=kept
  forest.instanceMatrix.needsUpdate=forest.instanceColor.needsUpdate=true
  return {near,detail}
}
