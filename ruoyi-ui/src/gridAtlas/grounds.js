import { silver, iron, ice, dark, teal, blue, X } from './kit'

const concrete = 0x96a0aa
const steel = 0x839aaa
const zinc = 0xc1c9c9
export const bays = [-3.3, 1.3]
export const phases = [-1, 0, 1]

function perimeter({ box }) {
  box(iron, [0, -0.35, 0], [18.2, 0.55, 12.8], 0.12)
  box(0x59656c, [0, -0.08, 0], [18, 0.16, 12.6], 0)
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 30; i++) {
      const x = -8.85 + i * 0.59
      if (s < 0 || x < 3.8 || x > 5.5) box(steel, [x, 0.26, s * 6.18], [0.039, 0.54, 0.039], 0)
    }
    for (let i = -10; i <= 10; i++) box(steel, [s * 8.85, 0.26, i * 0.59], [0.039, 0.54, 0.039], 0)
    for (const y of [0.1, 0.3, 0.49]) {
      box(zinc, [s * 8.85, y, 0], [0.028, 0.028, 12.36], 0)
      box(zinc, [-2.52, y, 6.18], [12.66, 0.028, 0.028], 0)
      box(zinc, [7.23, y, 6.18], [3.24, 0.028, 0.028], 0)
      box(zinc, [0, y, -6.18], [17.7, 0.028, 0.028], 0)
    }
  }
  for (const x of [3.76, 5.63]) box(concrete, [x, 0.43, 6.17], [0.17, 0.86, 0.17])
  for (const x of [4.66, -6.25]) {
    box(0x45525e, [x, 0.013, 0], [1.49, 0.026, 12.26], 0)
    for (const d of [-0.67, 0.67]) box(ice, [x + d, 0.031, 0], [0.025, 0.008, 12.26], 0)
  }
  for (const z of [4.91, -5.48]) {
    box(0x45525e, [-0.82, 0.04, z], [12.42, 0.018, 1.32], 0)
    for (let i = 0; i < 16; i++) box(ice, [-6.27 + 0.73 * i, 0.054, z], [0.35, 0.01, 0.029], 0)
  }
}

function building({ box, cyl }) {
  const x = 7.01
  box(0xb69076, [x, 0.87, -3.45], [2.8, 1.74, 4.13], 0.018)
  box(ice, [x, 1.75, -3.45], [3.01, 0.14, 4.4])
  box(blue, [x, 1.86, -3.45], [2.92, 0.105, 4.31])
  for (let i = 0; i < 18; i++) box(steel, [x - 1.36 + i * 0.16, 1.93, -3.45], [0.018, 0.035, 4.29], 0)
  for (let i = 0; i < 7; i++) {
    for (const dir of [-1, 1]) box(dark, [x + dir * 1.41, 1.04, -5.13 + i * 0.55], [0.025, 0.59, 0.39], 0)
  }
  for (const dx of [-0.89, 0.89]) {
    box(ice, [x + dx, 0.99, -1.37], [0.66, 0.7, 0.035], 0)
    for (const offset of [-0.14, 0.14]) box(0x214560, [x + dx + offset, 0.99, -1.34], [0.25, 0.6, 0.03], 0)
  }
  box(iron, [x, 0.6, -1.35], [0.78, 1.2, 0.05], 0)
  for (let i = 0; i < 3; i++) box(concrete, [x, 0.06 + i * 0.115, -0.76 - i * 0.22], [1.29, 0.12, 0.22], 0)
  for (const z of [-5.71, 5.75]) {
    cyl(steel, [8.37, 1.72, z], 0.049, 3.44, undefined, 0.028)
    box(ice, [8.37, 3.35, z], [0.48, 0.16, 0.22])
  }
}

function portal({ box, cyl }, x, z) {
  const r = Math.atan2(0.3, 0.44)
  box(concrete, [x, 0.16, z], [0.62, 0.32, 0.65])
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) box(zinc, [x + 0.15 * s, 1.97, z + d * 0.15], [0.042, 3.47, 0.042], 0)
    for (let i = 0; i < 8; i++) {
      const a = (i % 2 ? 1 : -1) * r
      box(steel, [x + 0.15 * s, 0.54 + i * 0.44, z], [0.027, 0.535, 0.027], 0, [a, 0, 0])
      box(steel, [x, 0.54 + i * 0.44, z + 0.15 * s], [0.027, 0.535, 0.027], 0, [0, 0, a])
    }
  }
  cyl(zinc, [x, 4.19, z], 0.025, 0.96, undefined, 0.009)
}

function rails(kit, z) {
  const { box, cyl } = kit
  for (const x of [-5.6, -1, 3.6]) portal(kit, x, z)
  for (const s of [-1, 1]) {
    for (const y of [3.43, 3.8]) box(zinc, [-1, y, z + s * 0.15], [9.5, 0.046, 0.052], 0)
    for (let i = 0; i < 20; i++)
      box(steel, [-5.37 + i * 0.46, 3.615, z + s * 0.15], [0.032, 0.595, 0.028], 0, [0, 0, (i % 2 ? 1 : -1) * 0.89])
  }
  for (const x of bays)
    for (const p of phases) {
      cyl(iron, [x + p, 3.13, z], 0.021, 0.69)
      for (let i = 0; i < 9; i++) cyl(teal, [x + p, 2.92 + i * 0.055, z], 0.079, 0.04, undefined, 0.046, 12)
    }
}

function conductors({ tube, cyl, box }, x, p) {
  const a = x + p
  tube(
    zinc,
    [
      [a, 2.82, -4.19],
      [a, 2.52, -2.05],
      [a, 2.82, 0.28]
    ],
    0.022
  )
  tube(
    silver,
    [
      [a, 2.82, 0.28],
      [a, 2.68, 1.44],
      [x + p * 0.73, 3.17, 2.33]
    ],
    0.019
  )
  tube(
    silver,
    [
      [a, 2.58, -3.16],
      [a, 1.91, -3.47],
      [a, 1.635, -3.46]
    ],
    0.017
  )
  tube(
    silver,
    [
      [a, 2.54, -1.87],
      [a + 0.18, 2.16, -1.52],
      [a, 2.372, -1.19]
    ],
    0.018
  )
  tube(
    zinc,
    [
      [a, 2.68, 1.44],
      [a, 2, 1.31],
      [a, 1.21, 1.03]
    ],
    0.014
  )
  box(concrete, [a, 0.115, -0.14], [0.6, 0.23, 0.65])
  cyl(steel, [a, 0.49, -0.14], 0.084, 0.56)
  box(steel, [a, 0.8, -0.14], [0.56, 0.07, 0.53])
  tube(
    silver,
    [
      [a, 2.82, 0.28],
      [a, 2.17, 0.21],
      [a, 1.562, -0.14]
    ],
    0.016
  )
}

function bay(kit, x) {
  const { box } = kit
  for (const p of phases) conductors(kit, x, p)
  box(concrete, [x, 0.13, 2.55], [3.69, 0.26, 2.76])
  for (const s of [-1, 1]) {
    box(iron, [x + 0.866 * s, 0.29, 2.55], [0.12, 0.07, 2.52], 0)
    box(steel, [x + 1.85 * s, 0.06, -1.47], [0.22, 0.12, 6.2], 0)
    for (let i = 0; i < 25; i++) box(concrete, [x + 1.85 * s, 0.13, -4.41 + i * 0.245], [0.24, 0.024, 0.234], 0)
  }
  box(concrete, [x, 0.075, -3], [3.1, 0.15, 1.29], 0)
  box(concrete, [x, 0.075, -1.27], [3.1, 0.15, 0.67], 0)
}

export function grounds(kit) {
  kit.part('场地与母线', '教学场景', [0, 0, 0])
  perimeter(kit)
  building(kit)
  for (const z of [-4.19, 0.28]) rails(kit, z)
  for (const x of bays) bay(kit, x)
  kit.box(0xadaca9, [-1, 1.58, 2.59], [0.16, 3.16, 3.29])
  kit.box(ice, [-1, 3.19, 2.59], [0.22, 0.07, 3.35])
  for (const p of phases) {
    kit.tube(
      silver,
      [
        [-6.562, 2.365 + p * 0.684, -4.78],
        [-4.88, 2.42 + p * 0.38, -5.6],
        [1.3 + p, 2.82, -4.19]
      ],
      0.018
    )
    kit.tube(
      silver,
      [
        [-6.562, 2.365 + p * 0.684, -4.78],
        [-6.08, 2.06 + p * 0.39, -4.47],
        [-3.3 + p, 2.82, -4.19]
      ],
      0.019
    )
  }
}
