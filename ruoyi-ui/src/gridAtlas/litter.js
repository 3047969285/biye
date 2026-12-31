import * as T from 'three'
import { elevation, serviceZ } from './valley'

// Fixed clusters of curled leaves, irregular pebbles and seed heads.
// Batch all three into one buffer, with the underside buried in the turf.
export function litter(root,random,low) {
  const positions=[],colors=[],indices=[]
  const tint=new T.Color()
  // Three narrow, leaning blades meet at a buried root.
  function straw(x,z,r,a,h) {
    for(let j=0;j<3;j++){
      const k=positions.length/3
      const c=Math.cos(a+2.4*j),s=Math.sin(a+2.4*j),w=.006
      const y=r*(.72+.51*random())
      positions.push(x-s*w,h-.009,z+c*w,x+s*w,h-.009,z-c*w,
        x+c*.24*r,h+y*.69,z+s*.24*r,x+c*.63*r,h+y,z+s*.63*r)
      colors.push(.06,.052,.016,.09,.08,.02,.21,.177,.062,.34,.26,.11)
      indices.push(k,k+1,k+2,k+2,k+1,k+3)
    }
  }
  function piece(x,z,r,kind) {
    const start=positions.length/3
    const angle=random()*6.28,c=Math.cos(angle),s=Math.sin(angle)
    const h=elevation(x,z)
    if(kind===2) return straw(x,z,r*1.65,angle,h)
    r*=kind===1 ? .74 : .68
    const y=kind===1 ? r*.32 : r*.12
    tint.setHex([0x99743b,0x898274][kind]).multiplyScalar(.6+random()*.7)
    positions.push(x,h+y,z)
    colors.push(tint.r,tint.g,tint.b)
    for(let j=0;j<5;j++) {
      const a=j*1.256637
      const u=Math.cos(a)*r,v=Math.sin(a)*r*(kind===1 ? .79 : .36)
      const dx=c*u-s*v,dz=s*u+c*v
      const rise=kind===0 ? u*u/r*.26 : -.1*r
      positions.push(x+dx,h+rise,z+dz)
      colors.push(.58*tint.r,.57*tint.g,.52*tint.b)
      indices.push(start,start+1+(j+1)%5,start+1+j)
    }
  }
  for(let i=0;i<(low ? 48 : 132);i++) {
    const side=i%3
    const x=side ? (side===1 ? -1 : 1)*(9.63+random()*3.6) : random()*22-11
    const z=side ? random()*11.5-6 : 8.46+random()*3.6
    const kind=i%5===0 ? 2 : random()<.51 ? 1 : 0
    for(let j=0;j<7;j++){
      const u=x+random()*.78-.39,v=z+random()*.78-.39
      if(Math.abs(v-serviceZ(u))<.94 || (Math.abs(u)<9.47 && v<8.05)) continue
      piece(u,v,.021+random()**2*.067,kind)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.name='林下落叶与碎石'
  mesh.receiveShadow=true
  root.add(mesh)
}
