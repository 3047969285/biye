// Keep the geographic target under the camera during the handoff to the model.
export function depart(grid, row = null) {
  if (!grid?.map || !Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const name = grid.region ? row?.city : row?.region
  if (row && grid.region && row.region !== grid.region) return
  const index = grid.areas.findIndex(a => name && a.name === name)
  if (row && index < 0 && !grid.city && name) return
  const source = grid.$refs.terrain
  const rect = source.getBoundingClientRect()
  const pin = grid.$refs.overlay.querySelector('[data-index="' + index + '"] circle')
  const center = pin?.getBoundingClientRect() || rect
  const x = center.left + center.width / 2
  const y = center.top + center.height / 2
  // The map is unmounted on entry. Reuse its last presented frame without a
  // synchronous WebGL redraw and GPU-to-canvas copy in the click handler.
  return bridge(source, grid.$el.parentNode, x, y, true)
}

export function bridge(source, host, x, y, reuse = false) {
  if (!source?.width || !source.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rect = source.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  x ??= rect.left + rect.width/2
  y ??= rect.top + rect.height/2
  const shot = reuse ? source : document.createElement('canvas')
  if (!reuse) {
    const scale = Math.min(1, 1920/Math.max(source.width,source.height))
    shot.width = Math.max(1, Math.round(source.width*scale))
    shot.height = Math.max(1, Math.round(source.height*scale))
    const ctx = shot.getContext('2d')
    if (!ctx) return
    ctx.drawImage(source, 0, 0, shot.width, shot.height)
  }
  Object.assign(shot.style, {
    position:'fixed', filter:'none', pointerEvents:'none', zIndex:5, left:rect.left + 'px', top:rect.top + 'px',
    width:rect.width + 'px', height:rect.height + 'px', transformOrigin:(x-rect.left)+'px '+(y-rect.top)+'px'
  })
  shot.style.objectFit = 'contain'
  host.appendChild(shot)
  const dx = innerWidth / 2 - x
  const dy = innerHeight / 2 - y
  const flight = shot.animate([
    { transform:'none', opacity:1 },
    { transform:'translate('+dx*.35+'px,'+dy*.35+'px) scale(1.665)', opacity:.94, offset:.35 },
    { transform:'translate('+dx+'px,'+dy+'px) scale(2.9)', opacity:0 }
  ], {duration:780, easing:'cubic-bezier(.35,0,.25,1)'})
  flight.onfinish = flight.oncancel = () => shot.remove()
  return flight
}
