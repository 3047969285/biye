import { weldedMesh } from './fence'
import { idle } from './idle'
import { batchGroup } from './yardBatch'
import * as T from 'three'
import { assembly, compactParts } from './kit'
import { grounds } from './grounds'
import { bays } from './routes'
import { layout, slots } from './placements'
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

// Only project a unique placement. A three-phase row without a phase is ambiguous.
export function stationAnchor(type, branch, slot) {
  if (slot) {
    const target = slots.find(s => s.type === type && s.id === slot)
    return target ? new T.Vector3(target.x, target.height, target.z) : null
  }
  const matches = layout.filter(([kind, x]) => kind === type && (!branch || Math.abs(x - bays[branch-1]) <= 1.01))
  if (matches.length !== 1) return null
  const [, x, z, scale, base] = matches[0]
  return new T.Vector3(x, base + scale * 2, z)
}

// One instance batch per fitting and equipment type, including repeated three-phase rows.
function place(type, placements) {
  const source = assembly(builders[type], true)
  const base = new T.Box3().setFromObject(source).min.y
  const group = new T.Group()
  group.userData = { type, axis: new T.Vector3() }
  group.name = type
  const matrix = new T.Matrix4()
  const matrices = placements.map(({ x, y, z, scale }) =>
    new T.Matrix4().makeScale(scale, scale, scale).setPosition(x, y - base * scale, z)
  )
  if (type === 'transformer') group.userData.fittingPose = matrices[0].toArray()
  for (const item of source.children)
    for (const mesh of item.children) {
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, placements.length * mesh.count)
      batch.name = mesh.name
      if (mesh.name === '轴流风扇叶片' || mesh.name === '表针') {
        batch.userData.branches = placements.flatMap(({ x }) =>
          Array(mesh.count).fill(bays.findIndex((center) => Math.abs(x - center) <= 1.01) + 1)
        )
      }
      let index = 0
      for (const placement of matrices) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix)
          batch.setMatrixAt(index++, matrix.premultiply(placement))
        }
      }
      group.add(batch)
    }
  return group
}

// 保留开关机构和悬垂串的局部转轴，零件仍归属于对应设备。
function articulated(type, x, y, z, scale) {
  const group = assembly(builders[type], true)
  group.userData.type = type
  group.userData.branch = bays.indexOf(x) + 1
  group.scale.setScalar(scale)
  group.position.set(x, y - new T.Box3().setFromObject(group).min.y, z)
  return group
}

function* buildYard() {
  const root = yield* compactParts(grounds)
  yield
  const rows = new Map()
  for (const [type, x, z, scale, y] of layout) {
    if (['disconnect', 'breaker', 'tower'].includes(type)) {
      const group = articulated(type,x,y,z,scale)
      group.userData.slot = slots.find(s => s.type === type && s.x === x && s.z === z).id
      root.add(group)
      yield
      continue
    }
    if (!rows.has(type)) rows.set(type, [])
    rows.get(type).push({ x, y, z, scale })
  }
  for (const [type, rowsOfType] of rows) {
    const group = place(type,[rowsOfType[0]])
    root.add(group)
    yield
  }
  for (const group of [...root.children]) {
    yield* batchGroup(group)
    const type = group.userData.type
    const positions = rows.get(type)
    // Merge one prototype, then share geometry and materials across independently replaceable slots.
    if (positions) positions.forEach(({x,z},i) => {
      const slot = slots.find(s => s.type === type && s.x === x && s.z === z)
      const instance = i ? group.clone() : group
      instance.userData.slot = slot.id
      instance.position.set(x-positions[0].x,0,z-positions[0].z)
      instance.traverse(m => {
        if (m.userData.branches) m.userData.branches.fill(slot.branch)
      })
      if (i) root.add(instance)
    })
    yield
  }
  root.getObjectByName("场地与母线").add(weldedMesh())
  return root
}

// Prepare at most one station per viewer, yielding between equipment types.
export function prepareYard(ready) {
  const parts = buildYard()
  let result, task
  function step(deadline) {
    const end = performance.now() + 5
    if (deadline.didTimeout || deadline.timeRemaining() > 3) {
      do { result = parts.next() }
      while (!result.done && performance.now() < end && (deadline.didTimeout || deadline.timeRemaining() > 3))
    }
    if (result?.done) ready?.(result.value)
    else task = idle(step, 24)
  }
  task = idle(step, 24)
  return {
    cancel() { task?.() },
    take() {
      this.cancel()
      while (!result?.done) result = parts.next()
      return result.value
    }
  }
}

export function yard() {
  const parts = buildYard()
  let result
  do { result = parts.next() } while (!result.done)
  return result.value
}

// Both entry paths must avoid projecting the whole transparent panel as a wall.
export function prepareShadow(mesh) {
  if (!mesh.isMesh) return
  mesh.receiveShadow = true
  mesh.castShadow = !mesh.userData.openMesh
}
