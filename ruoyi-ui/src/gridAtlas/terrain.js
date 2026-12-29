import * as T from 'three'
import { tilt } from './geography'

const cosine = Math.cos(tilt)
let raster
// 与 region.project 互逆。Terrarium z5 的西北角在瓦片 (22,10)。
export function pixel(projection, x, y) {
  const u = projection.x + x / projection.scale - 420
  const v = (projection.y - y / projection.scale) / 0.76 + 735
  const lon = (105 * Math.PI) / 180 + Math.atan2(u, v) / 0.57
  const sine = (1.28 - (u * u + v * v) * (0.57 / 820) ** 2) / 1.14
  return [(4096 * lon) / Math.PI - 1536, 1536 - (4096 * Math.atanh(sine)) / Math.PI]
}

export function heights() {
  if (!raster) {
    const image = new Image()
    image.src = require('./elevation.png')
    raster = image.decode().then(() => {
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const data = ctx.getImageData(0, 0, image.width, image.height).data
      const values = new Uint8Array(image.width * image.height)
      for (let i = 0; i < values.length; i++) values[i] = data[i * 4]
      return values
    })
  }
  return raster
}

function sample(values, projection, x, y) {
  const [u, v] = pixel(projection, x, y)
  if (!(u >= 0 && v >= 0 && u < 1791 && v < 1535)) return 0
  const i = Math.floor(u) + 1792 * Math.floor(v)
  const a = u % 1
  return T.MathUtils.lerp(
    values[i] * (1 - a) + values[i + 1] * a,
    values[i + 1792] * (1 - a) + values[i + 1793] * a,
    v % 1
  )
}

// 分区裁剪共用高程网格。边缘收回底板，保留原始岛屿、洞和行政区线。
const meshes = new WeakMap()
function grid(areas, values) {
  const step = areas.length === 1 ? 3 : 2
  const n = (760 / step) | 0
  const mask = document.createElement('canvas')
  mask.width = mask.height = n
  const ctx = mask.getContext('2d')
  ctx.setTransform(1 / step, 0, 0, 1 / (step * cosine), 0, (380 - 318 / cosine) / step)
  const indices = areas.map(() => [])
  areas.forEach(({ path }, i) => {
    ctx.fillStyle = 'rgb(' + (i + 1) + ',0,0)'
    ctx.fill(new Path2D(path), 'evenodd')
  })
  const data = ctx.getImageData(0, 0, n, n).data
  const positions = new Float32Array(n * n * 3)
  const id = (i) => (data[i * 4 + 3] === 255 ? data[i * 4] - 1 : -1)
  for (let i = 0; i < n * n; i++) {
    const k = id(i)
    if (!indices[k]) continue
    const x = ((i % n) + 0.5) * step - 380
    const y = 380 - (Math.floor(i / n) + 0.5) * step
    const inner = id(i - 1) === k && id(i + 1) === k && id(i - n) === k && id(i + n) === k
    const z = inner ? sample(values, areas[k].projection, x, y) * 0.104 : 0
    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z + 0.09
    if (id(i + 1) === k && id(i + n) === k && id(i + n + 1) === k)
      indices[k].push(i, i + n, i + 1, i + 1, i + n, i + n + 1)
  }
  return { positions, indices: indices.map((list) => new Uint32Array(list)) }
}

export function terrain(group, areas, values) {
  if (!meshes.has(areas)) meshes.set(areas, grid(areas, values))
  const { positions, indices } = meshes.get(areas)
  const position = new T.BufferAttribute(positions, 3)
  group.children.forEach((plate, i) => {
    if (!indices[i].length) return
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', position)
    geometry.setIndex(new T.BufferAttribute(indices[i], 1))
    const [x, y] = areas[i].point
    plate.userData.altitude = sample(values, areas[i].projection, x - 380, (318 - y) / cosine) * 0.104
    const mesh = new T.Mesh(geometry, plate.material)
    mesh.frustumCulled = false
    plate.add(mesh)
  })
}
