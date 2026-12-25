import * as T from 'three'
import { assembly } from './kit'
import { grounds, bays, phases } from './grounds'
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

const layout = [
  ['tower', -7.62, -4.78, 0.72, 0],
  ['gis', 7.13, 1.15, 0.67, 0],
  ['cabinet', 5.96, 3.55, 0.38, 0],
  ['solar', 7.03, -3.48, 0.79, 1.95],
  ['storage', 7.66, 3.55, 0.65, 0]
]
for (const x of bays) {
  layout.push(['disconnect', x, -3, 0.82, 0.15], ['breaker', x, -1.27, 0.82, 0.15], ['transformer', x, 2.55, 0.71, 0.325])
  for (const p of phases) layout.push(['instrument', x + p, -0.14, 0.34, 0.835], ['arrester', x + p, 1.03, 0.44, 0])
}

export function yard() {
  const root = assembly(grounds, true)
  const models = new Map()
  for (const [type, x, z, scale, y] of layout) {
    if (!models.has(type)) models.set(type, assembly(builders[type], true))
    const source = models.get(type)
    const group = new T.Group()
    group.userData = { type, axis: new T.Vector3() }
    group.name = type
    for (const item of source.children) for (const mesh of item.children) group.add(mesh.clone())
    group.scale.setScalar(scale)
    const bounds = new T.Box3().setFromObject(group)
    group.position.set(x, y - bounds.min.y, z)
    root.add(group)
  }
  return root
}
