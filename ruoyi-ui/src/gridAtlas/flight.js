// Keep the geographic target under the camera during the handoff to the model.
export function depart(grid, row) {
  if (!grid?.map || !Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const name = grid.region ? row.city : row.region
  if (grid.region && row.region !== grid.region) return
  const index = grid.areas.findIndex(a => name && a.name === name)
  if (index < 0) return
  const source = grid.$refs.terrain
  const rect = source.getBoundingClientRect()
  const pin = grid.$refs.overlay.querySelector('[data-index="' + index + '"] circle')
  const center = pin?.getBoundingClientRect() || rect
  const x = center.left + center.width / 2
  const y = center.top + center.height / 2
  const shot = document.createElement('canvas')
  shot.width = source.width
  shot.height = source.height
  const ctx = shot.getContext('2d')
  if (!ctx) return
  grid.map.draw()
  ctx.drawImage(source, 0, 0)
  Object.assign(shot.style, {
    position:'fixed', pointerEvents:'none', zIndex:5, left:rect.left + 'px', top:rect.top + 'px',
    width:rect.width + 'px', height:rect.height + 'px', transformOrigin:(x-rect.left)+'px '+(y-rect.top)+'px'
  })
  grid.$el.parentNode.appendChild(shot)
  const dx = innerWidth / 2 - x
  const dy = innerHeight / 2 - y
  const flight = shot.animate([
    { transform:'none', opacity:1 },
    { transform:'translate('+dx+'px,'+dy+'px) scale(2.9)', opacity:0 }
  ], {duration:710, easing:'cubic-bezier(.35,0,.25,1)'})
  flight.onfinish = flight.oncancel = () => shot.remove()
  return flight
}
