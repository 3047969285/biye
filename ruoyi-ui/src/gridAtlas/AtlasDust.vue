<template>
  <div v-once class="atmosphere" aria-hidden="true">
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <g v-for="(layer, i) in layers" :key="i" :class="i ? 'near' : 'far'">
        <g v-for="(p, j) in layer" :key="j" :transform="'translate('+p.x+' '+p.y+')'" :opacity="p.alpha">
          <circle v-if="p.r > 1.4" :r="p.r*3" opacity=".11" />
          <circle :r="p.r" />
        </g>
      </g>
    </svg>
  </div>
</template>
<script>
// Stable decorative field, independent of the geographic markers and WebGL loop.
function dust(count, seed, size) {
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
  return Object.freeze(Array.from({ length: count }, () => ({
    x: Math.round(next()*1600), y: Math.round(next()*900),
    r: size*(.45+next()*.55), alpha:.25+next()*.65
  })))
}
const layers = Object.freeze([dust(180, 17, 1), dust(48, 93, 1.9)])
export default { data: () => ({ layers }) }
</script>
<style scoped>
.atmosphere,svg {position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}
svg {fill:#8dbfff;opacity:.8;mask-image:linear-gradient(110deg,transparent,#000 42%,#000 90%,transparent)}
.near {fill:#bcf7ff}
@media (prefers-reduced-motion:no-preference) and (min-width:951px) {
  .far {animation:drift 36s ease-in-out alternate infinite}
  .near {animation:drift 17s ease-in-out alternate-reverse infinite}
  @keyframes drift {to {transform:translate(22px,-42px);opacity:.55}}
}
@media (max-width:950px) { .near {display:none} }
</style>
