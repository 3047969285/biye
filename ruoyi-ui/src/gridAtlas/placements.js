import { bays, phases, tower as incoming } from './routes'

export const layout = [
  ['tower', incoming.x, incoming.z, incoming.scale, 0],
  ['gis', 7.13, 1.15, 0.67, 0.14],
  ['cabinet', 5.96, 3.55, 0.38, 0.14],
  ['solar', 7.03, -4.44, 0.76, 1.98],
  ['solar', 7.03, -2.52, 0.76, 1.98],
  ['storage', 7.53, 3.55, 0.65, 0.14]
]
for (const x of bays) {
  layout.push(
    ['disconnect', x, -3, 0.82, 0.15],
    ['breaker', x, -1.27, 0.82, 0.15],
    ['transformer', x, 2.55, 0.71, 0.325]
  )
  for (const p of phases) layout.push(['instrument', x + p, -0.14, 0.34, 0.835], ['arrester', x + p, 1.03, 0.44, 0])
}

// Stable IDs describe the bay and phase, independent of render order and mesh batching.
export const slots = layout.map(([type,x,z,scale,y]) => {
  const branch = bays.findIndex(center => Math.abs(x-center) <= 1.01) + 1
  const phase = ['instrument','arrester'].includes(type) ? 'ABC'[Math.round(x-bays[branch-1])+1] : ''
  const side = type === 'solar' ? (z < -3 ? '北排' : '南排') : ''
  const label = (branch ? ['','Ⅰ路','Ⅱ路'][branch] : '') + (phase ? ' · '+phase+'相' : '') + side
  return { type, id:[type,branch,phase,side].join('/'), label:label || '主机位', x,z,branch, height:y+2*scale }
})

export function nearest(type, point) {
  let best, distance = Infinity
  for (const s of slots) {
    if (s.type !== type) continue
    const d = (s.x-point.x)**2 + (s.z-point.z)**2
    if (d < distance) {
      distance = d
      best = s
    }
  }
  return best?.id
}

export function assigned(records, pairs, classify) {
  const result = new Map()
  if (!Array.isArray(pairs)) return result
  const used = new Set()
  const kinds = new Map(records.map(d => [String(d.deviceId),classify(d)]))
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length !== 2) continue
    const [id, slot] = pair
    if (used.has(slot) || result.has(id) || !slots.some(s => s.id === slot && s.type === kinds.get(id))) continue
    used.add(slot)
    result.set(id,slot)
  }
  return result
}
