// Ephemeral context contains local model labels only, never telemetry or free-form messages.
let active
export function inspect(deviceId, model) {
  active = { deviceId, names: model.parts.map((p) => p.name), part: model.current?.name }
  return { path: '/ai-chat', query: { deviceId, source: 'model' } }
}
export function context(query) {
  return query.source === 'model' && active && active.deviceId === query.deviceId ? active : null
}
export function mention(message, query) {
  const selection = context(query)
  if (!selection || !message.fromModel || message.fromModel !== selection || message.role !== 'ai') return null
  const names = selection.names.filter((n) => String(message.content).includes(n))
  return names.length === 1 ? names[0] : null
}
