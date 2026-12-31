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
  view.road = active
  view.walk = null
  view.controls.enabled = !active
  view.controls.maxPolarAngle = active ? 2.65 : Math.PI
}

export function bindRoad(view) {
  const { canvas, camera, controls } = view
  let drag
  const direction = new T.Vector3()
  const down = e => {
    if (!view.road || view.tween || !e.isPrimary || e.button !== 0) return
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
    direction.setFromSphericalCoords(radius,T.MathUtils.clamp(phi-dy*k,.57,2.48),theta+dx*k)
    controls.target.copy(camera.position).add(direction)
    view.invalidate()
  }
  const end = () => { drag = null }
  const wheel = e => {
    if (!view.road || e.ctrlKey) return
    e.preventDefault()
    if (view.tween) return
    const delta = e.deltaY * (e.deltaMode ? 16 : 1)
    view.walk = T.MathUtils.clamp((view.walk ?? camera.position.x)+delta*.004,-6.5,4.22)
    view.invalidate()
  }
  const events = {pointerdown:down,pointermove:move,lostpointercapture:end,wheel}
  for (const [name,fn] of Object.entries(events)) canvas.addEventListener(name,fn,{passive:false})
  return () => {
    for (const [name,fn] of Object.entries(events)) canvas.removeEventListener(name,fn)
  }
}

export function stepRoad(view,time,reduced) {
  if (view.walk == null) return false
  const dt = T.MathUtils.clamp(time-(view.walkTime ?? time-16),0,40)
  view.walkTime = time
  const dx = view.walk-view.camera.position.x
  const end = Math.abs(dx)<.001 || reduced()
  const step = end ? dx : dx*(1-Math.exp(-dt/110))
  view.camera.position.x += step
  view.controls.target.x += step
  if (end) view.walk = null
  return !end
}
