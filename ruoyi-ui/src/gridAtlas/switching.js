import * as T from 'three'

// Preserve assembly-space matrices for exact restoration and repeated cycles.
export function switchingMotion(view, type) {
  const blade = type === 'disconnect'
  const part = view.root.children.find((g) => g.name === (blade ? '隔离刀闸' : '动静触头与喷口'))
  const moving = []
  for (const mesh of part.children) {
    for (let i = 0; i < mesh.count; i++) {
      const pose = new T.Matrix4()
      mesh.getMatrixAt(i, pose)
      const [x, y, z] = new T.Vector3().setFromMatrixPosition(pose).toArray()
      if (blade ? Math.abs(z) > 0.4 : y > 2.39) continue
      const side = Math.sign(z)
      const pivot = new T.Vector3(Math.round(x / 1.22) * 1.22, y, side * 0.56)
      const local = new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(pose)
      moving.push({ mesh, i, pose, pivot, local })
      mesh.frustumCulled = false
    }
  }
  const transform = new T.Matrix4()
  view.restore = () => {
    for (const { mesh, i, pose } of moving) {
      mesh.setMatrixAt(i, pose)
      mesh.instanceMatrix.needsUpdate = true
      mesh.frustumCulled = true
    }
  }
  return (elapsed) => {
    const phase = elapsed % 4
    const open = T.MathUtils.smootherstep(Math.min(phase, 4 - phase), 0.35, blade ? 1.55 : 0.94)
    for (const { mesh, i, pose, pivot, local } of moving) {
      if (blade)
        transform
          .makeRotationY(1.18 * open)
          .setPosition(pivot)
          .multiply(local)
      else transform.makeTranslation(0, -0.24 * open, 0).multiply(pose)
      mesh.setMatrixAt(i, transform)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
