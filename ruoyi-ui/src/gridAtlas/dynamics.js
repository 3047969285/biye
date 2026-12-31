import { auxiliary } from './auxiliary'
import { hubHeight } from './rotor'
import { fans } from './fans'
import * as T from 'three'

import { reduced, settle } from './motion'
import { flow } from './flow'
import { switchingMotion } from './switching'

export function play(view, type) {
  stopPreview(view)
  view.animate = null
  view.invalidate()
  if (view.restore) view.restore()
  view.restore = null
  if (!type) return
  // Station playback updates circuit state independently of the camera fly-in.
  if (type !== 'yard') settle(view)
  const start = performance.now()
  const update = movement(view, type)
  if (!update) return
  if (reduced()) {
    // Show the open contacts or a representative rotor pose without continuous movement.
    update(type === 'disconnect' || type === 'breaker' ? 2 : 0.23)
    return
  }
  view.animate = (time) => update(Math.max(0, time - start) / 1000)
}

function movement(view, type) {
  if (type === 'yard') return flow(view)
  if (type === 'disconnect' || type === 'breaker') return switchingMotion(view, type)
  if (['wind', 'transformer', 'generator'].includes(type)) return rotation(view, type)
  return auxiliary(view, type)
}

export function stopPreview(view) {
  if (view.demo) view.demo.restore()
  view.demo = null
}

export function preview(view, dt) {
  if (!view.previewKind || view.tween || view.animate || !view.root) return
  if (!view.demo) {
    const switching = view.previewKind === 'disconnect' || view.previewKind === 'breaker'
    const demo = { root: view.root, time: 0, switching }
    demo.update = movement(demo, view.previewKind)
    view.demo = demo
  }
  const demo = view.demo
  // Integrate changes instead of jumping back to the origin when a new sample arrives.
  const base = view.previewKind === 'wind' ? 1.12 : view.previewKind === 'generator' ? 2.3 : null
  const rate = base && Number.isFinite(view.rpm) ? T.MathUtils.clamp(view.rpm*Math.PI/30,-9,9)/base : 1
  demo.time += dt * rate
  // 开关只演示一次分合过程，避免连续反复动作。
  if (demo.switching && demo.time - dt >= 5.6) return
  demo.update(demo.switching ? Math.min(4, Math.max(0, demo.time - 1.6)) : demo.time)
}

function rotation(view, type) {
  const groups = view.root.children
  const rotor = groups.filter((g) => /^(轮毂|叶片|转轴与转子)/.test(g.name))
  const spin = fans(view.root)
  const bearings = []
  if (type === 'generator')
    view.root.traverse((mesh) => {
      if (mesh.name === '滚动体') bearings.push(mesh)
    })
  const center = new T.Vector3(0, hubHeight, 0)
  view.restore = () => {
    rotor.forEach((g) => {
      g.rotation.set(0, 0, 0)
      g.position.set(0, 0, 0)
    })
    bearings.forEach((balls) => {
      balls.rotation.x = 0
    })
    spin(0)
  }
  const offset = new T.Vector3()
  return (elapsed) => {
    rotor.forEach((group) => {
      if (type === 'wind') {
        group.rotation.z = -elapsed * 1.12
        group.position.copy(center).sub(offset.copy(center).applyQuaternion(group.quaternion))
      } else group.rotation.x = elapsed * 2.3
    })
    // 外圈固定时，滚动体保持架低于转轴转速。
    bearings.forEach((balls) => {
      balls.rotation.x = elapsed * 2.3 * 0.5 * (1 - 0.038 / 0.256)
    })
    spin(elapsed * 3.1)
  }
}
