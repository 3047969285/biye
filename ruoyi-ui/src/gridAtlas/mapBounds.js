// 旋转后的极值只会出现在凸包上。保留原始边界供建模和点选，取景单独使用外轮廓。
const cache = new WeakMap()

function half(points) {
  const chain = []
  for (const point of points) {
    while (chain.length >= 2) {
      const a = chain[chain.length - 2]
      const b = chain[chain.length - 1]
      const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])
      if (cross > 0) break
      chain.pop()
    }
    chain.push(point)
  }
  chain.pop()
  return chain
}

export function outline(areas, cosine) {
  const saved = cache.get(areas)
  if (saved && saved.cosine === cosine) return saved.points
  const points = []
  for (const area of areas) {
    for (const polygon of area.rings) {
      for (const point of polygon[0]) points.push(point)
    }
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const result = []
  for (const [x, y] of half(points).concat(half(points.reverse()))) {
    result.push(x - 380, (318 - y) / cosine)
  }
  cache.set(areas, { cosine, points: result })
  return result
}
