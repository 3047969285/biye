import * as T from 'three'

// A tapered trunk and several branches carry separate curved clusters.
// Every instance keeps its orientation as the observer walks around it.
export function copse(low) {
  const xyz=[],uv=[],indices=[]
  function branch(x,y,z,radius) {
    const start=xyz.length/3
    const sides=low ? 3 : 5
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides,c=Math.cos(a)*radius,s=Math.sin(a)*radius
      xyz.push(c,radius>.01 ? 0 : .27,s,x+c*.28,y,z+s*.28)
      uv.push(-1,0,-1,0)
      const k=start+2*i,n=start+2*((i+1)%sides)
      indices.push(k,n,k+1,n,n+1,k+1)
    }
  }
  branch(.012,.76,-.018,.017)
  const count=low ? 6 : 10
  for(let i=0;i<count;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    const f=i/(count-1),r=.19-.16*f*f
    const h=.46+.36*f,w=.21-.058*f
    if(i<(low ? 2 : 4)) branch(c*r,h,s*r,.008)
    const k=xyz.length/3
    xyz.push(c*(r+.085),h,s*(r+.085))
    uv.push(.5,.63)
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const d=r+v*.046
      xyz.push(c*d-s*u*w,h+v*(.215-.037*f)+u*.027,s*d+c*u*w)
      uv.push(.5+u*.31,.63+v*.366)
    }
    for(let j=0;j<4;j++) indices.push(k,k+1+j,k+1+(j+1)%4)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  return geometry
}
