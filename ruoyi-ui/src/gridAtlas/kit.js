import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const silver = 0xc7d9e2,
  blue = 0x356590,
  iron = 0x344c64,
  copper = 0xe48145
export const dark = 0x112436,
  ice = 0xe8f4f6,
  gold = 0xe7b75c,
  teal = 0x1cc4b5
export const tau = Math.PI * 2,
  X = [0, 0, Math.PI / 2],
  Z = [Math.PI / 2, 0, 0]

// Separate fired glaze, coated steel, bus metals and insulating board.
const metals = new Map([
  [silver, [0.74, 0.34]],
  [iron, [0.58, 0.43]],
  [gold, [0.82, 0.25]],
  [copper, [0.76, 0.29]]
])
function finish(color) {
  const ceramic = [0x735245, 0x826152, 0x704432, 0x6e4433, ice].includes(color)
  const [metalness, roughness] = metals.get(color) || (ceramic ? [0.04, 0.18] : [0.14, 0.51])
  if (ceramic) return new T.MeshPhysicalMaterial({
    color, metalness, roughness: 0.29, clearcoat: 0.78, clearcoatRoughness: 0.15
  })
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}

// A part is the unit of inspection. Repeated fittings within it share one draw call.
export function assembly(build, compact = false) {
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
    if (!shapes.has(key)) shapes.set(key, factory())
    if (!paints.has(color)) paints.set(color, finish(color))
    const batches = group.userData.batches
    const id = key + ':' + color + ':' + (label || '')
    if (!batches.has(id)) batches.set(id, { geometry: shapes.get(key), material: paints.get(color), label, transforms: [] })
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
    if (compact) n = Math.min(n, 12)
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
  root.children.forEach(finishPart)
  return root
}

function finishPart(group) {
  group.userData.batches.forEach(({ geometry, material, label, transforms }) => {
    const mesh = new T.InstancedMesh(geometry, material, transforms.length)
    transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    mesh.name = label || group.name
    mesh.computeBoundingBox()
    mesh.computeBoundingSphere()
    group.add(mesh)
  })
  delete group.userData.batches
}
