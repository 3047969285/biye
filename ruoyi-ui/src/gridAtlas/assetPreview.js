import { geometry, readDrawing, expansion } from './cad'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export function checkAsset(bytes) {
  const data = new DataView(bytes)
  if (bytes.byteLength > 8388608 || data.getUint32(0,true) !== 0x46546c67 ||
      data.getUint32(8,true) !== bytes.byteLength) throw Error('无效 GLB')
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,data.getUint32(12,true))))
  if ([...doc.buffers || [],...doc.images || []].some(r => r.uri != null)) throw Error('请内嵌所有模型资源')
  if (!doc.meshes?.length || doc.nodes.length > 5000 ||
      doc.accessors.reduce((n,a) => n + a.count,0) > 5000000) throw Error('模型复杂度超限')
}

function release(scene) {
  const objects = new Set()
  scene.traverse(m => {
    if (m.geometry) objects.add(m.geometry)
    for (const mat of [].concat(m.material || [])) {
      objects.add(mat)
      Object.values(mat).filter(t => t?.isTexture).forEach(t => objects.add(t))
    }
  })
  objects.forEach(o => { o.image?.close?.(); o.dispose() })
}

async function glb(bytes) {
  checkAsset(bytes)
  const manager = new T.LoadingManager()
  manager.setURLModifier(url => {
    if (!url.startsWith('blob:')) throw Error('不允许外部加载')
    return url
  })
  const {scene:root} = await new GLTFLoader(manager).parseAsync(bytes,'')
  return root
}

export async function preview(bytes,name = 'model.glb') {
  const ext = name.split('.').pop().toLowerCase()
  const root = ext === 'glb' ? await glb(bytes) : geometry(await readDrawing(bytes,ext))
  const bounds = new T.Box3().setFromObject(root)
  const radius = bounds.getSize(new T.Vector3()).length()/2
  if (!Number.isFinite(radius) || !radius) { release(root); throw Error('无有效几何体') }
  return {
    root, bounds, components:root.children.map((child,i) => child.name || '部件 '+(i+1)),
    expand:expansion(root), dispose:() => release(root),
    pick(ray) {
      ray.params.Line.threshold = .025
      let node = ray.intersectObjects(root.children.filter(g => g.visible),true)[0]?.object
      const path = []
      while (node && node !== root) {
        if (node.name) path.unshift(node.name)
        node = node.parent
      }
      return path
    }
  }
}
