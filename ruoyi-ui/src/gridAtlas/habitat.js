import * as T from 'three'
import { bays } from './routes'

// Soft ground contact under equipment, independent of the directional light's shadow map.
export function contact(root, trees) {
  const pads = [[7.01,-3.45,4.2,5.6],[7,1.13,4.2,2.7],[7,3.55,4.2,2.7],[-7.96,-2.3,1.9,3]]
  for (const x of bays) pads.push([x,2.55,5.2,4.3],[x,-3,4.4,2],[x,-1.27,4.4,1.5])
  for (const x of [-5.6,-1,3.6]) for (const z of [-4.19,.28]) pads.push([x,z,1.26,1.18])
  const shade = new T.InstancedMesh(new T.PlaneGeometry(), new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){vec2 q=v*v;float r=dot(q,q);gl_FragColor=vec4(.015,.037,.05,.54*(1.-smoothstep(.04,1.,r)));}`
  }), pads.length + trees.length)
  const m = new T.Matrix4()
  const add = (i,x,h,z,w,d) => shade.setMatrixAt(i,m.makeRotationX(-Math.PI/2)
    .scale(new T.Vector3(w,d,1)).setPosition(x,h,z))
  pads.forEach(([x,z,w,d],i) => add(i,x,.004,z,w,d))
  trees.forEach(({x,z,h},i) => add(i+pads.length,x,-.105,z,h*2.35,h*2.35))
  root.add(shade)
}

// Instance-local position keeps road grain fixed during camera movement.
export function paving() {
  const material = new T.MeshStandardMaterial({roughness:.94})
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 sitePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nsitePoint=(instanceMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader = 'varying vec3 sitePoint;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 uv=sitePoint.xz;
      float footprint=length(fwidth(uv));
      vec2 p=floor(uv*32.);
      float noise=fract(52.982*fract(dot(p,vec2(.06711,.00584))))-.5;
      float grain=noise*(1.-smoothstep(.012,.065,footprint));
      float grass=1.-step(-.09,sitePoint.y);
      float skirt=1.-smoothstep(-.17,-.11,sitePoint.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.069,.085,.099),skirt);
      float patches=sin(uv.x*3.5+sin(uv.y*5.))*cos(uv.y*2.-uv.x*.8);
      diffuseColor.rgb*=1.+grain*mix(.32,.63,grass)+patches*mix(.033,.14,grass);`)
  }
  return material
}

// Crossed crown sections retain depth from every azimuth, with a slight outward lean.
export function grove(count) {
  const vertices = [], uv = []
  for (let i=0;i<count;i++) {
    const angle = Math.PI*i/count
    const c = Math.cos(angle), s = Math.sin(angle)
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
      const lean = (i%2 ? -1 : 1)*v*.115
      vertices.push(c*(u-.5)-s*lean,v,s*(u-.5)+c*lean)
      uv.push(u,v)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('distant',new T.Float32BufferAttribute(new Float32Array(vertices.length/3).fill(count===1 ? 1 : 0),1))
  return geometry
}

// One instanced draw for dry seed heads and mixed grass at the edge of the access road.
export function verge(root, random, economy = false) {
  const points=[], colors=[]
  for (let i=0;i<10;i++) {
    const a = i*2.4
    const x = Math.cos(a), z = Math.sin(a)
    const h = .4+.6*random(), r = .3*random()
    points.push(x*r-.029*z,0,z*r+.029*x, x*r+.029*z,0,z*r-.029*x, x*(r+.45),h,z*(r+.45))
    colors.push(.75,.78,.62,.84,.87,.69,1.65,1.55,1.13)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const material = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const grass = new T.InstancedMesh(geometry,material,economy ? 1600 : 4800)
  const matrix = new T.Matrix4(), scale = new T.Vector3(), tint = new T.Color()
  for (let i=0;i<grass.count;i++) {
    const side = i%3===0
    const x = side ? (i%2 ? -1 : 1)*(9.44+random()*3.75) : random()*21-10.5
    const z = side ? random()*13-7 : 8.06+random()**2*3.7
    const mass = .5+.24*Math.sin(4*x+z)+.23*Math.cos(9*z-x)
    const h = .028+(.032+.085*mass)*random()
    matrix.makeRotationY(random()*6.28).scale(scale.set(h,h,h)).setPosition(x,-.131,z)
    grass.setMatrixAt(i,matrix)
    grass.setColorAt(i,tint.setHSL(.16+mass*.074,.29,.27+random()*.18))
  }
  grass.receiveShadow = true
  grass.name = '路肩草丛'
  root.add(grass)
}
