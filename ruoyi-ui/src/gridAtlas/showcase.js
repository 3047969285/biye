// 只累计可见预览的播放时间，切回标签页时不追赶后台帧。
export function showcase(view, step) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  const { controls } = view
  let next, last, wake
  let enabled = false
  let paused = false
  let elapsed = 0
  const reset = () => {
    last = undefined
    elapsed = 0
    controls.autoRotate = false
    view.invalidate()
  }
  const start = () => {
    clearTimeout(wake)
    paused = true
    reset()
  }
  const end = () => {
    clearTimeout(wake)
    wake = setTimeout(() => {
      paused = false
      reset()
    }, 5000)
  }
  controls.addEventListener('start', start)
  controls.addEventListener('end', end)
  media.addEventListener('change', reset)
  view.turn = (time) => {
    const active = enabled && !media.matches && !document.hidden && !paused
    controls.autoRotate = Boolean(active)
    const dt = last === undefined ? 0 : Math.min(100, time - last)
    last = active ? time : undefined
    if (active) {
      if (step) step(dt / 1000)
      elapsed += dt
      controls.autoRotateSpeed = 0.85 * Math.min(1, elapsed / 850)
      if (next && elapsed >= 12000) {
        elapsed = 0
        next()
      }
    }
    return dt / 1000
  }
  document.addEventListener('visibilitychange', reset)
  return {
    present(play, callback) {
      enabled = play
      next = callback
      reset()
    },
    dispose() {
      clearTimeout(wake)
      document.removeEventListener('visibilitychange', reset)
      media.removeEventListener('change', reset)
      controls.removeEventListener('start', start)
      controls.removeEventListener('end', end)
    }
  }
}
