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

// 联络线只在两端都能定位到当前地图且跨区时显示。正功率从上游流向下游。
export function measuredLinks(areas, records, lines, region, elapsed) {
  const indices = new Map(areas.map((a, index) => [a.name, index]))
  const endpoints = new Map()
  for (const row of records) {
    if (region && row.region !== region) continue
    const name = region ? row.city : row.region
    if (name && indices.has(name)) endpoints.set(String(row.d.deviceId), indices.get(name))
  }
  const result = []
  for (const line of lines) {
    const from = endpoints.get(line.upstream)
    const to = endpoints.get(line.downstream)
    if (from == null || to == null || from === to) continue
    const fresh = Number.isFinite(line.age) && line.age >= 0 && line.age + elapsed < 90000
    const valid = fresh && Number.isFinite(line.mw) && Number.isFinite(line.rated) && line.rated > 0
    const load = valid ? Math.min(1.5, Math.abs(line.mw) / line.rated) : 0
    result.push({
      from, to, alarm: fresh && line.alarm === 1, active: load > 0,
      reverse: valid && line.mw < 0, seconds: 3 / (1 + 2 * load), width: 2 + 2.4 * load
    })
  }
  return result
}

// Keep warning routes visible even when many lines share the same pair of map anchors.
export function visibleLinks(spans) {
  if (!spans.length || spans[0].width == null) return spans
  const lanes = new Map()
  const visible = []
  const ranked = spans.slice().sort((a,b) => Number(b.alarm) - Number(a.alarm) || b.width - a.width)
  for (const span of ranked) {
    const pair = Math.min(span.from,span.to) + ':' + Math.max(span.from,span.to)
    const lane = lanes.get(pair) || 0
    if (lane >= 7) continue
    lanes.set(pair, lane + 1)
    visible.push({...span,lane})
    if (visible.length === 500) break
  }
  return visible.reverse()
}
