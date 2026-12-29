// 两侧横担分别接入两跨构架，坐标与场内设备的端子共用。
export const bays = [-3.3, 1.3]
export const phases = [-1, 0, 1]
export const tower = { x: -1, z: -7.55, scale: 0.87 }

export function span(x, p) {
  const a = x + p
  const side = x === bays[0] ? -1 : 1
  const start = [tower.x + side * 1.47 * tower.scale, (2.695 - 0.36 + (p + 1) * 0.95) * tower.scale, tower.z]
  const inlet = [a, 2.82, -4.19]
  const bus = [a, 2.82, 0.28]
  return [
    [start, [(start[0] + a) / 2, (start[1] + 2.82) / 2 - 0.17, -5.9], inlet],
    [
      inlet,
      [a, 1.64, -3.59],
      [a, 1.64, -2.41],
      [a, 2.37, -1.12],
      [a, 1.71, -1.12],
      [a - 0.306, 1.71, -0.14],
      [a + 0.306, 1.71, -0.14],
      bus
    ],
    [bus, [a, 3.19, 1.43], [x + p * 0.7313, 3.28, 2.323]]
  ]
}

// 刀臂、灭弧室和互感器本体内的连接不再额外穿一根固定导线。
export function wires(x, p) {
  const [feed, nodes, drop] = span(x, p)
  const a = x + p
  return [
    feed,
    [nodes[0], [a, 2.08, -4.08], nodes[1]],
    [nodes[2], [a, 2.47, -2.12], [a, 2.62, -1.34], nodes[3]],
    [nodes[4], [a - 0.19, 1.63, -0.71], nodes[5]],
    [nodes[6], [a + 0.21, 2.32, 0.16], nodes[7]],
    drop
  ]
}
