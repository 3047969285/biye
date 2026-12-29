import * as T from 'three'
import { auxiliary } from './auxiliary'
import { switchingMotion } from './switching'
import { fans } from './fans'
import { bays } from './routes'

// 分路选择只驱动演示。分闸时先断路器再刀闸，合闸反向；中途反选沿原行程返回。
function branch(root, id, circuit, fixed) {
  const actuators = []
  const spin = fans(root)
  let travel = 0
  let target = 0
  let rotation = 0
  let previous = -1
  for (const group of root.children) {
    if (group.userData.branch !== id) continue
    const state = { root: group }
    const type = group.userData.type
    const move = switchingMotion(state, type)
    actuators.push({ move, state, blade: type === 'disconnect' })
  }
  function step(dt) {
    travel += T.MathUtils.clamp(target - travel, -dt, dt)
    const live = 1 - T.MathUtils.smootherstep(travel, 0, 0.39)
    if (previous !== travel) {
      circuit.material.uniforms.energized.value = live
      for (const { move, blade } of actuators) {
        move(0.35 + (blade ? Math.max(0, travel - 0.74) : Math.min(0.59, travel)))
      }
      previous = travel
    }
    if (live > 0 && dt) {
      rotation += dt * live * 3.1
      spin(rotation, id)
    }
  }
  return {
    select(mode) {
      target = mode && mode !== id ? 2 : 0
      if (fixed) travel = target
      step(0)
    },
    step,
    restore() {
      spin(0, id)
      for (const { state } of actuators) state.restore()
    }
  }
}

export function yardMotion(root, circuits, fixed) {
  const branches = bays.map((x, i) => branch(root, i + 1, circuits[i], fixed))
  const devices = []
  const supply = circuits.map((circuit) => circuit.material.uniforms.energized)
  for (const group of root.children) {
    const type = group.userData.type
    if (!['solar', 'tower', 'cabinet', 'instrument', 'arrester', 'storage', 'gis'].includes(type)) continue
    const state = { root: group, supply }
    devices.push({ state, move: auxiliary(state, type) })
  }
  let last = 0
  let time = 0
  return {
    select(mode) {
      for (const item of branches) item.select(mode)
    },
    advance(elapsed) {
      const dt = Math.min(0.06, Math.max(0, elapsed - last))
      last = elapsed
      time += dt
      for (const item of branches) item.step(dt)
      for (const item of devices) item.move(time)
      return time
    },
    restore() {
      for (const item of branches) item.restore()
      for (const { state } of devices) state.restore()
    }
  }
}
