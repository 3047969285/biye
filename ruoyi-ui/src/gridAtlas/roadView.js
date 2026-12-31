import { keyboard, slide, stride } from './walk'
import * as T from 'three'

// Keep the eye on the service road. Orbiting around a transformer from here
// would take the camera through the firewall and the sump.
export function roadPose(bay) {
  const right = bay === 2
  const eye = new T.Vector3(right ? 4.14 : -6.46, .96, 5.4)
  const center = new T.Vector3(right ? .04 : -2.7, 1.54, 2.68)
  const dir = eye.sub(center)
  return { center, distance:dir.length(), dir:dir.normalize(), fov:61, road:true }
}

export function roadMode(view, active) {
  view.stopWalk?.()
  view.road = active
  view.walk = null
  view.controls.enabled = !active
  view.controls.maxPolarAngle = active ? 2.65 : Math.PI
}

export function bindRoad(view) {
  const { canvas, camera, controls } = view
  const unbind = keyboard(view)
  let drag
  const direction = new T.Spherical()
  const current = new T.Spherical()
  const aim = new T.Vector3()
  const down = e => {
    if (!view.road || view.tween || !e.isPrimary || e.button !== 0) return
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, angles:new T.Spherical().setFromVector3(
      controls.target.clone().sub(camera.position)) }
  }
  const move = e => {
    if (!view.road || drag?.id !== e.pointerId || view.tween) return
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y
    if (Math.hypot(dx,dy) <= 5) return
    const {radius,phi,theta} = drag.angles
    const k = 1.35 / canvas.clientHeight
    direction.set(radius,T.MathUtils.clamp(phi-dy*k,.57,2.48),theta+dx*k)
    view.turning = true
    view.invalidate()
  }
  view.look = (dt,instant) => {
    aim.copy(controls.target).sub(camera.position)
    // Interpolate angles through the ±π seam. A straight chord can collapse
    // to zero on a rapid half-turn and pitch the camera toward the ground.
    current.setFromVector3(aim)
    const delta=direction.theta-current.theta
    const yaw=Math.atan2(Math.sin(delta),Math.cos(delta))
    const pitch=direction.phi-current.phi
    const finish=instant || Math.max(Math.abs(yaw),Math.abs(pitch))<.0002
    const mix=finish ? 1 : 1-Math.exp(-dt/32)
    aim.setFromSphericalCoords(direction.radius,current.phi+pitch*mix,current.theta+yaw*mix)
    controls.target.copy(camera.position).add(aim)
    view.turning = !finish
  }
  const end = () => { drag = null }
  const wheel = e => {
    if (!view.road || e.ctrlKey) return
    e.preventDefault()
    if (view.tween || view.stride) return
    const delta = e.deltaY * (e.deltaMode ? 16 : 1)
    view.walk = T.MathUtils.clamp((view.walk ?? camera.position.x)+delta*.004,-8.56,8.56)
    view.invalidate()
  }
  const events = {pointerdown:down,pointermove:move,lostpointercapture:end,wheel}
  for (const [name,fn] of Object.entries(events)) canvas.addEventListener(name,fn,{passive:false})
  return () => {
    unbind()
    for (const [name,fn] of Object.entries(events)) canvas.removeEventListener(name,fn)
  }
}

export function stepRoad(view,time,reduced) {
  if (!view.road || view.tween || (view.walk == null && !view.turning && !view.stride && !view.vx && !view.vz)) return false
  const dt = T.MathUtils.clamp(time-(view.walkTime ?? time-16),0,40)
  view.walkTime = time
  if (view.turning) view.look(dt,reduced())
  if (view.walk == null) return stride(view,dt,reduced()) || view.turning
  const dx = view.walk-view.camera.position.x
  const end = Math.abs(dx)<.001 || reduced()
  const step = end ? dx : dx*(1-Math.exp(-dt/110))
  const before = view.camera.position.x
  slide(view,step,0)
  if (end || before === view.camera.position.x) view.walk = null
  return view.walk != null || view.turning
}
