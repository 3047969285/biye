import * as T from 'three'

// Rotate in each fan's local frame so the yard scale and the original blade angles survive.
export function fans(root) {
  const batches = []
  root.traverse((mesh) => {
    if (!mesh.isInstancedMesh || mesh.name !== '轴流风扇叶片') return
    const original = []
    for (let i = 0; i < mesh.count; i++) {
      const pose = new T.Matrix4()
      mesh.getMatrixAt(i, pose)
      original.push(pose)
    }
    batches.push({ mesh, original })
  })
  const rotation = new T.Matrix4()
  const pose = new T.Matrix4()
  return (angle, branch = 0) => {
    rotation.makeRotationZ(angle)
    for (const { mesh, original } of batches) {
      const branches = mesh.userData.branches
      if (branch && !branches.includes(branch)) continue
      for (let i = 0; i < mesh.count; i++) {
        if (branch && mesh.userData.branches[i] !== branch) continue
        mesh.setMatrixAt(i, pose.multiplyMatrices(original[i], rotation))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
