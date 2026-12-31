import * as T from 'three'

// Angular samples of the ridgeline in pasture_6144, measured on a 990 x 330
// preview. The third column is an artistic depth in station units, not DEM data.
const profile = [
  [0,186,390],[66,190,430],[128,208,610],[214,219,780],[274,238,1600],
  [330,219,970],[367,192,740],[439,176,820],[499,184,880],[570,171,710],
  [621,184,690],[690,210,810],[767,226,1550],[809,210,650],[890,201,490],
  [954,185,395],[990,186,390]
]
export const foothillDepth=360

// Encode inverse range in homogeneous coordinates. The sky has zero
// parallax and the lower edge meets the same foothills as the terrain.
export function reliefSky(low) {
  const mesh=new T.SphereGeometry(1,low ? 80 : 160,low ? 40 : 80)
  const p=mesh.attributes.position
  const inv=new T.Float32BufferAttribute(new Float32Array(p.count),1)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const u=(Math.atan2(-x,z)/(2*Math.PI)+.5)*990
    const v=247.5-Math.asin(T.MathUtils.clamp(y,-1,1))*495/Math.PI
    const k=profile.findIndex(a=>a[0]>=u)
    const [a,h,r]=profile[Math.max(0,k-1)]
    const [b,j,s]=profile[Math.max(1,k)]
    const t=T.MathUtils.smoothstep(u,a,b)
    const crest=T.MathUtils.lerp(h,j,t)
    const ridge=T.MathUtils.lerp(r,s,t)
    const mountain=T.MathUtils.smoothstep(v,crest-14,crest+2)
    const foot=T.MathUtils.smoothstep(v,crest,247.5)
    inv.setX(i,T.MathUtils.lerp(mountain/ridge,1/foothillDepth,foot))
  }
  mesh.setAttribute('inverseRange',inv)
  return mesh
}
