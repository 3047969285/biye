import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { assembly } from './kit'
import { yard, builders } from './yard'
import { play } from './dynamics'

function release(root) {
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
  scene.environmentIntensity = 0.78
  const key = new T.DirectionalLight(0xfff3df, 1.8)
  key.position.set(5, 8, 4)
  const rim = new T.DirectionalLight(0x4ebdff, 3.9)
  rim.position.set(-4, 3, -4)
  scene.add(key, rim)
  return env
}

export function createViewer(canvas, choose) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene()
  const env = lighting(renderer, scene)
  const camera = new T.PerspectiveCamera(32, 1, 0.01, 200)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.zoomSpeed = 0.65
  const view = { renderer, scene, camera, controls, canvas, choose }
  const draw = () => {
    if (!view.framing) renderer.render(scene, camera)
  }
  controls.addEventListener('change', draw)
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (view.root) frame(view, false)
  })
  resize.observe(canvas)
  const unbind = bindPick(view)
  return {
    load(type) {
      play(view, null)
      cancelAnimationFrame(view.motion)
      clearPiece(view)
      view.active = null
      if (view.root) {
        scene.remove(view.root)
        release(view.root)
      }
      view.root = type === 'yard' ? yard() : assembly(builders[type])
      scene.add(view.root)
      frame(view, true)
      return view.root.children.map(describe)
    },
    run(type) {
      play(view, type)
    },
    show(explode, index, reset, sub) {
      play(view, null)
      arrange(view, explode, index, reset, sub)
    },
    dispose() {
      play(view, null)
      cancelAnimationFrame(view.motion)
      resize.disconnect()
      unbind()
      controls.dispose()
      if (view.root) release(view.root)
      env.dispose()
      renderer.dispose()
    }
  }
}

function frame(view, reset) {
  const { root, controls, camera, renderer, scene } = view
  const bounds = new T.Box3()
  root.children.filter((g) => g.visible).forEach((g) => bounds.expandByObject(g))
  const center = bounds.getCenter(new T.Vector3())
  const direction = reset ? new T.Vector3(4, 2.6, 7) : camera.position.clone().sub(controls.target)
  const extent = bounds.getSize(new T.Vector3())
  const span = Math.max(extent.y + 0.34 * extent.z, (extent.x + 0.36 * extent.z) / camera.aspect)
  const distance = span * 2.03 + extent.z * 0.18
  controls.target.copy(center)
  controls.minDistance = distance * 0.13
  controls.maxDistance = distance * 3
  camera.position.copy(center).addScaledVector(direction.normalize(), distance)
  view.framing = true
  controls.update()
  view.framing = false
  renderer.render(scene, camera)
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

function arrange(view, explode, index, reset, sub) {
  cancelAnimationFrame(view.motion)
  const animate = index === null && view.active === null && !reset && !matchMedia('(prefers-reduced-motion: reduce)').matches
  clearPiece(view)
  const initial = view.root.children.map((group) => group.position.clone())
  view.active = index
  view.root.children.forEach((group, i) => {
    group.visible = sub == null && (index === null || index === i)
    group.position.copy(group.userData.axis).multiplyScalar(explode && index === null ? 1 : 0)
  })
  if (sub != null) inspectPiece(view, index, sub)
  if (animate) transition(view, initial)
  else frame(view, reset)
}

function transition(view, initial) {
  const end = view.root.children.map((group) => group.position.clone())
  const start = performance.now()
  function move(time) {
    const t = Math.min(1, Math.max(0, (time - start) / 460))
    const weight = t * t * (3 - 2 * t)
    view.root.children.forEach((g, i) => g.position.lerpVectors(initial[i], end[i], weight))
    frame(view, false)
    if (t < 1) view.motion = requestAnimationFrame(move)
  }
  view.motion = requestAnimationFrame(move)
}

function bindPick(view) {
  const { canvas, camera, scene, choose } = view
  const ray = new T.Raycaster()
  let start
  const down = (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : null
  }
  const up = (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return
    const b = canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height), camera)
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.parent.visible)
    if (!hit || view.piece) return
    const group = hit.object.parent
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
