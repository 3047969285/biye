import * as T from 'three'
import { copse } from './copse'

// Fixed, shallow folds carry four photographic tree projections. The three
// intersecting planes keep their azimuth even when walking past a grove.
function foliage() {
  const points=[],uv=[],index=[]
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,c=Math.cos(a),s=Math.sin(a)
    const k=points.length/3
    for(const x of [-.5,0,.5]) for(const y of [0,1]){
      const dz=x===0 ? .112 : -.048
      points.push(x*c-dz*s,y,x*s+dz*c)
      uv.push(x+.5,y)
    }
    for(const j of [k,k+2]) index.push(j,j+2,j+1,j+1,j+2,j+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  return geo
}

const rockShaders={
  vertexShader:`
    varying vec3 point,tint,face;
    void main(){
      vec3 p=position;
      float seed=instanceMatrix[3].x*3.16;
      p*=.92+.13*sin(dot(p,vec3(7.,13.,5.))+seed);
      p.y=min(p.y,.63+.18*p.x)+p.z*.17;
      point=(instanceMatrix*vec4(p,1.)).xyz;
      tint=instanceColor*(.7+.54*p.y);
      face=normalize(mat3(instanceMatrix)*normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
    }`,
  fragmentShader:`
    varying vec3 point,tint,face;
    uniform vec3 grade,sunDir;
    uniform sampler2D albedo,rockMap;
    uniform float rockReady;
    uniform float cloud,ready;
    void main(){
      vec3 n=normalize(cross(dFdx(point),dFdy(point)));
      n=normalize(mix(n,normalize(face),.48));
      vec2 uv=point.xz+point.y*vec2(.71,1.3);
      vec3 grain=texture2D(albedo,uv*.33).rgb;
      vec3 detail=texture2D(rockMap,uv*.96).rgb;
      vec2 relief=detail.rg*2.-1.;
      n=normalize(n+rockReady*.82*vec3(relief.x,0.,relief.y));
      float dust=mix(texture2D(albedo,uv*1.73).g,detail.b*.72,rockReady);
      float speckle=mix(1.,clamp(.36+grain.g*3.4+dust,.44,1.61),ready);
      vec3 stone=mix(tint,tint*vec3(.61,.85,.39),smoothstep(.12,.33,grain.g)*max(0.,face.y)*ready);
      float light=.44+.77*max(0.,dot(n,sunDir));
      float mist=1.-exp(-.0028*max(0.,distance(cameraPosition,point)-7.));
      gl_FragColor=vec4(mix(stone*speckle*mix(light,.82,cloud),vec3(.44,.54,.65),mist)*grade,1.);
      #include <colorspace_fragment>
    }`
}

export function foothills(root,low,ground,elevation,serviceZ) {
  let seed=39237
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const clusters=[],rocks=[],scrub=[]
  const pose=new T.Matrix4(),scale=new T.Vector3()
  function place(list,x,z,width,height,depth,color,burial){
    if(Math.abs(z-serviceZ(x))<1.32+width*.36 || (z<0 && Math.abs(x+1)<4.4)) return
    if(Math.max(Math.abs(x),Math.abs(z))>67) return
    pose.makeRotationY(rand()*Math.PI*2).scale(scale.set(width,height,depth))
    pose.setPosition(x,elevation(x,z)-height*burial,z)
    list.push([pose.clone(),color])
  }
  // Staggered stands leave a low, winding opening toward the ridge.
  for(const [cx,cz,r,peak] of [
    [-19,26,9,3.3],[15,29,8,3.1],[-31,37,15,5],[-16,47,12,2.85],
    [14,56,10,2.45],[30,44,15,4.8],[46,25,14,5],[-49,20,15,4.6],
    [-54,-14,14,4.4],[50,-19,15,5.3],[-40,-40,13,4],[34,-47,15,4.3],
    [-13,-51,12,3.5],[12,-39,9,4.4],[-46,58,12,5.6],[49,57,14,5.2]
  ]){
    for(let i=0;i<r*5;i++){
      const a=rand()*6.28,f=Math.sqrt(rand())
      const x=cx+r*f*Math.cos(a),z=cz+r*.68*f*Math.sin(a)+1.2*Math.sin(.68*x)
      const h=peak*(1.2-.52*f)*(.66+.61*rand())
      const w=h*(1.06+.62*rand())
      if((!low || i%2===0) && !(z>32 && x> -6 && x<7)) place(clusters,x,z,w,h,w,[0x5e7744,0x324d43,0x778353,0x536747][i%4],.06)
    }
  }
  for(const [x,z] of [[-7,15],[-12,13],[5,17],[9,15],[-2,28],[16,21],[-24,18],[29,8],[-24,-12],[19,-16]]){
    for(let j=0;j<(low?9:13);j++){
      const u=x+(rand()-.5)*7,v=z+(rand()-.5)*3
      const h=.34+rand()**1.5*.91
      place(scrub,u,v,2.6*h,h,1.77*h,j%3?0x8a913b:0x46582f,.26)
      if(j%2===0){
        const w=.085+rand()**2*.49
        place(rocks,u+.72,v-.91,w,w*(.42+.51*rand()),w*.81,j%4?0x89857a:0x747364,.14)
      }
    }
  }
  const {grade,sunDir,cloud}=ground
  const stone=new T.ShaderMaterial({
    ...rockShaders,uniforms:{grade,sunDir,cloud,albedo:{value:null},ready:{value:0},rockMap:{value:null},rockReady:{value:0}}
  })
  for(const [name,items,geo,material] of [
    ['山麓林丛',clusters,foliage(),root.getObjectByName('远景林带').material],
    ['林缘灌丛',scrub,copse(true),root.getObjectByName('远景林带').material],
    ['坡地岩群',rocks,new T.IcosahedronGeometry(1,low?1:2),stone]
  ]){
    const mesh=new T.InstancedMesh(geo,material,items.length)
    mesh.name=name
    const tint=new T.Color()
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.set(c))})
    root.add(mesh)
  }
}
