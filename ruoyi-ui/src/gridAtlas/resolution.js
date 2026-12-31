// 只统计连续绘制的帧。空闲、后台恢复和装配停顿不参与调档。
export function quality(maximum) {
  let last,
    sum = 0,
    count = 0,
    fast = 0
  let ratio = maximum
  return (time) => {
    const delta = time - last
    last = time
    if (!(delta > 0 && delta < 120)) {
      count = sum = fast = 0
      return
    }
    sum += delta
    if (++count < 45) return
    const mean = sum / count
    count = sum = 0
    fast = mean < 18.5 ? fast + 1 : 0
    const next =
      mean > 24 ? Math.max(Math.min(0.8, maximum), ratio * 0.8) : fast >= 4 ? Math.min(maximum, ratio + 0.15) : ratio
    if (next === ratio) return
    fast = 0
    ratio = next
    return ratio
  }
}

// Bound the WebGL layer only. UI labels keep the screen's native resolution.
export function bufferRatio(width, height, ratio) {
  return Math.min(ratio, Math.sqrt(4000000 / (width * height)) * Math.min(1, ratio))
}

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
