import { conductor } from './flow'
import { bays } from './routes'
import { idle } from './idle'
import * as T from 'three'
import { landscape } from './landscape'
import { valley } from './valley'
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
    view.compiling = root
    view.lines = []
    view.cancelUpload = idle(() => {
      view.ground = landscape(false,view.ratio<1)
      view.cancelUpload = idle(() => buildTerrain(view), 24)
    },24)
  })
}

function buildTerrain(view) {
  valley(view.ground,view.ratio < 1)
  view.cancelUpload = idle(() => {
    const root = view.compiling
    root.traverse(m => {
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      if (m.isInstancedMesh) {
        if (!m.boundingBox) m.computeBoundingBox()
      } else if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    })
    root.userData.shadowReady = true
    const { renderer, camera, scene } = view
    // Overlap the GPU linker with CPU work. Three polls program state until
    // linking completes, so disposal must also wait for these two promises.
    const rig = view.ground.getObjectByName('场站照明')
    scene.add(rig)
    try {
      view.linking = Promise.allSettled([
        renderer.compileAsync(root, camera, scene),
        renderer.compileAsync(view.ground, camera, scene)
      ])
    } finally {
      view.ground.add(rig)
    }
    view.cancelUpload = idle(() => stage(view), 24)
  }, 24)
}

function stage(view) {
  view.lines.push(conductor(bays[view.lines.length]))
  if (view.lines.length < bays.length) {
    view.cancelUpload = idle(() => stage(view), 24)
    return
  }
  view.linking.then(() => {
    if (view.stopped) return
    view.linking = null
    view.prepared = view.compiling
    view.compiling = null
    view.cancelUpload = idle(() => {
      upload(view)
      if (view.enter) view.cancelUpload = idle(() => view.enter?.(), 24)
    }, view.enter ? 24 : 350)
  })
}
