import * as T from 'three'
import { sun } from './daylight'
import { slots } from './placements'

const moods = [
  [2.38,.53,.47,.82,0xffe9cd,0xffffff,1],
  [.68,.65,.86,.38,0xe2ebfa,0xbacbd9,.91],
  [1.63,.34,.32,.42,0xffac69,0xf6b7a2,.46],
  [.27,.13,.16,.25,0xa6c2ff,0x557599,.78]
]

export function atmosphere(view, index, instant) {
  const {key,fill,rim,scene,garden} = view
  if (!garden) return
  const [direct,ambient,hemi,edge,warm,tone,altitude] = moods[index]
  const sky = garden.getObjectByName('自然天光').material.uniforms
  const from = [key.intensity,scene.environmentIntensity,fill.intensity,rim.intensity,sky.cloud.value]
  const start = performance.now()
  const source = key.color.clone(), target = new T.Color(warm)
  const initial = sky.grade.value.clone(), grade = new T.Color(tone)
  const angle = key.position.clone().normalize()
  const direction = sun.clone()
  direction.y *= altitude
  direction.normalize()
  const uniforms = []
  garden.traverse(m => {
    const u = m.material?.uniforms
    if (u?.grade) uniforms.push(u)
  })
  view.weather = time => {
    const t = instant ? 1 : T.MathUtils.smootherstep(time-start,0,860)
    const blend = (i,to) => T.MathUtils.lerp(from[i],to,t)
    key.intensity = blend(0,direct)
    scene.environmentIntensity = blend(1,ambient)
    fill.intensity = blend(2,hemi)
    rim.intensity = blend(3,edge)
    sky.cloud.value = blend(4,index === 1 ? 1 : 0)
    key.color.lerpColors(source,target,t)
    key.position.lerpVectors(angle,direction,t).normalize().multiplyScalar(13)
    for (const u of uniforms) {
      u.grade.value.lerpColors(initial,grade,t)
      u.sunDir.value.copy(key.position).normalize()
    }
    if (t === 1 || time-(view.lastSun || 0) > 80) {
      key.shadow.needsUpdate = true
      view.lastSun = time
    }
    if (t === 1) view.weather = null
  }
  if (instant) view.weather(start)
  view.invalidate()
}

// One shared draw for all registered positions, independent of simulation and mesh batching.
export function signals(view, rows) {
  view.rpm = !view.yard && rows[0]?.active ? rows[0].rpm : null
  if (!view.root) return
  if (!view.lights && rows.length) {
    const mesh = new T.InstancedMesh(new T.TorusGeometry(1,.041,6,40),
      new T.MeshBasicMaterial({toneMapped:false}),slots.length)
    mesh.frustumCulled = false
    view.scene.add(mesh)
    view.lights = mesh
  }
  const mesh = view.lights
  if (!mesh) return
  mesh.count = 0
  const pose = new T.Object3D()
  pose.rotation.x = -Math.PI/2
  for (const item of rows) {
    const slot = slots.find(s => s.id === item.slot)
    if (view.yard && !slot) continue
    const radius = view.yard ? Math.min(.98,slot.height*.38) : 1.55
    pose.scale.setScalar(radius)
    pose.position.set(view.yard ? slot.x : 0,view.yard ? .17 : .015,view.yard ? slot.z : 0)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,new T.Color(item.color))
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  view.invalidate()
}
