// node scripts/field-models.mjs <directory of the sources listed in public/atlas/SOURCES.md>
import fs from 'node:fs'
import path from 'node:path'
import occt from 'occt-import-js'
import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

const read = name => fs.readFileSync(path.join(process.argv[2],name))
const engine = await occt()
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
async function save(scene,name) {
  const bytes = await new GLTFExporter().parseAsync(scene,{binary:true})
  fs.writeFileSync('public/atlas/'+name+'.glb',Buffer.from(bytes))
}

function cad(name) {
  const data = engine.ReadStepFile(read(name+'.step'),{
    linearUnit:'millimeter',linearDeflectionType:'absolute_value',linearDeflection:.12,angularDeflection:.38
  })
  if (!data.success) throw Error(name)
  return data.meshes.map(part => {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(part.attributes.position.array,3))
    geo.setIndex(part.index.array)
    if (part.attributes.normal) geo.setAttribute('normal',new T.Float32BufferAttribute(part.attributes.normal.array,3))
    else geo.computeVertexNormals()
    return geo
  })
}

function add(scene,name,geometry,color,position,metalness=.32) {
  const item = new T.Mesh(geometry,new T.MeshStandardMaterial({color,metalness,roughness:.46}))
  item.position.fromArray(position)
  item.name = name
  scene.add(item)
  return item
}

const button = cad('green')[0].translate(-18,-54,13.5).rotateX(Math.PI/2)
const colors = []
const point = new T.Vector3()
for (let i=0;i<button.attributes.position.count;i++) {
  const {z} = point.fromBufferAttribute(button.attributes.position,i)
  const c = new T.Color(z>=11 ? 0x158d62 : z>=1 ? 0xb9c1bf : 0x353b43)
  colors.push(c.r,c.g,c.b)
}
button.setAttribute('color',new T.Float32BufferAttribute(colors,3))
const single = new T.Scene()
add(single,'按钮组件',button,0xffffff,[0,0,0]).material.vertexColors=true
await save(single,'pushbutton')

const cabinet = new T.Scene()
add(cabinet,'安装背板',new T.BoxGeometry(316,302,4),0x637079,[0,0,-3])
const names = ['风扇外框','电源上盖','电源底壳','电路板','接线端子']
cad('psu').forEach((geo,i)=>{
  geo.translate(-78,65,-1040).rotateZ(-Math.PI/2).rotateX(-Math.PI/2)
  add(cabinet,i<9 ? '风轮构件'+(i+1) : names[i-9],geo,
    i<10 ? 0x31373c : [0xd5dbdc,0xa2aeb2,0x286853,0x403c35][i-10],[-79,0,0],i<10||i>11 ? .08 : .62)
})
const breaker=cad('mcb')
for (const y of [66,-36]) {
  add(cabinet,'导轨 '+y,new T.BoxGeometry(132,35,8),0xa0a6a6,[76,y,4])
  for (let j=0;j<5;j++) {
    const unit = new T.Group()
    unit.name = '微型断路器 '+((y>0?1:6)+j)
    unit.position.set(40+18*j,y,8)
    breaker.forEach((geo,i)=>add(unit,['壳体','拨杆','卡扣','上端子','下端子'][i],geo,
      [0xedeadf,0x364656,0x616363,0x8a8375,0x8a8375][i],[0,0,0],i<3?.05:.57))
    cabinet.add(unit)
  }
}
add(cabinet,'按钮安装板',new T.BoxGeometry(129,44,3),0x526475,[76,-116,56])
for (const x of [37,76,115]) {
  const key = single.children[0].clone()
  key.name='按钮 '+x
  key.position.set(x,-116,58)
  cabinet.add(key)
}
for (const obj of cabinet.children) {
  obj.scale.multiplyScalar(.001)
  obj.position.multiplyScalar(.001)
}
await save(cabinet,'control-panel')

const plant = JSON.parse(read('shrub_02.gltf'))
const raw = read('shrub_02.bin')
function values(index) {
  const a=plant.accessors[index],v=plant.bufferViews[a.bufferView]
  const bytes=raw.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
  const type=a.componentType===5123 ? Uint16Array : Float32Array
  return new type(bytes.buffer,bytes.byteOffset,bytes.byteLength/type.BYTES_PER_ELEMENT)
}
const scene = new T.Scene()
for (const i of [1,3]) {
  const prim = plant.meshes[i].primitives[0]
  const geo=new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(values(prim.indices),1))
  for (const [key,label] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv'}))
    geo.setAttribute(label,new T.BufferAttribute(values(prim.attributes[key]),label==='uv'?2:3))
  geo.applyQuaternion(new T.Quaternion().fromArray(plant.nodes[i].rotation))
  geo.computeBoundingBox()
  const box=geo.boundingBox,center=box.getCenter(new T.Vector3())
  const h=box.max.y-box.min.y
  geo.translate(-center.x,-box.min.y,-center.z).scale(1/h,1/h,1/h)
  add(scene,'shrub'+i,geo,0xffffff,[0,0,0])
}
await save(scene,'shrub')
