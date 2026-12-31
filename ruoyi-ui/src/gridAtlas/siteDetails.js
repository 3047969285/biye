import { iron, silver, ice, dark, blue, X, Z } from './kit'
import { bays, phases, tower } from './routes'

const cement = 0xa9acaa
const yellow = 0xf0b739

function containment({ box, cyl }, x) {
  // Recessed oil pit grating with crossbars and hex fasteners.
  for (const side of [-1,1]) {
    const a = x + side * 1.49
    for (const offset of [-.19,.19]) box(iron,[a+offset,.297,2.55],[.025,.027,2.68])
    for (const z of [1.68,2.55,3.42]) {
      box(iron,[a,.31,z],[.38,.027,.04])
      for (const d of [-.15,.15]) cyl(silver,[a+d,.336,z],.018,.025,undefined,.018,6)
    }
  }
  // 两台主变各自的围堰、排油格栅、检修踏板和接地扁钢。
  for (const side of [-1, 1]) {
    box(cement, [x + side * 1.86, 0.185, 2.55], [0.1, 0.37, 2.93])
    box(cement, [x, 0.185, 2.55 + side * 1.42], [3.8, 0.37, 0.1])
    box(dark, [x + side * 1.49, 0.267, 2.55], [0.39, 0.014, 2.68])
    for (let i = 0; i < 31; i++) box(silver, [x + side * 1.49, 0.289, 1.27 + i * 0.085], [0.39, 0.027, 0.037])
    for (let i = 0; i < 13; i++)
      box(i % 2 ? dark : yellow, [x + i * 0.28 - 1.68, 0.375, 2.55 + side * 1.42], [0.28, 0.015, 0.104])
    box(0x227259, [x + side * 1.24, 0.277, 2.55], [0.043, 0.034, 2.7])
    for (const z of [1.47, 3.57]) cyl(iron, [x + side * 0.87, 0.376, z], 0.073, 0.102, undefined, 0.073, 6)
  }
}

function gantry({ box, cyl }) {
  box(0x535b5d, [tower.x, -0.27, tower.z], [2.74, 0.51, 2.65])
  for (const x of bays)
    for (const p of phases) {
      const paint = [yellow, 0x25946e, 0xc94a33][p + 1]
      for (const z of [-4.19, 0.28]) {
        cyl(silver, [x + p, 2.82, z], 0.055, 0.19, Z)
        box(paint, [x + p, 3.655, z + 0.186], [0.27, 0.237, 0.045])
      }
      box(paint, [x + p, 0.88, -2.502], [0.125, 0.083, 0.069])
    }
  for (const z of [-4.19, 0.28]) {
    for (let i = 0; i < 21; i++) box(silver, [i * 0.46 - 5.6, 3.8, z], [0.044, 0.044, 0.34])
    for (const x of [-5.6, -1, 3.6]) {
      for (let i = 0; i < 17; i++) box(iron, [x, 0.48 + i * 0.19, z + 0.179], [0.29, 0.027, 0.032])
    }
  }
}

function services({ box, cyl }) {
  for (const z of [1.13, 3.55]) box(cement, [7.06, 0.07, z], [3.03, 0.14, 1.94])
  for (const x of [5.59, 8.52]) {
    box(iron, [x, 0.05, 1.6], [0.126, 0.1, 6.07])
    for (let i = 0; i < 30; i++) box(cement, [x, 0.105, -1.31 + i * 0.2], [0.15, 0.016, 0.185])
  }
  for (const z of [-5.12, -3.76, -3.2, -1.84]) box(iron, [7.03, 2.067, z], [2.35, 0.284, 0.058])
  // A pair of handrails following the front steps, clear of the entrance.
  for (const x of [6.42, 7.6]) {
    for (let i = 0; i < 3; i++) cyl(silver, [x, .36 + .115*i, -.76 - .22*i], .018, .48)
    box(silver, [x,.715,-.98], [.038,.038,.57], 0, [.482,0,0])
  }
  for (const x of [6.84, 7.18]) box(0x346485, [x, 0.84, -1.317], [0.278, 0.48, 0.026])
  for (const z of [-4.57, -3.4, -2.23]) {
    box(ice, [5.48, 0.33, z], [0.26, 0.52, 0.84])
    for (let i = 0; i < 7; i++) box(iron, [5.335, 0.16 + i * 0.055, z], [0.024, 0.02, 0.68])
  }
}

function security({ box, cyl }) {
  for (let i = 0; i < 144; i++) {
    const x = i * 0.123 - 8.8
    for (const z of [-6.18, 6.18]) {
      if (z > 0 && x > 3.7 && x < 5.7) continue
      box(iron, [x, 0.28, z], [0.014, 0.45, 0.014])
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 100; i++) box(iron, [s * 8.85, 0.28, i * 0.123 - 6.1], [0.014, 0.45, 0.014])
    box(0x51616c, [s === 1 ? 7.22 : -2.53, 0.043, 6.18], [s === 1 ? 3.2 : 12.68, 0.086, 0.1])
  }
  // Fence-mounted enamel warning plates with a raised bolt symbol.
  for (const x of [-7.37,-3.25,1.47,7.34]) {
    box(ice,[x,.318,6.211],[.313,.268,.016],0)
    box(iron,[x,.318,6.222],[.289,.244,.009],0)
    box(yellow,[x,.318,6.23],[.267,.223,.009],0)
    for (const side of [-1,1]) box(dark,[x+side*.019,.318+side*.042,6.24],[.024,.103,.01],0,[0,0,-.53])
    box(dark,[x,.318,6.24],[.071,.021,.01],0)
  }
  for (const x of [3.76, 5.63]) {
    box(iron, [x, 0.89, 6.17], [0.23, 0.062, 0.23])
    box(0xffdf94, [x, 0.96, 6.17], [0.146, 0.11, 0.146])
  }
  for (const z of [-4.17, -0.18, 3.72]) {
    cyl(iron, [-7.48, 1.35, z], 0.037, 2.7)
    cyl(silver, [-7.27, 2.7, z], 0.027, 0.45, X)
    box(ice, [-6.98, 2.682, z], [0.32, 0.093, 0.23])
    box(cement, [-7.48, 0.1, z], [0.28, 0.2, 0.28])
  }
}

function serviceLane({ box, cyl }) {
  // 检修区的电缆盘、消防器材箱和排水沟。
  for (const z of [-2.84, -1.73]) {
    box(cement, [-7.96, 0.065, z], [1.22, 0.13, 1.04])
    cyl(dark, [-7.96, 0.565, z], 0.341, 0.61, Z)
    for (const s of [-1, 1]) {
      cyl(0xb48654, [-7.96, 0.565, z + s * 0.34], 0.435, 0.084, Z)
      cyl(iron, [-7.96, 0.565, z + s * 0.39], 0.086, 0.035, Z)
    }
    for (let i = 0; i < 11; i++) cyl(iron, [-7.96, 0.565, z - 0.27 + 0.054 * i], 0.352, 0.037, Z)
  }
  for (const x of [-7.93, 6.2]) {
    const z = x < 0 ? 2.12 : 5.33
    box(cement, [x, 0.083, z], [0.91, 0.166, 0.54])
    box(0xb33930, [x, 0.511, z], [0.805, 0.71, 0.38])
    box(0x7c2620, [x, 0.9, z], [0.87, 0.07, 0.48])
    for (const dx of [-0.19, 0.19]) {
      box(0x5e3836, [x + dx, 0.586, z + 0.196], [0.306, 0.32, 0.016])
      box(ice, [x + dx, 0.36, z + 0.197], [0.239, 0.046, 0.018])
    }
  }
  box(dark, [-7.17, 0.028, 0], [0.15, 0.056, 11.84])
  for (let i = 0; i < 94; i++) box(silver, [-7.17, 0.06, i * 0.126 - 5.85], [0.16, 0.02, 0.067])
  for (const x of [-6.25, 4.66]) {
    for (let i = 0; i < 12; i++) box(ice, [x, 0.034, -4.43 + i * 0.73], [0.028, 0.01, 0.324])
  }
}

export function details(kit) {
  serviceLane(kit)
  for (const z of [1.17, 2.6, 4]) kit.box(cement, [-1, 1.58, z], [0.32, 3.16, 0.14])
  for (let i = 0; i < 8; i++) kit.box(0x858889, [-1, 0.34 + i * 0.36, 2.59], [0.166, 0.02, 3.25])
  for (const x of bays) containment(kit, x)
  gantry(kit)
  services(kit)
  security(kit)
}
