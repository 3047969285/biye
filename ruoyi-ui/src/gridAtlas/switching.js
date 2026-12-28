import * as T from 'three'

function mechanism(root) {
  const drive = root.children.find((group) => group.name === '操动机构与连杆')
  const flag = drive.children.find((mesh) => mesh.name === '机械分合指示')
  const crank = drive.children.find((mesh) => mesh.name === '传动拐臂')
  const arm = new T.Matrix4()
  const origin = new T.Vector3()
  const poses = Array.from({ length: crank.count }, (_, i) => {
    const pose = new T.Matrix4()
    crank.getMatrixAt(i, pose)
    return pose
  })
  const lights = drive.children.filter((mesh) => [0x1cc4b5, 0xd65031].includes(mesh.material.color.getHex()))
  return (open, reset = false) => {
    flag.setMatrixAt(0, arm.makeRotationZ((open * Math.PI) / 2).setPosition(0, 0.328, 0.568))
    flag.instanceMatrix.needsUpdate = true
    poses.forEach((pose, i) =>
      crank.setMatrixAt(i, arm.makeRotationX(open * 0.9).setPosition(origin.setFromMatrixPosition(pose)))
    )
    crank.instanceMatrix.needsUpdate = true
    for (const { material } of lights) {
      const lit = material.color.getHex() === 0x1cc4b5 ? open > 0.98 : open < 0.02
      material.emissive.copy(material.color).multiplyScalar(!reset && lit ? 1.4 : 0)
    }
  }
}

// Preserve assembly-space matrices for exact restoration and repeated cycles.
export function switchingMotion(view, type) {
  const blade = type === 'disconnect'
  const part = view.root.children.find((g) => g.name === (blade ? '隔离刀闸' : '动静触头与喷口'))
  const indicate = mechanism(view.root)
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
    indicate(0, true)
    for (const { mesh, i, pose } of moving) {
      mesh.setMatrixAt(i, pose)
      mesh.instanceMatrix.needsUpdate = true
      mesh.frustumCulled = true
    }
  }
  return (elapsed) => {
    const phase = elapsed % 4
    const open = T.MathUtils.smootherstep(Math.min(phase, 4 - phase), 0.35, blade ? 1.55 : 0.94)
    indicate(open)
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
