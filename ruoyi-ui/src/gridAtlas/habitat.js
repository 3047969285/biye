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

// Irregular silhouettes, with darker interior leaves and sunlit tips.
export function foliage() {
  const geo = new T.IcosahedronGeometry(1, 1)
  const points = geo.attributes.position
  const tone = []
  for (let i=0; i<points.count; i++) {
    const x=points.getX(i), y=points.getY(i), z=points.getZ(i)
    const grain = Math.sin(19*x+3*z)*Math.cos(13*y-9*z)
    const r = 1 + .12*grain + .09*Math.sin(8*x+11*z)
    points.setXYZ(i,x*r,y*r,z*r)
    const light = .85+.36*y+.2*grain
    tone.push(light, light, light*.89)
  }
  geo.computeVertexNormals()
  geo.setAttribute('color',new T.Float32BufferAttribute(tone,3))
  const material = new T.MeshStandardMaterial({vertexColors:true,roughness:1})
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 leafPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nleafPos=position;')
    shader.fragmentShader = 'varying vec3 leafPos;\n' + shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 cell=floor(leafPos*40.);
      float leaf=fract(sin(dot(cell,vec3(17.4,9.2,6.1)))*4781.);
      diffuseColor.rgb*=mix(1.,.76+.48*leaf,1.-smoothstep(.02,.18,length(fwidth(leafPos))));
    `)
  }
  return { geometry: geo, material }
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

// Three overlapping whorls with uneven tips. One shared mesh for the whole belt.
export function firCrown() {
  const vertices = [], colors = []
  for (let tier = 0; tier < 3; tier++) {
    const radius = .235 - tier * .047
    const base = .18 + tier * .194
    for (let i = 0; i < 11; i++) {
      for (const j of [i, -1, (i + 1) % 11]) {
        const a = j * Math.PI * 2 / 11 + tier * .83
        const r = j < 0 ? 0 : radius * (1 + .12 * Math.sin(17 * j))
        const value = j < 0 ? 1.24 : .54 + .12 * tier + .08 * Math.sin(j)
        vertices.push(r * Math.cos(a), base + (j < 0 ? .435 : .039 * Math.sin(j * 5)), r * Math.sin(a))
        colors.push(value, value, value * .94)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
