import * as T from 'three'
import { industrialFinish } from './surface'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const silver = 0xc7d9e2,
  blue = 0x356590,
  iron = 0x344c64,
  copper = 0xe48145
export const dark = 0x112436,
  ice = 0xe8f4f6,
  porcelain = 0xe1e8df,
  enamel = 0x859aa2,
  gold = 0xe7b75c,
  teal = 0x1cc4b5
export const tau = Math.PI * 2,
  X = [0, 0, Math.PI / 2],
  Z = [Math.PI / 2, 0, 0]

// Separate fired glaze, coated steel, bus metals and insulating board.
const metals = new Map([
  [silver, [0.79, 0.31]],
  [iron, [0.61, 0.46]],
  [gold, [0.82, 0.25]],
  [copper, [0.9, 0.255]]
])
function finish(color, compact) {
  const ceramic = [0x735245, 0x826152, 0x704432, 0x6e4433, porcelain].includes(color)
  const [metalness, roughness] = metals.get(color) || (ceramic ? [0.04, 0.18] : [0.14, 0.51])
  if (ceramic) return new T.MeshPhysicalMaterial({
    color, metalness, roughness: 0.23, clearcoat: 0.88, clearcoatRoughness: 0.105
  })
  const painted = color === enamel || color === blue
  const material = new T.MeshStandardMaterial({
    color, metalness: painted ? .09 : metalness, roughness: painted ? .38 : roughness
  })
  if (!compact && (painted || metals.has(color))) material.onBeforeCompile = industrialFinish
  return material
}

// A part is the unit of inspection. Repeated fittings within it share one draw call.
function plan(build, compact, deferred) {
  const root = new T.Group()
  const shapes = new Map()
  const paints = new Map()
  let group
  let internal = false
  function part(name, info, axis) {
    group = new T.Group()
    group.name = name
    group.userData = { info, internal, axis: new T.Vector3(...axis), batches: new Map() }
    root.add(group)
  }
  function put(key, factory, color, position, rotation = [0, 0, 0], label) {
    if (!shapes.has(key)) shapes.set(key, { factory, shape: deferred ? null : factory() })
    if (!paints.has(color)) paints.set(color, finish(color, compact))
    const batches = group.userData.batches
    const id = key + ':' + color + ':' + (label || '')
    if (!batches.has(id)) batches.set(id, { source: shapes.get(key), material: paints.get(color), label, transforms: [] })
    const q = new T.Quaternion().setFromEuler(new T.Euler(...rotation))
    batches.get(id).transforms.push(new T.Matrix4().makeRotationFromQuaternion(q).setPosition(...position))
  }
  function box(c, p, size, bevel = 0.025, r) {
    if (compact) bevel = 0
    put(
      'b' + size + ':' + bevel,
      () => (bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new T.BoxGeometry(...size)),
      c,
      p,
      r
    )
  }
  function cyl(c, p, radius, h, r, top = radius, n = 48) {
    if (compact) n = Math.min(n, Math.max(radius,top) > .17 ? 24 : 12)
    put(['c', radius, h, top, n].join(), () => new T.CylinderGeometry(top, radius, h, n), c, p, r)
  }
  function tube(c, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    put(
      't' + points.join('/') + radius,
      () => new T.TubeGeometry(curve, points.length * (compact ? 2 : 5), radius, compact ? 5 : 10),
      c,
      [0, 0, 0]
    )
  }
  build({
    part,
    box,
    cyl,
    tube,
    put,
    compact,
    internals: (value) => {
      internal = value
    }
  })
  return root
}

export function assembly(build, compact = false) {
  const root = plan(build, compact, false)
  root.children.forEach(finishPart)
  return root
}

// Resolve shape factories in short slices while the map is zooming. No GPU
// allocations are made until the viewer actually takes ownership of the model.
export function prepareAssembly(build) {
  const root = plan(build, false, true)
  let task, index = 0
  const step = () => {
    const end = performance.now()+4
    do { finishPart(root.children[index++]) }
    while (index < root.children.length && performance.now()<end)
    if (index < root.children.length) task = requestAnimationFrame(step)
  }
  task = requestAnimationFrame(step)
  return {
    cancel() { cancelAnimationFrame(task) },
    take() {
      this.cancel()
      while (index < root.children.length) finishPart(root.children[index++])
      return root
    }
  }
}

function finishPart(group) {
  for (const batch of group.userData.batches.values()) instantiate(group, batch)
  delete group.userData.batches
}

// Resolve repeated shapes in bounded batches even for the large civil works group.
export function* compactParts(build) {
  const root = plan(build, true, true)
  yield
  let count = 0
  for (const group of root.children) {
    for (const batch of group.userData.batches.values()) {
      instantiate(group, batch)
      if (++count % 12 === 0) yield
    }
    delete group.userData.batches
  }
  return root
}

function instantiate(group, { source, material, label, transforms }) {
  const geometry = source.shape || (source.shape = source.factory())
  const mesh = new T.InstancedMesh(geometry, material, transforms.length)
  transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  mesh.name = label || group.name
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  group.add(mesh)
}
