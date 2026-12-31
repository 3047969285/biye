import * as T from 'three'
import { tilt } from './geography'
import { reduced } from './resolution'
import { outline } from './mapBounds'

const home = tilt + 0.105
const cosine = Math.cos(tilt)
const tau = Math.PI * 2

// 依据当前朝向的轮廓留出侧壁和标记空间，旋转狭长省份时避免裁切。
function fit(points, angle, pitch) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  let width = 1
  let height = 1
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i],
      y = points[i + 1]
    width = Math.max(width, Math.abs(x * c - y * s))
    height = Math.max(height, Math.abs(x * s + y * c))
  }
  const rotation = T.MathUtils.smoothstep(1 - c, 0, 0.085)
  return Math.min(1, (352 - 32 * rotation) / width, 274 / (height * Math.cos(pitch)))
}

// 保持标注可读，并将超出画布的标注移回可见范围。
function positionTag(tag, x, y) {
  const scale = window.matchMedia('(max-width: 620px)').matches ? 1.65 : 1
  const margin = (Number(tag.dataset.width) * scale) / 2 + 7
  const dx = T.MathUtils.clamp(x, margin, 760 - margin) - x
  const below = y < 64 * scale + 8
  const dy = below ? 86 * scale : 0
  tag.lastElementChild.setAttribute('transform', 'translate(' + dx + ' ' + dy + ') scale(' + scale + ')')
  const stem = 'M0 0L' + dx + ' ' + (below ? 23 : -23) * scale
  tag.firstElementChild.setAttribute('d',stem)
  tag.firstElementChild.nextElementSibling.setAttribute('d',stem)
}

// 使用与 WebGL 正面相同的正交投影，文字保持直立，基础命中面不随悬浮高度跳动。
function overlay(view) {
  const { svg, camera, group } = view
  const surface = svg.querySelector('.surface')
  if (!surface) return
  const m = group.matrixWorld.elements
  const z = camera.zoom
  const a = z * m[0],
    b = -z * m[1],
    c = (-z * m[4]) / cosine,
    d = (z * m[5]) / cosine
  const tx = 380 + z * m[12] - 380 * a - 318 * c
  const ty = 325 - z * (m[13] + 7) - 380 * b - 318 * d
  surface.setAttribute('transform', 'matrix(' + [a, b, c, d, tx, ty].join(' ') + ')')
  const lifted = svg.querySelector('.lifted')
  if (lifted) {
    const selected = group.children.find((mesh) => mesh.userData.lift)
    const offset = selected ? selected.position.z * m[9] * z : 0
    lifted.setAttribute('transform', 'matrix(' + [a, b, c, d, tx, ty - offset].join(' ') + ')')
  }
  const arcs = svg.querySelectorAll('g[data-route]')
  const projected = []
  const labels = svg.querySelectorAll('g[role="button"]')
  for (const pin of labels) {
    const mesh = group.children[pin.dataset.index]
    if (!mesh) continue
    const [x, y] = mesh.userData.point
    const lift = (mesh.position.z + (mesh.userData.altitude || 0)) * z
    const px = a * x + c * y + tx + m[8] * lift
    const py = b * x + d * y + ty - m[9] * lift
    projected[pin.dataset.index] = [px, py]
    const tag = pin.lastElementChild
    if (tag?.classList.contains('tag')) positionTag(tag, px, py)
    pin.setAttribute('transform', 'translate(' + px + ' ' + py + ')')
  }
  for (const arc of arcs) {
    const source = projected[arc.dataset.route],
      end = projected[arc.dataset.end]
    if (!source || !end) continue
    const [x, y] = source,
      [u, v] = end
    const altitude = Math.min(140, Math.hypot(x - u, y - v) * 0.64) + Math.min(6, Number(arc.dataset.lane) || 0) * 24
    const bend = T.MathUtils.clamp((y - v) * 0.38, -75, 75)
    const path =
      'M' + x + ' ' + y + ' Q' + ((x + u) / 2 + bend) + ' ' + ((y + v) / 2 - altitude * m[9]) + ' ' + u + ' ' + v
    for (const stroke of arc.children) stroke.setAttribute('d', path)
  }
}

function update(view, now) {
  const still = reduced()
  const t = still || !view.duration ? 1 : T.MathUtils.clamp((now - view.start) / view.duration, 0, 1)
  const k = T.MathUtils.smootherstep(t, 0, 1)
  const { group, camera, from, goal } = view
  group.rotation.set(-T.MathUtils.lerp(from.pitch, goal.pitch, k), 0, T.MathUtils.lerp(from.yaw, goal.yaw, k))
  group.position.set(T.MathUtils.lerp(from.x, goal.x, k), T.MathUtils.lerp(from.y, goal.y, k), 0)
  camera.zoom = from.zoom * Math.pow(goal.zoom / from.zoom, k)
  camera.updateProjectionMatrix()
  let moving = k < 1
  for (const mesh of group.children) {
    const delta = mesh.userData.lift - mesh.position.z
    if (still || Math.abs(delta) < 0.05) mesh.position.z = mesh.userData.lift
    else {
      mesh.position.z += delta * (1 - Math.exp(-T.MathUtils.clamp(now - view.last, 0, 34) / 72))
      moving = true
    }
  }
  view.last = now
  view.draw()
  overlay(view)
  return moving
}

export function mapCamera(view) {
  const { group, camera } = view
  let points = []
  function tick(now) {
    view.frame = 0
    if (view.goal.zoom == null) view.goal.zoom = fit(points, view.goal.yaw, view.goal.pitch)
    if (update(view, now)) schedule()
  }
  function schedule() {
    if (!view.frame) view.frame = requestAnimationFrame(tick)
  }
  function aim(yaw, pitch, duration, x = 0, y = 11, zoom = null) {
    view.start = performance.now()
    view.duration = duration
    view.from = { x:group.position.x, y:group.position.y, yaw: group.rotation.z, pitch: -group.rotation.x, zoom: camera.zoom }
    view.goal = { yaw, pitch, x, y, zoom }
    schedule()
  }
  return {
    schedule,
    orientation() {
      return { yaw: view.goal.yaw % tau, pitch: view.goal.pitch }
    },
    enter(areas, pose) {
      points = outline(areas, cosine)
      const { yaw, pitch } = pose || { yaw: 0, pitch: home }
      group.position.set(0, 11, 0)
      group.rotation.set(-Math.min(1.25, pitch + 0.26), 0, yaw - (pose ? 0 : 0.09))
      camera.zoom = 0.81 * fit(points, yaw, pitch)
      view.last = performance.now()
      aim(yaw, pitch, 760)
    },
    rotate(dx, dy) {
      aim(view.goal.yaw - dx * tau, T.MathUtils.clamp(view.goal.pitch + dy * 2, 0.31, 1.12), 0)
    },
    reset() {
      group.rotation.z %= tau
      aim(Math.round(group.rotation.z / tau) * tau, home, 440)
    },
    approach(point) {
      const [x, y] = point
      const yaw = group.rotation.z,
        pitch = Math.max(.31, -group.rotation.x - .14)
      const plate = group.children.find(mesh => mesh.userData.point === point)
      const height = (plate?.userData.lift || 0) + (plate?.userData.altitude || 0)
      const target = new T.Vector3(x - 380, (318 - y) / cosine, height)
        .applyEuler(new T.Euler(-pitch, 0, yaw))
      const centerY = (camera.top + camera.bottom) / 2
      aim(yaw, pitch, 420, -target.x, centerY - target.y, camera.zoom * 1.68)
    }
  }
}
