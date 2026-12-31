import { selectTerrain } from './domestic'
import { bindRoad, roadMode } from './roadView'
import { replaceSlots, clearStation, stationHit } from './stationAssets'
import { atmosphere, signals } from './atmosphere'
import { nearest } from './placements'
import { outdoor } from './outdoor'
import { prepare } from './warmup'
import { detail } from './detail'
import { landscape } from './landscape'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { daylight, sun } from './daylight'
import { assembly, prepareAssembly } from './kit'
import { yard, builders, stationAnchor, prepareShadow } from './yard'
import { play, preview, stopPreview } from './dynamics'
import { showcase } from './showcase'
import { navigation, frame, settle, zoomTo, draw } from './motion'

import { clearSection, section } from './section'

function release(root) {
  detail(root, false)
  const items = new Set()
  root.traverse((m) => {
    if (!m.isMesh && !m.isLine) return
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
  const env = daylight(renderer)
  scene.environment = env.texture
  scene.environmentIntensity = 0.59
  const key = new T.DirectionalLight(0xffe9cd, 2.16)
  const fill = new T.HemisphereLight(0xcbeaff, 0x18273b, 0.47)
  const rim = new T.DirectionalLight(0xbad9f3, .82)
  rim.position.set(-4, 3, -4)
  key.position.set(-5, 10, 6)
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -12, right: 12, bottom: -12, top: 12, near: 0.2, far: 35 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.011
  key.shadow.autoUpdate = false
  scene.add(key, rim, fill)
  return { env, key, fill, rim }
}

function createSurface(canvas, choose) {
  // Keep the final frame visible while the adjacent manual panel reflows and the camera is idle.
  const economy = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: !economy, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, economy ? .88 : 2))
  const scene = new T.Scene()
  const { env, key, fill, rim } = lighting(renderer, scene)
  key.castShadow = !economy && renderer.getPixelRatio() >= 1
  renderer.shadowMap.enabled = key.castShadow
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const camera = new T.PerspectiveCamera(32, 1, 0.01, 200)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.zoomSpeed = 0.65
  const view = { fill, rim, key, renderer, scene, camera, controls, canvas, choose }
  navigation(view)
  const tour = showcase(view, (dt) => preview(view, dt))
  const resize = observeSize(view)
  const unbind = bindPick(view)
  return { view, key, tour,
    dispose() {
      clearStation(view)
      clearAsset(view)
      clearSection(view)
      play(view, null)
      view.tween = null
      resize.disconnect()
      unbind()
      tour.dispose()
      view.enter = null
      view.warm?.cancel()
      view.next?.cancel()
      view.cancelUpload?.()
      view.cancelFittings?.()
      clearTimeout(view.mapTimer)
      view.stopped = true
      view.stop()
      controls.dispose()
      if (view.linking) view.linking.then(() => releaseSurface(view, env))
      else releaseSurface(view, env)
    }
  }
}

function releaseSurface(view, env) {
  const { key, renderer } = view
  if (view.prepared) release(view.prepared)
  if (view.compiling) release(view.compiling)
  if (view.saved) release(view.saved.root)
  view.lines?.forEach(line => line.dispose())
  if (view.ground) release(view.ground)
  view.drops?.geometry.dispose()
  view.drops?.material.dispose()
  view.lights?.geometry.dispose()
  view.lights?.material.dispose()
  view.lights?.dispose()
  key.shadow.dispose()
  if (view.garden) release(view.garden)
  if (view.root) release(view.root)
  view.assets?.forEach(texture => { texture.image?.close?.(); texture.dispose() })
  env.dispose()
  renderer.dispose()
}

function preloading(view) {
  prepare(view)
  return {
    prefetch(type) {
      if (!type || !builders[type] || view.type === type || view.next?.type === type) return
      view.next?.cancel()
      view.next = {type,...prepareAssembly(builders[type])}
    },
    prepare: () => prepare(view),
    waitForYard(enter) {
      view.enter = null
      if (!enter || view.prepared || view.yard) return false
      view.enter = enter
      prepare(view)
      return true
    },
  }
}

function stationControls(view, canvas) {
  return {
    replaceSlots(signature,load,failed) { replaceSlots(view,signature,load,failed) },
    spread(amount,only) {
      if (!view.asset) return
      view.asset.expand(only < 0 ? amount : 0,only)
      if (only !== view.asset.isolated) zoomTo(view)
      else if (only < 0) frame(view,false)
      view.asset.isolated = only
      view.key.shadow.needsUpdate = true
      view.invalidate()
    },
    light(index, instant) { atmosphere(view,index,instant) },
    signals(rows) { signals(view,rows) },
    vantage(aerial, road = false) {
      if (!view.yard) return
      roadMode(view, road)
      view.aerial = aerial
      view.arriving = false
      zoomTo(view)
    },
    anchor(type, branch, slot) {
      const point = stationAnchor(type, branch, slot)
      if (!view.yard || !point || !view.garden) return
      point.project(view.camera)
      if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) return
      const rect = canvas.getBoundingClientRect()
      return {x:rect.left + (1+point.x)*rect.width/2, y:rect.top + (1-point.y)*rect.height/2}
    },
    mark(element, target) {
      view.marker = null
      if (!element || !target || !view.yard) return
      const origin = stationAnchor(target.type,0,target.slot)
      if (!origin) return
      const point = origin.clone()
      let previous = ''
      view.marker = () => {
        point.copy(origin).project(view.camera)
        const x = Math.round((1+point.x)*view.size.w/2)
        const y = Math.round((1-point.y)*view.size.h/2)
        const transform = Math.abs(point.z)>1 ? 'translateX(-200%)' : 'translate3d('+x+'px,'+y+'px,0)'
        if (previous !== transform) element.style.transform = previous = transform
      }
      view.invalidate()
    },
    warn(branch) {
      view.warning = branch
      view.indicate?.(branch)
    },
    feed(mode) {
      if (!view.yard || !view.feed) return
      view.feed(mode)
      view.selectedBay = mode
      view.arriving = false
      zoomTo(view)
    },
  }
}

export function createViewer(canvas, choose) {
  const { view, key, tour, dispose } = createSurface(canvas, choose)
  return {
    redraw: view.invalidate,
    ...preloading(view),
    present(enabled, next, kind) {
      if (kind !== view.previewKind) stopPreview(view)
      view.previewKind = kind
      tour.present(enabled, next)
    },
    snapshot(target) {
      view.controls.update(0)
      draw(view)
      target.width = canvas.width
      target.height = canvas.height
      target.getContext('2d').drawImage(canvas, 0, 0)
    },
    terrain(place,report) { selectTerrain(view,place,report) },
    load(type,place) {
      view.domestic=Boolean(place?.region || place?.site)
      clearSection(view)
      clearAsset(view)
      clearStation(view)
      replaceModel(view, type, key)
      return view.root.children.map((g) => (view.yard ? { type: g.userData.type } : describe(g)))
    },
    asset(asset, select) { mountAsset(view,asset,select) },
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
    ...stationControls(view, canvas),
    run(type) {
      play(view, type)
    },
    show(explode, index, reset, sub, inside = false) {
      view.arriving = false
      clearAsset(view)
      clearSection(view)
      play(view, null)
      if (view.yard && view.selectedBay) {
        view.selectedBay = 0
        zoomTo(view)
      }
      arrange(view, explode, index, reset, sub, inside)
    },
    dispose
  }
}

function configureCamera(view, type) {
  view.weather = view.falling = null
  if (view.drops) view.drops.visible = false
  if (view.lights) view.lights.count = 0
  view.key.color.setHex(0xffe9cd)
  view.fill.intensity = .47
  view.rim.intensity = .82
  view.marker = null
  view.yard = type === 'yard'
  view.selectedBay = 0
  view.aerial = false
  view.camera.fov = view.yard ? 44 : 32
  view.camera.near = view.yard ? .08 : .01
  view.camera.updateProjectionMatrix()
  roadMode(view, false)
  view.type = type
}

function setEnvironment(view) {
  const { scene, key } = view
  if (view.yard) {
    view.garden = view.ground || landscape(true,view.ratio<1)
    view.ground = null
    scene.add(view.garden)
    outdoor(view)
  }
  if (view.yard) key.position.copy(sun).multiplyScalar(13)
  else key.position.set(-5, 10, 6)
  scene.environmentIntensity = view.yard ? .53 : .72
  key.intensity = view.yard ? 2.38 : 2.19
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
    if (type === 'yard' && !view.yard) {
      for (const group of view.root.children) {
        group.visible = true
        group.position.set(0,0,0)
      }
      view.saved = {type:view.type, root:view.root}
    } else if (view.yard) view.prepared = view.root
    else release(view.root)
  }
  if (view.garden) {
    scene.remove(view.garden)
    view.ground = view.garden
    view.garden = null
  }
  configureCamera(view, type)
  if (view.yard) view.root = view.prepared || view.warm?.take() || yard()
  else {
    if (view.saved?.type === type) view.root = view.saved.root
    else if (view.next?.type === type) view.root = view.next.take()
    else view.root = assembly(builders[type])
    if (view.saved && view.root !== view.saved.root) release(view.saved.root)
    view.saved = null
  }
  view.next?.cancel()
  view.next = null
  if (view.yard) {
    view.cancelUpload?.()
    view.warm = view.prepared = null
  }
  detail(view.root, view.ratio < 1)
  const span = view.yard ? 12 : 5.6
  Object.assign(key.shadow.camera, { left:-span, right:span, bottom:-span, top:span })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.needsUpdate = true
  if (!view.root.userData.shadowReady) view.root.traverse(prepareShadow)
  setEnvironment(view)
  scene.add(view.root)
  view.arriving = view.yard
  frame(view, true)
}

function mountAsset(view,asset,select) {
  const bounds = new T.Box3().setFromObject(view.root)
  const scale = bounds.getSize(new T.Vector3()).length()/asset.bounds.getSize(new T.Vector3()).length()
  asset.root.position.sub(asset.bounds.getCenter(new T.Vector3())).multiplyScalar(scale)
    .add(bounds.getCenter(new T.Vector3()))
  asset.root.scale.multiplyScalar(scale)
  asset.root.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true })
  view.asset = asset
  asset.isolated = -1
  if (view.lights) view.lights.visible = false
  view.asset.select = select
  view.root.visible = false
  view.scene.add(asset.root)
  zoomTo(view)
  view.key.shadow.needsUpdate = true
  view.invalidate()
}

function clearAsset(view) {
  if (!view.asset) return
  view.scene.remove(view.asset.root)
  view.asset.dispose()
  view.asset = null
  if (view.lights) view.lights.visible = true
  view.root.visible = true
  view.key.shadow.needsUpdate = true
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
  if (index !== null) zoomTo(view)
  else frame(view, reset, initial)
}

function bindPick(view) {
  const { canvas, camera, scene, choose } = view
  const stopRoad = bindRoad(view)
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
    if (view.asset) return view.asset.select(view.asset.pick(ray))
    const hit = ray
      .intersectObjects(
        view.root.children.filter((g) => g.visible),
        true
      )
      .find(
        (h) =>
          h.object.parent.visible && (!view.plane || view.plane.distanceToPoint(h.point) >= 0) &&
          (!view.shell || h.object.parent.userData.internal)
      )
    const custom = stationHit(view,ray)
    if (custom && (!hit || custom.distance < hit.distance)) return choose(view.root.children.indexOf(custom.group),
      null,{x:e.clientX,y:e.clientY,installed:true,slot:custom.group.userData.slot})
    if (!hit || view.piece) return
    let group = hit.object.parent
    while (view.yard && group.parent !== view.root) group = group.parent
    const index = view.root.children.indexOf(group)
    if (view.yard) return choose(index, null, { x:e.clientX, y:e.clientY, slot:group.userData.slot || nearest(group.userData.type, hit.point) })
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
    stopRoad()
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointerup', up)
  }
}

function observeSize(view) {
  const { canvas, camera } = view
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    view.resize = {w,h}
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (view.root) {
      if (view.tween?.detail && view.tween.autoCamera) return zoomTo(view)
      settle(view)
      frame(view, false)
      if (view.arriving) view.arrive()
    }
  })
  resize.observe(canvas)
  return resize
}
