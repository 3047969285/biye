import * as T from 'three'

// 保留装配姿态，动画只写实例矩阵，不改动共享几何体。
function movingInstances(mesh, type, supply) {
  const tower = type === 'tower'
  const original = []
  const position = new T.Vector3()
  for (let i = 0; i < mesh.count; i++) {
    const pose = new T.Matrix4()
    mesh.getMatrixAt(i, pose)
    const { x, y } = position.setFromMatrixPosition(pose)
    const pivot = tower ? 0.34 + Math.round(y / 0.95) * 0.95 : y
    original.push({ pose, x, pivot })
  }
  const temp = new T.Matrix4(),
    rotation = new T.Matrix4()
  const amplitude = { cabinet: 0.15, instrument: 0.19, arrester: 0.066, tower: 0.072 }[type]
  return (time) => {
    const angle = amplitude * (0.72 * Math.sin(time * 1.54) + 0.28 * Math.sin(time * 3.12))
    rotation.makeRotationZ(angle)
    const [cos, sin] = rotation.elements
    original.forEach(({ pose, x, pivot }, i) => {
      if (tower) {
        rotation.setPosition(x * (1 - cos) + pivot * sin, pivot * (1 - cos) - x * sin, 0)
        temp.multiplyMatrices(rotation, pose)
      } else if (supply && mesh.userData.branches?.[i]) {
        const level = supply[mesh.userData.branches[i] - 1].value
        rotation.makeRotationZ(level * angle + (1 - level) * 0.95)
        temp.multiplyMatrices(pose, rotation)
      } else temp.multiplyMatrices(pose, rotation)
      mesh.setMatrixAt(i, time ? temp : pose)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
}

// 以逐片明暗表现云影掠过电池阵列，照度变化不作为发电量。
function sunlight(mesh, restore) {
  const color = new T.Color()
  const pose = new T.Matrix4()
  const phase = Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, pose)
    return pose.elements[12] * 1.1 + pose.elements[14] * 0.68
  })
  restore.push(() => {
    if (mesh.instanceColor) {
      mesh.instanceColor.array.fill(1)
      mesh.instanceColor.needsUpdate = true
    }
  })
  return (time) => {
    for (let i = 0; i < mesh.count; i++) {
      const light = 0.84 + 0.42 * Math.cos(phase[i] - time * 0.86)
      mesh.setColorAt(i, color.setScalar(light))
    }
    mesh.instanceColor.needsUpdate = true
  }
}

// 使用局部材质，避免指示灯影响同色外壳。仅模拟通信活动，不显示虚构读数。
function signal(mesh, type, restore) {
  const base = mesh.material
  const local = base.clone()
  mesh.material = local
  restore.push(() => {
    mesh.material = base
    local.dispose()
  })
  if (type === 'solar') {
    local.metalness = 0.36
    local.roughness = 0.23
    return sunlight(mesh, restore)
  }
  local.emissive.setHex(0x27ffc3)
  const phase = mesh.parent.name.startsWith('右') ? 1.17 : 0
  return (time) => {
    const pulse = Math.max(0, Math.sin(time * (type === 'gis' ? 3.2 : 4.5) + phase))
    local.emissiveIntensity = 0.12 + pulse ** 4 * 1.55
  }
}

export function auxiliary(view, type) {
  const steps = [],
    restore = []
  view.root.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return
    if ((mesh.name === '表针' && type !== 'gis') || mesh.name === '悬垂绝缘子串') {
      const move = movingInstances(mesh, type, view.supply)
      steps.push(move)
      restore.push(() => move(0))
    }
    if (mesh.name === '通信指示灯' || (type === 'solar' && mesh.material.color.getHex() === 0x144590)) {
      steps.push(signal(mesh, type, restore))
    }
  })
  view.restore = () => restore.forEach((reset) => reset())
  return (time) => steps.forEach((update) => update(time))
}
