import * as T from 'three'

// Reuse one reduced mesh per source geometry. Picking and part indices stay unchanged.
export function detail(root, economy) {
  if (!root || root.userData.low === economy) return
  root.userData.low = economy
  const reduced = new Map()
  root.traverse(mesh => {
    if (!mesh.isInstancedMesh) return
    if (!economy) {
      if (mesh.userData.original) {
        reduced.set(mesh.userData.original, mesh.geometry)
        mesh.geometry = mesh.userData.original
        delete mesh.userData.original
      }
      return
    }
    const source = mesh.geometry
    if (source.type !== 'CylinderGeometry' || source.parameters.radialSegments <= 16) return
    if (!reduced.has(source)) {
      const p = source.parameters
      reduced.set(source, new T.CylinderGeometry(
        p.radiusTop, p.radiusBottom, p.height, 16, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength
      ))
    }
    mesh.userData.original = source
    mesh.geometry = reduced.get(source)
  })
  if (!economy) reduced.forEach(g => g.dispose())
}
