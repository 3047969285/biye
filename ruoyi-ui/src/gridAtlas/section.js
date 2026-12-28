import * as T from 'three'

// Parts share materials. Restore the exact originals when leaving inspection.
export function clearSection(view) {
  view.renderer.clippingPlanes = []
  if (view.plane) {
    for (const material of view.faces) {
      material.side = T.FrontSide
      material.needsUpdate = true
    }
    view.faces = null
    view.plane = null
  }
  if (!view.shell) return
  for (const [mesh, material] of view.shell.originals) mesh.material = material
  for (const material of view.shell.glass.values()) material.dispose()
  view.shell = null
}

export function section(view, mode, percent) {
  if (mode === 'cut') {
    if (!view.plane) {
      view.faces = new Set()
      view.root.traverse((mesh) => {
        if (!mesh.isMesh || mesh.material.side !== T.FrontSide) return
        view.faces.add(mesh.material)
        mesh.material.side = T.DoubleSide
        mesh.material.needsUpdate = true
      })
      const box = new T.Box3().setFromObject(view.root)
      view.plane = new T.Plane(new T.Vector3(0, 0, -1))
      view.range = [box.min.z, box.max.z]
      view.renderer.clippingPlanes = [view.plane]
    }
    view.plane.constant = T.MathUtils.lerp(...view.range, percent / 100)
  } else if (mode === 'glass') {
    if (!view.shell) translucent(view)
    for (const m of view.shell.glass.values()) m.opacity = percent / 100
  }
  view.invalidate()
}

function translucent(view) {
  const originals = new Map()
  const glass = new Map()
  for (const group of view.root.children) {
    if (group.userData.internal) continue
    for (const mesh of group.children) {
      const base = mesh.material
      if (!glass.has(base)) {
        const m = base.clone()
        m.transparent = true
        m.depthWrite = false
        m.color.setHex(0x74c8ed)
        m.metalness = 0.18
        glass.set(base, m)
      }
      originals.set(mesh, base)
      mesh.material = glass.get(base)
    }
  }
  view.shell = { originals, glass }
}
