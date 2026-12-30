// The optional span is a Unicode code-point range inside a stored chunk.
export function references(text) {
  const regex = /【原文\|([a-f0-9-]{36})\|([1-9]\d{0,6})(?::(\d{1,4}):(\d{1,4}))?\|([^|【】\r\n]+)】/g
  const refs = new Map()
  let match
  while ((match = regex.exec(text || ''))) {
    const [, id, seq, start, end, label] = match
    const ref = { id, seq, label }
    if (Number(end) > Number(start)) Object.assign(ref, { start: Number(start), end: Number(end) })
    if (!refs.has(id + label)) refs.set(id + label, ref)
  }
  return [...refs.values()]
}

export function withoutRefs(text) {
  return (text || '').replace(/【原文\|[^】]*(?:】|$)/g, '').replace(/\s*依据\s*$/, '')
}

const compact = text => text.normalize('NFKC').replace(/\s/g, '').toLowerCase()

// Recheck the selected sentence against the final answer, excluding reference labels.
function supportedExcerpt(body, selected, answer) {
  const reply = compact(withoutRefs(answer).split('\n依据')[0]).replace(/[。！？,，.、]/g, '')
  if (reply.length < 2) return selected
  const fragments = body.match(/[^。！？\n]+[。！？]?/g) || []
  let best = selected
  let weight = 0
  for (const fragment of fragments) {
    const text = compact(fragment).replace(/[。！？,，.、]/g, '')
    const numbers = text.match(/\d+(?:\.\d+)?/g) || []
    let score = numbers.filter(value => reply.includes(value)).length * 4
    for (let i = 0; i + 2 < text.length; i++) {
      if (reply.includes(text.slice(i, i + 3))) score++
    }
    if (reply.length >= 3 && text.includes(reply)) score += 12
    if (score > weight || (score === weight && fragment === selected)) {
      weight = score
      best = fragment
    }
  }
  return weight >= 2 ? best : selected
}

export function highlights(page, ref, answer = '') {
  const chars = Array.from(page.body)
  const start = ref.start || 0
  const end = Math.min(ref.end || chars.length, chars.length)
  const excerpt = supportedExcerpt(page.body, chars.slice(start, end).join('') || page.body, answer)
  const target = compact(excerpt)
  const boxes = []
  for (const [text, x, y, w, h] of page.boxes || []) {
    const line = compact(text)
    if (!line || !target || (!line.includes(target) && !(line.length > 1 && target.includes(line)))) continue
    boxes.push({ left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' })
  }
  const at = page.content.indexOf(excerpt, page.offset || 0)
  const pos = at >= 0 ? at : page.content.indexOf(excerpt)
  return {
    boxes, excerpt,
    before: pos < 0 ? '' : page.content.slice(0, pos),
    after: pos < 0 ? '' : page.content.slice(pos + excerpt.length)
  }
}
