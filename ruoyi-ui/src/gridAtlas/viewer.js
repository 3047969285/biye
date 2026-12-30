import { detail } from './detail'
import { landscape } from './landscape'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { assembly } from './kit'
import { yard, builders, prepareYard } from './yard'
import { play, preview, stopPreview } from './dynamics'
import { showcase } from './showcase'
import { navigation, frame, settle } from './motion'

import { clearSection, section } from './section'

function release(root) {
  detail(root, false)
  const items = new Set()
  root.traverse((m) => {
    if (!m.isMesh) return
    items.add(m.geometry)
    items.add(m.material)
    if (m.isInstancedMesh) items.add(m)
  })
  items.forEach((item) => item.dispose())
}

function describe(group) {
  const labels = []
  group.children.forEach((mesh) => {
    for (let i = 0; i < mesh.count; i++) labels.push(mesh.name)
  })
  return { type: group.userData.type, name: group.name, info: group.userData.info, count: labels.length, labels }
}

function lighting(renderer, scene) {
  const room = new RoomEnvironment()
  const pm = new T.PMREMGenerator(renderer)
  const env = pm.fromScene(room, 0.04)
  room.dispose()
  pm.dispose()
  scene.environment = env.texture
  scene.environmentIntensity = 0.59
  const key = new T.DirectionalLight(0xffe6c5, 2.16)
  const fill = new T.HemisphereLight(0xcbeaff, 0x18273b, 0.47)
  const rim = new T.DirectionalLight(0x6bcaff, 2.55)
  rim.position.set(-4, 3, -4)
  key.position.set(-5, 10, 6)
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -12, right: 12, bottom: -12, top: 12, near: 0.2, far: 35 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.011
  key.shadow.autoUpdate = false
  scene.add(key, rim, fill)
  return { env, key }
}

function createSurface(canvas, choose) {
  // Keep the final frame visible while the adjacent manual panel reflows and the camera is idle.
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene()
  const { env, key } = lighting(renderer, scene)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(32, 1, 0.01, 200)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.zoomSpeed = 0.65
  const view = { key, renderer, scene, camera, controls, canvas, choose }
  navigation(view)
  const tour = showcase(view, (dt) => preview(view, dt))
  const resize = observeSize(view)
  const unbind = bindPick(view)
  return { view, key, tour,
    dispose() {
      clearSection(view)
      play(view, null)
      view.tween = null
      resize.disconnect()
      unbind()
      tour.dispose()
      view.warm?.cancel()
      view.stopped = true
      view.stop()
      key.shadow.dispose()
      controls.dispose()
      if (view.garden) release(view.garden)
      if (view.root) release(view.root)
      env.dispose()
      renderer.dispose()
    }
  }
}

export function createViewer(canvas, choose) {
  const { view, key, tour, dispose } = createSurface(canvas, choose)
  const { renderer, camera, scene } = view
  return {
    redraw: view.invalidate,
    prepare() {
      if (!view.yard && !view.warm) view.warm = prepareYard()
    },
    present(enabled, next, kind) {
      if (kind !== view.previewKind) stopPreview(view)
      view.previewKind = kind
      tour.present(enabled, next)
    },
    snapshot(target) {
      target.width = canvas.width
      target.height = canvas.height
      view.controls.update(0)
      renderer.render(scene, camera)
      target.getContext('2d').drawImage(canvas, 0, 0)
    },
    load(type) {
      clearSection(view)
      replaceModel(view, type, key)
      return view.root.children.map((g) => (view.yard ? { type: g.userData.type } : describe(g)))
    },
    section(mode, percent) {
      key.shadow.needsUpdate = true
      section(view, mode, percent)
    },
    approachPart() {
      if (view.yard || !view.root) return
      view.arriving = true
      requestAnimationFrame(() => {
        if (!view.stopped && view.arriving && !view.yard) view.arrive()
      })
    },
    warn(branch) {
      view.warning = branch
      view.indicate?.(branch)
    },
    feed(mode) {
      if (view.feed) view.feed(mode)
    },
    run(type) {
      play(view, type)
    },
    show(explode, index, reset, sub, inside = false) {
      view.arriving = false
      clearSection(view)
      play(view, null)
      arrange(view, explode, index, reset, sub, inside)
    },
    dispose
  }
}

function replaceModel(view, type, key) {
  const { scene } = view
  play(view, null)
  view.tween = null
  clearPiece(view)
  view.active = null
  view.inside = false
  if (view.root) {
    scene.remove(view.root)
    release(view.root)
  }
  if (view.garden) {
    scene.remove(view.garden)
    release(view.garden)
    view.garden = null
  }
  view.yard = type === 'yard'
  view.root = view.yard ? (view.warm?.take() || yard()) : assembly(builders[type])
  if (view.yard) view.warm = null
  key.castShadow = view.renderer.getPixelRatio() >= 1
  if (!key.castShadow) detail(view.root, true)
  const span = view.yard ? 12 : 5.6
  Object.assign(key.shadow.camera, { left:-span, right:span, bottom:-span, top:span })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.needsUpdate = true
  view.root.traverse(m => {
    if (m.isMesh) m.castShadow = m.receiveShadow = true
  })
  if (view.yard) {
    view.garden = landscape()
    scene.add(view.garden)
  }
  scene.add(view.root)
  view.arriving = view.yard
  frame(view, true)
}

function clearPiece(view) {
  if (!view.piece) return
  view.root.remove(view.piece)
  view.piece = null
}

function inspectPiece(view, index, sub) {
  for (const mesh of view.root.children[index].children) {
    if (sub < mesh.count) {
      const detail = new T.Mesh(mesh.geometry, mesh.material)
      mesh.getMatrixAt(sub, detail.matrix)
      detail.matrix.decompose(detail.position, detail.quaternion, detail.scale)
      view.piece = detail
      view.root.add(detail)
      return
    }
    sub -= mesh.count
  }
}

function arrange(view, explode, index, reset, sub, inside) {
  if (view.yard) return
  const animate = index === null && view.active === null && !inside
  clearPiece(view)
  const initial = animate ? view.root.children.map((g) => g.position.clone()) : null
  view.active = index
  view.inside = inside
  view.root.children.forEach((group, i) => {
    for (const mesh of group.children) mesh.receiveShadow = true
    group.visible = inside ? group.userData.internal : sub == null && (index === null || index === i)
    group.position.copy(group.userData.axis).multiplyScalar(explode && index === null ? 1 : 0)
  })
  if (sub != null) inspectPiece(view, index, sub)
  view.key.shadow.needsUpdate = true
  frame(view, reset, initial)
}

function bindPick(view) {
  const { canvas, camera, scene, choose } = view
  const ray = new T.Raycaster()
  let start
  const down = (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : null
  }
  const up = (e) => {
    if (view.animate && !view.yard) return
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return
    const b = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height),
      camera
    )
    if (!view.root || view.piece) return
    const hit = ray
      .intersectObjects(
        view.root.children.filter((g) => g.visible),
        true
      )
      .find(
        (h) =>
          (!view.plane || view.plane.distanceToPoint(h.point) >= 0) &&
          (!view.shell || h.object.parent.userData.internal)
      )
    if (!hit || view.piece) return
    let group = hit.object.parent
    while (view.yard && group.parent !== view.root) group = group.parent
    const index = view.root.children.indexOf(group)
    if (index !== view.active) return choose(index)
    const before = group.children.slice(0, group.children.indexOf(hit.object))
    choose(
      index,
      before.reduce((n, m) => n + m.count, hit.instanceId)
    )
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointerup', up)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointerup', up)
  }
}

function observeSize(view) {
  const { canvas, renderer, camera } = view
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (view.root) {
      settle(view)
      frame(view, false)
      if (view.arriving) view.arrive()
    }
  })
  resize.observe(canvas)
  return resize
}
