import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const animated = new Set(['表针', '通信指示灯', '轴流风扇叶片', '悬垂绝缘子串', '光伏电池串'])

// 站坪使用世界尺度的碎石纹理，照片加载前保留程序纹理。
function gravel(material, stone, pit) {
  const surface = { wet:{value:0}, albedo:{value:null}, ready:{value:0} }
  material.userData.surface = surface
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms,surface)
    shader.vertexShader =
      'varying vec2 yardUv;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nyardUv = (instanceMatrix * vec4(position,1.)).xz;')
    shader.fragmentShader =
      'varying vec2 yardUv; uniform float wet; uniform sampler2D albedo; uniform float ready;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       vec2 p = floor(yardUv * 119.);
       float grain = fract(4375.14*sin(dot(p,vec2(41.35,71.51))));
       float amount = 1. - smoothstep(.008,.026,length(fwidth(yardUv)));
       float variation=sin(yardUv.x*3.+sin(yardUv.y*7.))*sin(yardUv.y*2.+yardUv.x);
       vec2 bay = vec2(abs(abs(yardUv.x+1.)-2.3),yardUv.y);
       vec2 pad = max(abs(bay-vec2(0.,2.55))-vec2(1.845,1.38),0.);
       vec2 wall = max(abs(yardUv-vec2(7.01,-3.45))-vec2(1.4,2.065),0.);
       vec2 aisle = max(abs(bay-vec2(0.,-3.))-vec2(1.55,.645),0.);
       vec2 switchBase = max(abs(bay-vec2(0.,-1.27))-vec2(1.55,.335),0.);
       float edge = min(min(length(pad),length(wall)),min(length(aisle),length(switchBase)));
       float occlusion = ${pit ? 'smoothstep(0.,.23,min(abs(bay.x-.866)-.16,1.36-abs(bay.y-2.55)))' : 'smoothstep(0.,.32,edge)'};
       ${pit ? `vec2 wheel=vec2(abs(bay.x-.866),abs(abs(bay.y-2.55)-.625));
       occlusion*=.48+.52*smoothstep(.77,1.47,length((bay-vec2(0.,2.55))*vec2(.82,1.12)));
       occlusion*=smoothstep(.06,.33,length(wheel));` : ''}
       float rock=dot(texture2D(albedo,yardUv*${pit ? ".57" : stone ? ".33" : "1.12"}).rgb,vec3(.24,.65,.11));
       diffuseColor.rgb*=mix(1.,${pit ? 'clamp(rock*5.2+.16,.22,2.)' : stone ? 'clamp(rock*3.1+.49,.54,1.56)' : 'clamp(rock*1.75+.72,.69,1.35)'},ready);
       float lane = abs(abs(yardUv.x+.795)-5.455);
       lane = min(lane,min(abs(yardUv.y-4.91),abs(yardUv.y+5.48)));
       float tire = 1.-smoothstep(.035,.16,abs(lane-.39));
       ${!stone && !pit ? 'diffuseColor.rgb *= 1.-.19*tire*(.75+.25*variation);' : ''}
       diffuseColor.rgb *= (.85 + variation*.062 + (grain - .5) * .72 * amount) * mix(.31,1.,occlusion);
       float damp=wet*smoothstep(-1.4,.68,variation+.21*grain);
       diffuseColor.rgb*=1.-.39*damp;`
      ).replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.19,damp*.87);`
      )
  }
}

// Diffuse dirt gathers at the foot of the plinth and beneath rain streaks.
// Surface variation is measured in station coordinates, including duplicated bays.
function exposed(shader) {
  shader.vertexShader = 'varying vec3 plant;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nplant=(modelMatrix*vec4(position,1.)).xyz;')
  shader.fragmentShader = 'varying vec3 plant;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    float s=plant.x*1.13+plant.z*.93;
    float wav=sin(s*9.+.4*sin(s*13.2))+sin(s*32.+plant.y*.42)*.35;
    vec3 cell=floor(plant*68.);
    float noise=fract(4375.14*sin(dot(cell,vec3(41.35,71.51,19.87))))-.5;
    float grain=noise*(1.-smoothstep(.017,.05,length(fwidth(plant))));
    float foot=1.-smoothstep(.05,.64,plant.y+.06*wav);
    float paint=1.-smoothstep(.48,.7,metalness);
    diffuseColor.rgb*=vec3(1.,.99,.95)*(.97+.125*grain+.038*wav*paint);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.625,.56),foot*paint);
    roughnessFactor=clamp(roughnessFactor+.08*foot+.055*grain+.018*wav,.16,1.);
  `)
}

function collect(mesh, batches) {
  const { material, geometry } = mesh
  const hex = material.color.getHex()
  if ([0x767d79,0x303a40,0x797670].includes(hex)) {
    const stone=material.color.getHex() === 0x767d79
    if (stone) mesh.name='站坪碎石'
    material.customProgramCacheKey = () => 'aggregate-' + hex
    gravel(material,stone,hex === 0x797670)
    return
  }
  if (animated.has(mesh.name) || mesh.count > 30) return
  const key = [material.metalness,material.roughness,material.clearcoat || 0].join('/')
  if (!batches.has(key)) batches.set(key, [])
  const transform = new T.Matrix4()
  const colors = new Float32Array(geometry.attributes.position.count * 3)
  for (let i = 0; i < colors.length; i += 3) material.color.toArray(colors, i)
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, transform)
    const copy = new T.BufferGeometry().copy(geometry)
    copy.boundingBox = copy.boundingSphere = null
    copy.applyMatrix4(transform)
    copy.setAttribute('color', new T.BufferAttribute(colors, 3))
    batches.get(key).push(copy)
  }
  mesh.removeFromParent()
  mesh.dispose()
}

// 在单个设备内合批，点击仍能定位到原来的设备。高重复数的构件保留实例化。
export function* batchGroup(group) {
    const type = group.userData.type
    const batches = new Map()
    let count = 0
    for (const child of [...group.children]) {
      if (++count % 12 === 0) yield
      if (child.isInstancedMesh) collect(child, batches)
      else if (!['操动机构与连杆', '隔离刀闸', '动静触头与喷口'].includes(child.name)) {
        for (const mesh of [...child.children]) collect(mesh, batches)
      }
    }
    for (const [key, copies] of batches) {
      const [metalness, roughness, glaze] = key.split('/').map(Number)
      const finish = {vertexColors:true,metalness,roughness}
      const material = glaze ? new T.MeshPhysicalMaterial({...finish,clearcoat:glaze,clearcoatRoughness:.15})
        : new T.MeshStandardMaterial(finish)
      yield
      if (!glaze) material.onBeforeCompile = exposed
      const merged = mergeGeometries(copies)
      merged.computeBoundingBox()
      merged.boundingSphere = merged.boundingBox.getBoundingSphere(new T.Sphere())
      copies.forEach((copy) => copy.dispose())
      const mesh = new T.Mesh(merged, material)
      mesh.name = type || group.name
      group.add(mesh)
    }
  return group
}
