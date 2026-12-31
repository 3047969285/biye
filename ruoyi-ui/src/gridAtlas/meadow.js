import * as T from 'three'
import { elevation } from './valley'
import { breeze } from './breeze'

// Short fans of curved blades occupy the gap between the roadside tufts
// and the photo meadow. All fans share one geometry, one draw and one clock.
export function meadow(root,random,economy) {
  const points=[]
  for (let i=0;i<10;i++) {
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    const r=.12+random()*.73,h=.45+.55*random(),w=.021+.042*random()
    const edge=(d,y,side)=>[c*d+s*side*w,y,s*d-c*side*w]
    const l=edge(r,0,-1),b=edge(r,0,1),m=edge(r+.13,h*.67,-.49),n=edge(r+.13,h*.67,.49)
    points.push(...l,...b,...m,...m,...b,...n,...m,...n,...edge(r+.37,h,0))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const leaves=root.getObjectByName('远景林带').material.uniforms
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{windTime:root.userData.wind,grade:leaves.grade,sunDir:leaves.sunDir},
    vertexShader:`
      ${breeze}
      uniform vec3 sunDir;
      varying vec3 tint;
      void main(){
        vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 root=instanceMatrix[3].xyz;
        world=bend(world,root,position.y*position.y,instanceMatrix[1].y*.43,.41);
        float light=.48+.71*position.y+.21*sunDir.y;
        tint=instanceColor*light;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      uniform vec3 grade;
      void main(){
        gl_FragColor=vec4(tint*grade,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(geo,material,economy ? 770 : 2400)
  mesh.name='坡地草甸'
  const mat=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<mesh.count;i++){
    const x=(random()-.5)*39,z=9.5+random()**1.45*15
    const patch=.5+.29*Math.sin(x+z*.45)+.21*Math.sin(z*3.4+x*.71)
    const tuft=i%7===0
    const h=(.025+random()**1.6*.083)*(.61+patch)*(tuft ? 1.85 : 1)
    const w=(.09+h*(1.2+random()))*(tuft ? .52 : 1)
    mat.makeRotationY(random()*6.28).scale(scale.set(w,h,w)).setPosition(x,elevation(x,z)-.018,z)
    mesh.setMatrixAt(i,mat)
    mesh.setColorAt(i,tint.setRGB((tuft ? .19 : .132)+.067*patch,.147+.059*patch,.052+.026*patch))
  }
  root.add(mesh)
}
