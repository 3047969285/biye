// Only render server locator syntax as buttons. No HTML or arbitrary URLs.
export function references(text) {
  const regex = /【原文\|([a-f0-9-]{36})\|([1-9]\d{0,6})\|([^|【】\r\n]+)】/g
  const refs = new Map()
  let match
  while ((match = regex.exec(text || ''))) {
    const [, id, seq, label] = match
    if (!refs.has(id + label)) refs.set(id + label, { id, seq, label })
  }
  return [...refs.values()]
}

export function withoutRefs(text) {
  return (text || '').replace(/【原文\|[^】]*(?:】|$)/g, '').replace(/\s*依据\s*$/, '')
}
