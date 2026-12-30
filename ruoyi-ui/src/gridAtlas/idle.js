// Safari versions without idle callbacks can still yield between groups.
export function idle(callback, timeout = 120) {
  if (window.requestIdleCallback && window.cancelIdleCallback) {
    const id = window.requestIdleCallback(callback, {timeout})
    return () => window.cancelIdleCallback(id)
  }
  const id = window.requestAnimationFrame(() => callback({didTimeout:true}))
  return () => window.cancelAnimationFrame(id)
}
