// One snapshot across ordered pages. Include network and pagination latency in sample age.
export function lineFeed(read, publish) {
  let timer, disposed = false, busy = false
  async function refresh() {
    if (disposed || document.hidden || busy) return
    busy = true
    try {
      const received = Date.now()
      const lines = []
      for (let page = 1; ; page++) {
        const { data } = await read(page)
        if (disposed || document.hidden) return
        if (!Array.isArray(data)) throw Error('线路快照无效')
        lines.push(...data)
        if (data.length < 500) break
      }
      publish({ lines: Object.freeze(lines), received })
    } catch {
      if (!disposed) publish(null)
    } finally {
      busy = false
      if (!disposed && !document.hidden) timer = setTimeout(refresh, 30000)
    }
  }
  function visibility() {
    clearTimeout(timer)
    if (!document.hidden) refresh()
  }
  document.addEventListener('visibilitychange', visibility)
  refresh()
  return () => {
    disposed = true
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', visibility)
  }
}
