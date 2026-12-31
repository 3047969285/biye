import { steelFinish } from './siteAssets'
import { pavingMaterial } from './yardPbr'
import * as T from 'three'

const animated = new Set(['表针', '通信指示灯', '轴流风扇叶片', '悬垂绝缘子串', '光伏电池串'])

const families = new Map([
  [0x767d79,'gravel_stones'], [0x797670,'sump'], [0x303a40,'asphalt_02'],
  [0x96a0aa,'concrete_wall_004'], [0xa9acaa,'concrete_wall_004']
])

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
    // Fixed drainage paths fade below pixel size instead of sparkling in motion.
    vec3 face=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
    float vertical=1.-smoothstep(.38,.88,face.y);
    float pixel=length(fwidth(plant));
    float col=floor(s*25.);
    float seed=fract(sin(col*71.31)*4132.81);
    float line=abs(fract(s*25.)-.5+.18*seed+.047*wav);
    float seam=(1.-smoothstep(.015,.12+.15*seed,line))*smoothstep(.46,.95,seed)
      *(1.-smoothstep(.004,.023,pixel))*vertical;
    float run=seam*(1.-smoothstep(.01,.97,abs(plant.y-2.12+wav*.19)));
    float dust=clamp(.67*foot+.44*face.y+.11*wav,0.,1.);
    float scuff=abs(fract(plant.y*57.+.065*wav)-.5);
    float scrape=(1.-smoothstep(.01,.084,scuff))*smoothstep(.2,.47,noise)
      *(1.-smoothstep(.002,.008,pixel))*vertical;
    vec2 local=vec2(abs(abs(plant.x+1.)-2.3),abs(plant.z-2.55));
    float tank=(1.-smoothstep(1.17,1.42,local.x))*(1.-smoothstep(1.,1.41,local.y));
    float under=tank*(1.-smoothstep(.48,1.02,plant.y));
    float lip=tank*smoothstep(2.02,2.18,plant.y)*(1.-smoothstep(2.18,2.21,plant.y));
    diffuseColor.rgb*=1.-.39*under-.22*lip;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.68,.56),run);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.184,.136),.115*dust);
    diffuseColor.rgb+=vec3(.055,.053,.047)*scrape;
    roughnessFactor=clamp(roughnessFactor+.08*foot+.055*grain+.018*wav+.14*run+.15*dust-.16*scrape,.16,1.);
  `)
}

function collect(mesh, batches) {
  const { material, geometry } = mesh
  const hex = material.color.getHex()
  if (families.has(hex)) {
    if (hex === 0x767d79) mesh.name='站坪碎石'
    pavingMaterial(material,families.get(hex))
    return
  }
  if (mesh.name === '散热片') {
    mesh.material = material.clone()
    mesh.material.onBeforeCompile = pressedSteel
    return
  }
  if (animated.has(mesh.name) || mesh.count > 30) return
  const key = [material.metalness,material.roughness,material.clearcoat || 0].join('/')
  if (!batches.has(key)) batches.set(key, [])
  batches.get(key).push(mesh)
  mesh.removeFromParent()
}

// Static yard materials use world-space mapping. Write directly to one
// indexed buffer without cloning geometry, UVs and indices per instance.
export function* combineStatic(sources) {
  let vertices=0,indices=0
  for (const {geometry:g,count} of sources) {
    vertices+=g.attributes.position.count*count
    indices+=(g.index?.count ?? g.attributes.position.count)*count
  }
  const merged=new T.BufferGeometry()
  const xyz=new T.BufferAttribute(new Float32Array(vertices*3),3)
  const normals=new T.BufferAttribute(new Float32Array(vertices*3),3)
  const colors=new T.BufferAttribute(new Uint8Array(vertices*3),3,true)
  const elements=vertices>=65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  const transform=new T.Matrix4(),normalMatrix=new T.Matrix3(),v=new T.Vector3()
  let base=0,offset=0,budget=0
  for (const mesh of sources) {
    const {attributes:{position,normal},index}=mesh.geometry
    const [r,g,b]=mesh.material.color.toArray().map(value=>Math.round(value*255))
    for (let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,transform)
      normalMatrix.getNormalMatrix(transform)
      for (let j=0;j<position.count;j++) {
        v.fromBufferAttribute(position,j).applyMatrix4(transform)
        xyz.setXYZ(base+j,v.x,v.y,v.z)
        v.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix)
        normals.setXYZ(base+j,v.x,v.y,v.z)
        const c=(base+j)*3
        colors.array[c]=r
        colors.array[c+1]=g
        colors.array[c+2]=b
      }
      const length=index?.count ?? position.count
      for (let k=0;k<length;k++) elements[offset++]=base+(index ? index.getX(k) : k)
      base+=position.count
      if (base-budget>=4096) {
        budget=base
        yield
      }
    }
    mesh.dispose()
  }
  merged.setAttribute('position',xyz)
  merged.setAttribute('normal',normals)
  merged.setAttribute('color',colors)
  merged.setIndex(new T.BufferAttribute(elements,1))
  return merged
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
      if (type === 'transformer' && !glaze) steelFinish(material,exposed)
      else if (!glaze) material.onBeforeCompile = exposed
      const merged = yield* combineStatic(copies)
      merged.computeBoundingBox()
      merged.boundingSphere = merged.boundingBox.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(merged, material)
      mesh.name = type || group.name
      group.add(mesh)
    }
  return group
}

// Recesses between the pressed fins receive much less sky light than the
// rolled edges. The local position follows both mirrored radiator banks.
function pressedSteel(shader) {
  shader.vertexShader='varying vec3 fin; varying vec3 bank;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nfin=position; bank=(instanceMatrix*vec4(position,1.)).xyz;')
  shader.fragmentShader='varying vec3 fin; varying vec3 bank;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>', `
      float ridge=smoothstep(.232,.265,abs(fin.z));
      float flange=smoothstep(.766,.835,abs(fin.y));
      float cavity=.29+.65*max(ridge,flange);
      float dx=min(abs(bank.x+3.9816),abs(bank.x+3.0941));
      float rotor=1.-smoothstep(.27,.48,length(vec2(dx,bank.y-1.415)));
      float seam=1.-smoothstep(.003,.018,abs(abs(fin.y)-.58));
      float base=1.-smoothstep(-.83,-.52,fin.y);
      float streak=.5+.5*sin(111.*bank.x+.9*sin(23.*bank.x)+bank.y);
      float grime=clamp(.39*base+.33*seam+.18*streak+.13*rotor,0.,1.);
      float drain=smoothstep(.41,.79,abs(fin.y))*smoothstep(.6,.99,streak);
      outgoingLight*=mix(vec3(1.),vec3(.48,.39,.31),grime);
      outgoingLight*=mix(vec3(1.),vec3(.87,.68,.51),drain);
      outgoingLight*=cavity*(1.-.46*rotor);
      #include <opaque_fragment>`)
}
