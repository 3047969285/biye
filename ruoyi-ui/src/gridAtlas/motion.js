import { stepWind } from './breeze'
import { nearEquipment } from './closeFittings'
import { roadPose, stepRoad } from './roadView'
import { bays } from './routes'
import { detail } from './detail'
import { quality, bufferRatio, reduced } from './resolution'
import * as T from 'three'

export { reduced }

// Changing the drawing-buffer dimensions clears the canvas. Resize and paint
// together even if the page was backgrounded between layout and animation.
export function draw(view) {
  if (view.resize) {
    const {w,h} = view.resize
    view.resize = null
    view.size = {w,h}
    view.renderer.setDrawingBufferSize(w,h,bufferRatio(w,h,view.ratio))
  }
  if (view.yard) nearEquipment(view)
  view.renderer.render(view.scene,view.camera)
  if (view.size && view.marker) view.marker()
}

function updateScene(view,time,adapt) {
  const {controls}=view
  if (view.arriving && view.yard && !view.resize && view.size &&
      view.size.w === view.canvas.clientWidth && view.size.h === view.canvas.clientHeight) view.arrive()
  if (view.tween) advance(view, time)
  const walking = stepRoad(view,time,reduced)
  const windy=view.yard && stepWind(view,time,reduced())
  const moving = controls.update(view.turn(time))
  view.weather?.(time)
  view.falling?.(time)
  view.animate?.(time)
  // Idle wind frames are intentionally spaced out. Do not feed them
  // to the continuous-motion quality estimator as slow rendering.
  const busy=walking || view.weather || view.falling || view.animate || view.tween || controls.autoRotate || (moving && controls.enableDamping)
  balance(view, time, busy ? adapt(time) : undefined)
  return {busy,windy}
}

// Share a single draw per browser frame. Intro dismissal may deliver hidden and
// visible together, so use the latest observation. Assembly may also finish
// after the last resize. Start the fly-in once the canvas matches its viewport.
export function navigation(view) {
  const { controls, renderer } = view
  view.ratio = renderer.getPixelRatio()
  const adapt = quality(view.ratio)
  let queued = 0
  let visible = true
  let windTimer=0
  const invalidate = () => {
    if (visible && !document.hidden && !queued) queued = requestAnimationFrame(tick)
  }
  const interrupt = () => { if (view.tween) view.tween.autoCamera = false }
  function tick(time) {
    const {busy,windy}=updateScene(view,time,adapt)
    try { draw(view) } finally { queued = 0 }
    clearTimeout(windTimer)
    if (busy) invalidate()
    else if (windy && visible) windTimer=setTimeout(invalidate,view.ratio<1 ? 42 : 25)
  }
  controls.enableDamping = !reduced()
  controls.dampingFactor = 0.21
  controls.rotateSpeed = 0.76
  controls.addEventListener('change', invalidate)
  controls.addEventListener('start', interrupt)
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting
    if (visible) invalidate()
  })
  observer.observe(view.canvas)
  const resume = () => {
    if (document.hidden) return
    view.key.shadow.needsUpdate = true
    invalidate()
  }
  document.addEventListener('visibilitychange',resume)
  view.canvas.addEventListener('webglcontextrestored',resume)
  view.arrive = () => {
    view.arriving = false
    if (reduced()) return
    const goal = target(view, true)
    const start = view.yard ? new T.Vector3(-.13, 1, .61) : new T.Vector3(2, 2, 7)
    apply(view, goal.center, start.normalize(), goal.distance * (view.yard ? 1.21 : 1.36))
    view.tween = { goal, start: startPose(view, goal), groups: [], autoCamera: true, time: performance.now(), duration:view.yard ? 1120 : 880, arc:view.yard ? .056 : .024 }
    invalidate()
  }
  view.invalidate = invalidate
  view.stop = () => {
    document.removeEventListener('visibilitychange',resume)
    view.canvas.removeEventListener('webglcontextrestored',resume)
    observer.disconnect()
    clearTimeout(windTimer)
    cancelAnimationFrame(queued)
    controls.removeEventListener('change', invalidate)
    controls.removeEventListener('start', interrupt)
  }
}

// Keep the shader variant stable during zoom and resolution changes. Throttle shadow updates instead.
function balance(view, time, ratio) {
  const { controls, lastShadow = -Infinity } = view
  if (ratio) {
    view.ratio = ratio
    view.resize = view.resize || view.size
    if (!view.piece) detail(view.root, ratio < 1)
    view.key.shadow.needsUpdate = true
    view.canvas.closest('.atlas')?.classList.toggle('economy', ratio < 1)
  }
  const running = view.animate || (view.previewKind && controls.autoRotate)
  if (view.key.castShadow && ((running && time - lastShadow >= (view.ratio < 1 ? 320 : view.yard ? 160 : 100)) || (!running && view.moved))) {
    view.key.shadow.needsUpdate = true
    view.lastShadow = time
  }
  view.moved = Boolean(running)
}

function target(view, reset) {
  const { camera, root, controls } = view
  if (view.yard && view.road) {
    if (reset) return roadPose(view.selectedBay)
    const offset = camera.position.clone().sub(controls.target)
    return {center:controls.target.clone(), distance:offset.length(), dir:offset.normalize(), fov:camera.fov}
  }
  const bounds = new T.Box3()
  const subject = view.asset?.root || root
  if (view.asset) subject.updateMatrixWorld(true)
  for (const g of subject.children) if (g.visible) bounds.expandByObject(g)
  const size = bounds.getSize(new T.Vector3())
  if (view.yard) {
    const home = view.aerial ? new T.Vector3(2.15, 7.7, 8) : new T.Vector3(-4.1, 1.94, 10)
    const dir = reset ? home : camera.position.clone().sub(controls.target)
    const center = new T.Vector3(view.aerial ? 0 : -.75, view.aerial ? .42 : 1.63, view.aerial ? -.35 : 1.14)
    const width = (size.x + .38 * size.z) / camera.aspect
    const distance = Math.max(width, view.aerial ? 19 : 14) * 1.22 + size.z * .19
    const bay = !view.aerial && view.selectedBay
    if (bay) center.x = bays[bay-1]
    return {center, fov:44, dir:dir.normalize(), distance:distance * (bay ? .62 : view.aerial ? 1.07 : .78)}
  }
  const home = new T.Vector3(4, 2.6, 7)
  const dir = reset ? home : camera.position.clone().sub(controls.target)
  const width = (size.x + 0.36 * size.z) / camera.aspect
  const height = size.y + 0.34 * size.z
  const distance = Math.max(width, height) * 1.96 + size.z * 0.18
  if (view.active === null && !view.inside) {
    // 用默认俯视角下的投影高度定位底座，避免高柜穿过光圈。
    const projected = (0.95 * size.y + 0.28 * size.z) / (2 * distance * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))
    const offset = T.MathUtils.clamp(42 - projected * 50, 3, 23)
    view.canvas.parentElement.style.setProperty('--base-offset', offset + '%')
  }
  const center = bounds.getCenter(new T.Vector3())
  return { center, dir: dir.normalize(), distance }
}

function apply(view, center, dir, distance, fov) {
  const { camera, controls } = view
  if (fov && camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  if (view.yard && !view.road) {
    // Relax the horizon clamp until the eye has risen above the target.
    controls.maxPolarAngle = Math.max(.49*Math.PI,Math.acos(T.MathUtils.clamp(dir.y,-1,1)))
  }
  controls.minDistance = distance * 0.13
  controls.maxDistance = distance * 3
  controls.target.copy(center)
  camera.position.copy(center).addScaledVector(dir, distance)
}

function startPose(view, goal) {
  const center = view.controls.target.clone()
  const offset = view.camera.position.clone().sub(center)
  const distance = offset.length()
  const dir = offset.normalize()
  return { origin:view.camera.position.clone(), fov:view.camera.fov, center, distance, dir, turn: new T.Quaternion(), eye: new T.Vector3(), pivot: new T.Vector3(), rotation: new T.Quaternion().setFromUnitVectors(dir, goal.dir) }
}

// Retain the actual eye and orbit pivot as the starting pose of a detail shot.
export function zoomTo(view) {
  view.stopWalk?.()
  const goal = target(view, true)
  if (reduced()) return frame(view, true)
  const start = startPose(view,goal)
  view.tween = {goal,start,groups:[],autoCamera:true,time:performance.now(),duration:860,detail:true,arc:.032}
  view.invalidate()
}

export function frame(view, reset, initial = null) {
  const goal = target(view, reset)
  view.tween = null
  if (!initial || reduced()) {
    apply(view, goal.center, goal.dir, goal.distance, goal.fov)
  } else {
    const groups = view.root.children.map((g, i) => ({
      g,
      from: initial[i],
      to: g.position.clone(),
      delay: Math.min(0.19, g.userData.axis.length() * 0.045)
    }))
    view.tween = { goal, start: startPose(view, goal), groups, autoCamera: true, time: performance.now() }
    for (const step of groups) {
      step.g.position.copy(step.from)
      for (const mesh of step.g.children) mesh.receiveShadow = false
    }
  }
  view.invalidate()
}

function ease(t) {
  t = Math.max(0, Math.min(1, t))
  return t * t * t * (10 + t * (-15 + 6 * t))
}

// Credit at most two 60 Hz frames after a stall or a background tab resume.
export function progress(tween, time) {
  const delta = T.MathUtils.clamp(time - tween.time, 0, 1000 / 30)
  tween.time = Math.max(tween.time, time)
  tween.elapsed = (tween.elapsed || 0) + delta
  return Math.min(1, tween.elapsed / (tween.duration || 720))
}

function advance(view, time) {
  const { groups, start, goal, autoCamera } = view.tween
  const t = progress(view.tween, time)
  const weight = ease(t)
  for (const { g, from, to, delay } of groups) {
    g.position.lerpVectors(from, to, ease((t - delay) / (1 - delay)))
  }
  if (autoCamera) {
    const turn = start.turn.identity().slerp(start.rotation, weight)
    const center = start.pivot.lerpVectors(start.center, goal.center, weight)
    // Offset only the interior of the shot. Tangents vanish at both endpoints.
    const bend = (view.tween.arc || 0) * 16 * weight * weight * (1-weight) * (1-weight)
    const eye = start.eye.copy(start.dir).applyQuaternion(turn)
    eye.x += bend * goal.dir.z
    eye.z -= bend * goal.dir.x
    eye.normalize()
    const distance = start.distance * Math.pow(goal.distance / start.distance, weight)
    if (goal.road || (view.yard && start.fov > goal.fov)) {
      // Interpolate the eye separately so changing bays stays on the road.
      trackEye(start,goal,center,weight)
      center.addScaledVector(eye,-distance)
    }
    apply(view,center,eye,distance,T.MathUtils.lerp(start.fov,goal.fov ?? start.fov,weight))
  }
  if (t >= 1) settle(view)
}

// A resize or a simulation can interrupt the explosion before its last frame.
export function settle(view) {
  if (!view.tween) return
  for (const {g, to} of view.tween.groups) {
    g.position.copy(to)
    for (const mesh of g.children) mesh.receiveShadow = true
  }
  if (view.tween.groups.length) view.key.shadow.needsUpdate = true
  view.tween = null
}


// Move vertically clear of the equipment before crossing a bay from a free
// walk position. The usual entry from the front stays on a shallow arc.
function trackEye(start,goal,center,weight) {
  center.copy(goal.center).addScaledVector(goal.dir,goal.distance)
  const overYard = Math.min(start.origin.z,center.z)<4.55
  const acrossGate = (start.origin.x-3.76)*(center.x-3.76)<0
  if (overYard) {
    center.lerp(start.origin,1-ease((weight-.16)/.68))
    center.y += 5*ease(Math.min(weight,1-weight)*5)
  } else {
    center.lerp(start.origin,1-weight)
    if (start.fov!==goal.fov || acrossGate) center.y+=6*weight*(1-weight)
  }
}
