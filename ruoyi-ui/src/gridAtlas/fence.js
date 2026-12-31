import * as T from 'three'

// The five runs share their post spacing, curb ends and mesh coordinates.
// Keep the vehicle entrance clear between the two masonry piers.
const runs = [
  [-8.85,8.85,-6.18,21], [-8.85,3.76,6.18,15], [5.63,8.85,6.18,4],
  [-6.18,6.18,-8.85,15,true], [-6.18,6.18,8.85,15,true]
]

export function fenceFrame(box) {
  for (const [start,end,line,bays,side] of runs) {
    const length=end-start, pitch=length/bays, mid=(start+end)/2
    const bar=(color,u,y,w,h,d)=>box(color,side?[line,y,u]:[u,y,line],side?[d,h,w]:[w,h,d],0)
    bar(0xa9acaa,mid,.038,length,.096,.136)
    bar(0x626862,mid,.087,length,.01,.114)
    for (const y of [.132,.58]) bar(0x465855,mid,y,length,.023,.026)
    for(let i=0;i<=bays;i++) {
      if (side && (i===0 || i===bays)) continue
      if (line===6.18 && (i===0 && start>0 || i===bays && end<4)) continue
      const u=start+i*pitch
      bar(0x384642,u,.1,.102,.016,.098)
      bar(0x465855,u,.36,.047,.52,.047)
      bar(0x303e39,u,.619,.056,.015,.056)
      for (const y of [.132,.58]) bar(0x78837d,u,y,.058,.035,.054)
      for (const s of [-1,1]) bar(0x78837d,u+s*.036,.111,.012,.012,.013)
    }
  }
}

// Integrate subpixel wires over a screen pixel. Five fixed panels share
// one draw call and progressively converge to their mean wire coverage.
export function weldedMesh() {
  const pos=[],uv=[],indices=[]
  for (const [start,end,line,bays,side] of runs) {
    const k=pos.length/3
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const x=start+u*(end-start),y=.132+.448*v
      pos.push(...(side?[line,y,x]:[x,y,line]))
      uv.push(u*bays*23,v*6)
    }
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({color:0x364b43,roughness:.64,metalness:.23,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  mat.defines.USE_UV=''
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',wireCoverage)
  }
  const mesh=new T.Mesh(geo,mat)
  mesh.name='焊接钢丝网'
  mesh.receiveShadow=true
  mesh.userData.openMesh=true
  mesh.raycast=()=>{} // Empty space between wires must not intercept equipment picks.
  return mesh
}

const wireCoverage=`
  #include <color_fragment>
  vec2 span=max(fwidth(vUv),vec2(.0001));
  vec2 width=vec2(.087,.043);
  vec2 dist=abs(fract(vUv+.5)-.5);
  vec2 coverage=clamp((.5*(width+span)-dist)/span,vec2(0.),min(width/span,vec2(1.)));
  coverage=mix(coverage,width,smoothstep(.45,1.,span));
  diffuseColor.a=1.-(1.-coverage.x)*(1.-coverage.y);
`
