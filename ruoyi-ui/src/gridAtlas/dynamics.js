import { fans } from './fans'
import * as T from 'three'

import { reduced } from './motion'
import { flow } from './flow'
import { switchingMotion } from './switching'

export function play(view, type) {
  view.animate = null
  view.invalidate()
  if (view.restore) view.restore()
  view.restore = null
  if (!type) return
  if (view.tween) {
    for (const step of view.tween.groups) step.g.position.copy(step.to)
    view.tween = null
  }
  const start = performance.now()
  let update
  if (type === 'yard') update = flow(view)
  else if (type === 'disconnect' || type === 'breaker') update = switchingMotion(view, type)
  else update = rotation(view, type)
  if (!update) return
  if (reduced()) {
    // Show the open contacts or a representative rotor pose without continuous movement.
    update(type === 'disconnect' || type === 'breaker' ? 2 : 0.23)
    return
  }
  view.animate = (time) => update(Math.max(0, time - start) / 1000)
}

function rotation(view, type) {
  const groups = view.root.children
  const rotor = groups.filter((g) => /^(轮毂|叶片|转轴与转子)/.test(g.name))
  const spin = fans(view.root)
  const center = new T.Vector3(0, 1.58, 0)
  view.restore = () => {
    rotor.forEach((g) => {
      g.rotation.set(0, 0, 0)
      g.position.set(0, 0, 0)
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
    spin(elapsed * 3.1)
  }
}
