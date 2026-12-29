// 没有物理线路台账，仅用最短连通树表达演示路径；告警只标记目标的入线。
export function corridors(areas, totals, target) {
  const targets = target instanceof Set ? target : new Set([target])
  const points = areas.map((a, index) => ({ ...a, index })).filter((a) => a.name && totals[a.name])
  if (points.length < 2) return []
  const remaining = new Set(points)
  const start = points.find((p) => !targets.has(p.name)) || points[0]
  remaining.delete(start)
  const tree = [start]
  const lines = []
  while (remaining.size) {
    let best = Infinity,
      from,
      to
    for (const a of tree)
      for (const b of remaining) {
        const distance = Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1])
        if (distance < best) {
          best = distance
          from = a
          to = b
        }
      }
    lines.push({ from: from.index, to: to.index, alarm: targets.has(to.name) })
    remaining.delete(to)
    tree.push(to)
  }
  return lines
}

// 只接受告警类型中明确、唯一的分路标识，不按设备顺序或同名场站猜测。
export function circuitOf(alert) {
  const label = String(alert?.alertType || '')
  const first = label.includes('Ⅰ路')
  const second = label.includes('Ⅱ路')
  return first === second ? 0 : first ? 1 : 2
}
