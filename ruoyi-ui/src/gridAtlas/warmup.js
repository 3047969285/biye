import { idle } from './idle'
import * as T from 'three'
import { landscape } from './landscape'
import { prepareYard } from './yard'

// Submit station buffers and shader variants to the same WebGL context without
// overwriting the visible preview. A zero-area scissor suppresses all pixel writes.
function upload(view) {
  const {renderer, scene, prepared, ground, root} = view
  if (!prepared || view.stopped || view.yard || !root || view.plane || document.hidden) return
  const clip = renderer.getScissor(new T.Vector4())
  const enabled = renderer.getScissorTest()
  const camera = new T.OrthographicCamera(-16,16,16,-16,.1,70)
  camera.position.set(0,18,20)
  camera.lookAt(0,0,0)
  const visible = root.visible
  const update = view.key.shadow.needsUpdate
  try {
    root.visible = false
    scene.add(prepared,ground)
    renderer.setScissor(0,0,0,0)
    renderer.setScissorTest(true)
    view.key.shadow.needsUpdate = false
    renderer.render(scene,camera)
  } finally {
    view.key.shadow.needsUpdate = update
    renderer.setScissor(clip)
    renderer.setScissorTest(enabled)
    scene.remove(prepared,ground)
    root.visible = visible
  }
}

export function prepare(view) {
  if (view.stopped || view.yard || view.prepared || view.warm) return
  view.warm = prepareYard(root => {
    view.prepared = root
    view.ground = landscape()
    root.traverse(m => {
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      if (m.isInstancedMesh) m.computeBoundingBox()
      else if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    })
    if (view.enter) {
      view.cancelUpload = idle(() => view.enter?.(), 24)
      return
    }
    const { renderer, camera, scene } = view
    renderer.compile(root,camera,scene)
    renderer.compile(view.ground,camera,scene)
    view.cancelUpload = idle(() => upload(view),350)
  })
}
