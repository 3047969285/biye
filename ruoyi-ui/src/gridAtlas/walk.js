import { bays } from './routes'

// Equipment pads include clearance for protruding pipework. Slot replacements
// are fitted inside the same envelopes by fitToSlot.
const blocks = [
  ...bays.flatMap(x => [
    [x-1.95,x+1.95,1,4.02], [x-1.7,x+1.7,-3.72,-2.3],
    [x-1.65,x+1.65,-1.68,-.85], [x-1.65,x+1.65,-.55,.55],
    ...[-1.85,1.85].flatMap(dx => [-4.19,.28].map(z=>[x+dx-.15,x+dx+.15,z-.15,z+.15]))
  ]),
  [3.67,3.85,5.1,6.18], [5.54,5.74,5.1,6.18],
  [-8.61,-8.39,5.48,6.1], [8.39,8.61,5.48,6.1],
  [-1.19,-.81,.94,4.24], [5.24,8.6,-5.64,-.82], [5.4,8.7,-.5,4.25],
  [-8.65,-7.27,-3.43,-1.12], [-8.42,-7.45,1.82,2.44], [5.72,6.69,5.03,5.63],
  ...[-4.17,-.18,3.72].map(z=>[-7.64,-7.32,z-.16,z+.16])
]
const clearance = .21
export function clearPath(x,z) {
  if (Math.abs(x)>8.56 || Math.abs(z)>5.8) return false
  for (const [left,right,back,front] of blocks) {
    if (x>left-clearance && x<right+clearance && z>back-clearance && z<front+clearance) return false
  }
  return true
}

// Split large scroll deltas into steps smaller than the thinnest obstacle.
export function slide(view,dx,dz) {
  const p = view.camera.position
  const target = view.controls.target
  const n = Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.09)
  const x = p.x, z = p.z
  for (let i=0;i<n;i++) {
    if (clearPath(p.x+dx/n,p.z)) p.x+=dx/n
    if (clearPath(p.x,p.z+dz/n)) p.z+=dz/n
  }
  target.x+=p.x-x
  target.z+=p.z-z
}

const keys = { KeyW:1, ArrowUp:1, KeyS:2, ArrowDown:2, KeyA:4, ArrowLeft:4, KeyD:8, ArrowRight:8 }
export function keyboard(view) {
  const canvas = view.canvas
  const stop = () => {
    view.stride = 0
    view.turning = false
    view.vx = view.vz = 0
    view.walk = null
    view.walkTime = null
  }
  view.stopWalk = stop
  function key(e) {
    const bit = keys[e.code]
    if (!bit || !view.road || (e.type === 'keydown' && (e.altKey || e.metaKey || e.ctrlKey))) return
    e.preventDefault()
    if (e.type === 'keydown') {
      view.stride |= bit
      view.walk = null
    } else view.stride &= ~bit
    view.invalidate()
  }
  const events = {keydown:key,keyup:key,blur:stop}
  for (const [name,fn] of Object.entries(events)) canvas.addEventListener(name,fn)
  canvas.ownerDocument?.defaultView?.addEventListener('blur',stop)
  return () => {
    for (const [name,fn] of Object.entries(events)) canvas.removeEventListener(name,fn)
    canvas.ownerDocument?.defaultView?.removeEventListener('blur',stop)
    stop()
  }
}

export function stride(view,dt,instant) {
  const p = view.camera.position, t = view.controls.target
  const x = t.x-p.x, z = t.z-p.z
  const f = (view.stride&1) - ((view.stride>>1)&1)
  const r = ((view.stride>>3)&1) - ((view.stride>>2)&1)
  const scale = 1.56 / (Math.max(.001,Math.hypot(x,z))*Math.max(1,Math.hypot(f,r)))
  const blend = instant ? 1 : 1-Math.exp(-dt/78)
  view.vx += ((f*x-r*z)*scale-view.vx)*blend
  view.vz += ((f*z+r*x)*scale-view.vz)*blend
  slide(view,view.vx*dt*.001,view.vz*dt*.001)
  if (view.stride || Math.hypot(view.vx,view.vz)>.004) return true
  view.vx = view.vz = 0
  return false
}
