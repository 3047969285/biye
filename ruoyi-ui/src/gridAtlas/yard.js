import * as T from 'three'
import { assembly, silver, blue, iron, teal, copper, X } from './kit'
import { transformer } from './transformer'
import { generator, wind, cabinet } from './machines'
import { tower, gis, instrument, arrester, solar, storage, outdoor } from './equipment'

export const builders = {
  transformer,
  generator,
  cabinet,
  wind,
  tower,
  gis,
  instrument,
  arrester,
  solar,
  storage,
  breaker: (k) => outdoor(k, false),
  disconnect: (k) => outdoor(k, true)
}

function site({ part, box, cyl, tube }) {
  part('场地与母线', '教学场景', [0, 0, 0])
  box(0x12355b, [0, -0.28, 0], [15, 0.54, 9], 0.17)
  box(0x24547a, [0, -0.048, 0], [14.92, 0.14, 8.92], 0.06)
  for (let i = -7; i <= 7; i++) box(blue, [i, 0.025, 0], [0.018, 0.008, 8.8], 0)
  for (let i = -4; i <= 4; i++) box(blue, [0, 0.025, i], [14.86, 0.008, 0.018], 0)
  for (const x of [-4.2, -0.9, 2.7, 5.7]) {
    for (const z of [-2.2, -0.55]) {
      cyl(iron, [x, 1.18, z], 0.064, 2.36)
      box(silver, [x, 0.09, z], [0.36, 0.19, 0.36])
    }
    box(silver, [x, 2.33, -1.38], [0.17, 0.16, 1.96])
  }
  for (const z of [-2, -1.4, -0.8]) {
    for (const x of [-4.2, -0.9, 2.7, 5.7]) cyl(teal, [x, 2.53, z], 0.079, 0.27)
    cyl(copper, [0.75, 2.68, z], 0.031, 10, X)
    tube(
      silver,
      [
        [-6, 3.9, z],
        [-5, 2.89, z],
        [-4.2, 2.68, z]
      ],
      0.025
    )
    tube(
      silver,
      [
        [2.7, 2.68, z],
        [2.72, 2.1, z],
        [2.22, 1.84, z + 0.55]
      ],
      0.021
    )
  }
  for (const s of [-1, 1]) {
    for (let i = -7; i <= 7; i++) box(silver, [i, 0.24, s * 4.35], [0.04, 0.46, 0.04], 0)
    box(silver, [0, 0.44, s * 4.35], [14, 0.034, 0.034], 0)
  }
}

const layout = [
  ['tower', -6, -1.45, 1.04],
  ['disconnect', -3.15, -1.36, 0.55],
  ['breaker', -1.83, 1.35, 0.58],
  ['instrument', -0.12, -1.38, 0.62],
  ['arrester', 0.88, -1.4, 0.65],
  ['transformer', 2.1, 0.51, 0.74],
  ['gis', 4.83, -1.43, 0.65],
  ['cabinet', 5.67, 1.6, 0.52],
  ['solar', -4.9, 2.05, 0.86],
  ['storage', -2.1, 3.18, 0.54]
]

export function yard() {
  const root = assembly(site)
  for (const [type, x, z, scale] of layout) {
    const source = assembly(builders[type])
    const group = new T.Group()
    group.userData = { type, axis: new T.Vector3() }
    group.name = type
    for (const item of source.children) group.add(...item.children.slice())
    group.scale.setScalar(scale)
    const bounds = new T.Box3().setFromObject(group)
    group.position.set(x, 0.05 - bounds.min.y, z)
    root.add(group)
  }
  return root
}
