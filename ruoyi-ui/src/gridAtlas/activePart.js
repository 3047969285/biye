import * as T from 'three'
import { winding } from './fittings'
import { silver, iron, copper, dark, gold, Z, tau } from './kit'

const board = 0xd4a168
const varnish = 0xa3562a
const phases = [-1, 0, 1]
function core({ part, box, cyl }) {
  part('三柱铁芯', '阶梯叠片芯柱和上下铁轭。', [-1.75, 0, -0.4])
  for (let i = -4; i <= 4; i++) {
    const w = 2 * Math.sqrt(0.237 ** 2 - (i * 0.05) ** 2)
    for (const x of phases) box(i % 2 ? iron : 0x516073, [x, 0, i * 0.05], [w, 1.38, 0.049], 0.004)
    for (const s of [-1, 1]) box(iron, [0, s * 0.782, i * 0.05], [2 + w, 0.205, 0.049], 0.003)
  }
  part('夹件与拉杆', '上下夹件固定铁轭，贯穿拉杆夹紧器身。', [-1.75, 0.08, 0.75])
  for (const s of [-1, 1])
    for (const z of [-0.26, 0.26]) {
      box(0x477074, [0, 0.794 * s, z], [2.87, 0.19, 0.058], 0.01)
      for (const y of [-0.083, 0.083]) box(silver, [0, 0.794 * s + y, z * 1.16], [2.87, 0.026, 0.118], 0)
      for (let i = -4; i <= 4; i++) cyl(silver, [0.319 * i, 0.79 * s, z * 1.15], 0.033, 0.073, Z, 0.033, 6)
    }
  for (const x of [-1.38, -0.5, 0.5, 1.38])
    for (const z of [-0.32, 0.32]) {
      cyl(silver, [x, 0, z], 0.018, 1.84)
      for (const y of [-0.918, 0.918]) cyl(iron, [x, y, z], 0.033, 0.068, undefined, 0.033, 6)
    }
}

function coils({ part, put, box }) {
  for (const x of phases) {
    part(['A', 'B', 'C'][x + 1] + ' 相绕组', '内外层绕组之间设绝缘筒，线盘之间留有油道。', [1.68, 0.05, x * 1.18])
    for (let i = 0; i < 30; i++) {
      const y = (i - 14.5) * 0.041
      put('turn', winding, copper, [x, y, 0], undefined, '外层线盘')
      put('inner', () => winding().scale(0.73, 1, 0.73), varnish, [x, y, 0], undefined, '内层线盘')
    }
    put('pressboard', () => new T.CylinderGeometry(0.32, 0.32, 1.26, 48, 1, true), board, [x, 0, 0], undefined, '绝缘筒')
    for (const y of [-0.64, 0.64])
      put('spacer', () => winding().scale(1.034, 1.36, 1.034), board, [x, y, 0], undefined, '绝缘端圈')
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12
      box(board, [x + 0.427 * Math.sin(a), 0, 0.427 * Math.cos(a)], [0.036, 1.28, 0.015], 0.003, [0, a, 0])
    }
  }
}

function leads({ part, box, tube, cyl }) {
  part('绕组引线', '各相绝缘引线从线圈端部沿支架引出。', [0, 0.05, 2.35])
  for (const x of phases) {
    for (const s of [-1, 1]) {
      tube(
        s > 0 ? board : copper,
        [
          [x + 0.2, 0.56, s * 0.361],
          [x + 0.24, 0.65, s * 0.51],
          [x + 0.18, 0.88, s * 0.553],
          [x * 1.03, 0.99, s > 0 ? 0.51 : -0.32]
        ],
        0.033
      )
      cyl(gold, [x * 1.03, 0.98, s > 0 ? 0.51 : -0.32], 0.054, 0.078)
    }
    const y = x * 0.23
    tube(
      varnish,
      [
        [x, 0.47, 0.42],
        [x, 0.34, 0.606],
        [x + 0.14, y, 0.659],
        [1.56, y, 0.659],
        [1.58, y, 0.14]
      ],
      0.024
    )
  }
  for (const x of [-0.68, 0.34, 1.2]) box(board, [x, 0, 0.69], [0.073, 1.32, 0.05], 0.007)
  for (const y of [-0.54, 0.54]) box(board, [0, y, 0.736], [2.88, 0.074, 0.042], 0.008)
  part('分接开关', '触头沿绝缘支架布置，连接绕组分接引线。', [2, 0.08, -1.35])
  cyl(dark, [1.58, 0, 0], 0.116, 1.74)
  for (let i = 0; i < 12; i++) cyl(gold, [1.58, i * 0.11 - 0.6, 0], 0.162, 0.043)
  for (let i = 0; i < 6; i++)
    cyl(board, [1.58 + 0.139 * Math.cos((i * tau) / 6), 0, 0.139 * Math.sin((i * tau) / 6)], 0.016, 1.72)
  for (const y of [-0.81, 0.81]) cyl(iron, [1.58, y, 0], 0.174, 0.11)
}

export function activePart(kit) {
  core(kit)
  coils(kit)
  leads(kit)
}
