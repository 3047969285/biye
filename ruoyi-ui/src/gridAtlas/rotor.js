import * as T from 'three'
import { flange } from './fittings'
import { silver, iron, ice, blue, Z, tau } from './kit'

export const hubHeight = 1.58

// 圆形叶根过渡到有弯度的翼型，沿展向收窄、减薄并减小扭角。
function profile(t, angle) {
  const root = T.MathUtils.smootherstep(t, 0.02, 0.18)
  const taper = Math.pow(1 - t, 0.68)
  const chord = 0.034 + 0.29 * taper
  const u = (1 - Math.cos(angle)) / 2
  const thickness = 0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u ** 2 + 0.2843 * u ** 3 - 0.1036 * u ** 4
  const x = (u - 0.53) * chord
  const z = chord * (0.09 * u * (1 - u) + Math.sign(Math.sin(angle)) * thickness * (0.86 + 0.74 * taper))
  const twist = 0.42 * (1 - t) ** 2 + 0.035
  return [
    T.MathUtils.lerp(-0.092 * Math.cos(angle), x * Math.cos(twist) - z * Math.sin(twist) + 0.065 * t * t, root),
    t * 2.56,
    T.MathUtils.lerp(0.092 * Math.sin(angle), z * Math.cos(twist) + x * Math.sin(twist) + 0.07 * t * t, root)
  ]
}

function blade(start, end) {
  const positions = [],
    indices = []
  const rows = Math.ceil(40 * (end - start))
  const n = 36
  for (let row = 0; row <= rows; row++) {
    const t = T.MathUtils.lerp(start, end, row / rows)
    for (let j = 0; j < n; j++) {
      positions.push(...profile(t, (tau * j) / n))
      const a = row * n + j,
        b = row * n + ((j + 1) % n)
      if (row < rows) indices.push(a, b, a + n, b, b + n, a + n)
    }
  }
  for (let j = 1; j < n - 1; j++) {
    if (!start) indices.push(0, j + 1, j)
    if (end === 1) indices.push(rows * n, rows * n + j, rows * n + j + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function rotor({ part, put, cyl }) {
  part('轮毂与整流罩', '连接三片叶片与主轴，前部罩壳形成流线外形。', [0, 0.3, 1.34])
  cyl(blue, [0, hubHeight, 0.75], 0.306, 0.36, Z)
  put('spinner', () => new T.SphereGeometry(0.294, 48, 32).scale(1, 1, 1.28), ice, [0, hubHeight, 0.92])
  cyl(silver, [0, hubHeight, 0.93], 0.302, 0.026, Z)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    const dx = -Math.sin(a),
      dy = Math.cos(a)
    const point = (r) => [dx * r, hubHeight + dy * r, 0.78]
    part('叶片 ' + (i + 1) + ' 与变桨轴承', '扭转翼型叶片获取风能，根部轴承允许改变桨距角。', [dx, dy + 0.4, 1.44])
    for (const [start, end, color] of [
      [0, 0.8, ice],
      [0.8, 0.85, 0xd84a30],
      [0.85, 0.9, ice],
      [0.9, 1, 0xd84a30]
    ]) {
      put('foil' + start, () => blade(start, end), color, point(0.27), [0, 0, a], start ? '叶尖标识段' : '扭转翼型')
    }
    put('pitch', () => flange(0.154, 0.092, 0.11, 16), silver, point(0.31), [0, 0, a], '叶根连接法兰')
    cyl(iron, point(0.375), 0.103, 0.025, [0, 0, a])
    for (let j = 0; j < 16; j++) {
      const shift = 0.154 * 0.79 * Math.cos((tau * j) / 16)
      const p = point(0.37)
      p[0] += shift * dy
      p[1] -= shift * dx
      p[2] += 0.154 * 0.79 * Math.sin((tau * j) / 16)
      cyl(iron, p, 0.013, 0.019, [0, 0, a], 0.013, 6)
    }
  }
}
