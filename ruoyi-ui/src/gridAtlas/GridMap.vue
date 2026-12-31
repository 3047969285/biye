<template>
  <div class="grid-map">
    <div v-if="region" key="trail" class="trail" aria-label="地图层级">
      <button @click="$emit('filter', '')">← 全国</button>
      <button v-if="city" @click="$emit('city', '')">{{ region }}</button>
    </div>
    <div key="terrain" class="plot" :class="{ local: region, approaching: pending }">
      <canvas v-show="ready || !failed" ref="terrain" aria-hidden="true" />
      <svg
        ref="overlay"
        viewBox="0 0 760 650"
        @pointerdown="begin"
        @pointermove="rotate"
        @pointerleave="hover = ''"
        @pointerup="end"
        @pointercancel="end"
        @lostpointercapture="end"
        @click.capture="guardClick"
        role="group"
        :aria-label="(city || region || '全国') + '设备分布'"
      >
        <defs>
          <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="#76fff4" stop-opacity="0" />
            <stop offset="1" stop-color="#48efd7" stop-opacity=".83" />
          </linearGradient>
          <radialGradient id="pulse-halo">
            <stop stop-color="#6dffea" />
            <stop offset="1" stop-color="#4ffff0" stop-opacity="0" />
          </radialGradient>
        </defs>
        <g :key="level" class="targets" :class="{ fixed: single }">
          <g class="surface">
            <path
              v-for="a in areas"
              :key="a.code"
              :d="a.path"
              fill-rule="evenodd"
              class="province"
              :data-area="a.name"
              :class="{ flat: !ready, active: a.name === active }"
              @click="pick(a)"
            />
          </g>
          <path
            v-if="ready && raised"
            class="lifted"
            :d="raised.path"
            fill-rule="evenodd"
            fill="transparent"
            cursor="pointer"
            :data-area="raised.name"
            @click="pick(raised)"
          />
          <g v-if="ready && routes" pointer-events="none" fill="none" aria-hidden="true">
            <g
              v-for="(line, i) in links"
              :key="'wire' + i"
              :data-lane="line.lane"
              :style="{ '--period': line.seconds ? line.seconds + 's' : '1.7s' }"
              :data-route="line.from"
              :data-end="line.to"
              :class="['wire', { alarm: line.alarm, reverse: line.reverse, idle: line.active === false }]"
            >
              <path stroke="currentColor" stroke-width="8" opacity=".14" />
              <path stroke="currentColor" :stroke-width="line.width || 2" opacity=".95" />
              <path v-if="line.active !== false" class="spark" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="8 72" />
            </g>
          </g>
          <g
            v-for="a in labels"
            :data-index="areas.indexOf(a)"
            :data-area="a.name"
            :key="'pin' + a.code"
            :transform="'translate(' + a.point + ')'"
            :class="{ alarm: destinations.has(a.name) }"
            role="button"
            tabindex="0"
            :aria-label="a.name + ' ' + (totals[a.name] || 0) + ' 台'"
            @focus="hover = a.name"
            @blur="hover = ''"
            @click="pick(a)"
            @keydown.enter="pick(a)"
            @keydown.space.prevent="pick(a)"
          >
            <circle :r="totals[a.name] ? 11 : 4" fill="transparent" />
            <g v-if="totals[a.name]" pointer-events="none">
              <circle r="23" fill="url(#pulse-halo)" opacity=".67" />
              <ellipse rx="11" ry="5" fill="#11a8b8" stroke="#bffff8" stroke-width="1.2" />
              <ellipse rx="11" ry="5" class="ring" fill="none" stroke="#8affee" />
              <path d="M-3 0L-9 -28H9L3 0Z" fill="url(#beam)" />
              <path d="M0 0V-18" stroke="#deffff" stroke-width="1.5" />
              <circle v-if="destinations.has(a.name)" r="15" fill="none" stroke="#ffac56" stroke-width="2" />
              <circle cy="-18" r="3" fill="#efffff" />
              <circle r="4.6" fill="#4affa9" stroke="#fff" stroke-width="2" />
            </g>
            <g v-if="active === a.name" class="tag" :data-width="width(a)">
              <path d="M0 0V-23" stroke="transparent" stroke-width="24" pointer-events="stroke" />
              <path d="M0 -6V-23" stroke="#a4fff9" />
              <g>
                <rect
                  :x="-width(a) / 2"
                  y="-63"
                  :width="width(a)"
                  height="40"
                  rx="7"
                  :class="{ chosen: a.name === active }"
                />
                <text y="-35">{{ caption(a) }}</text>
              </g>
            </g>
          </g>
        </g>
      </svg>
      <button v-if="rotated && ready" class="north" aria-label="恢复地图视角" title="恢复地图视角" @click="resetMap">
        <i class="el-icon-refresh-left" aria-hidden="true" />
      </button>
    </div>
    <button v-if="ready && links.length" class="route-switch" :aria-pressed="routes" @click="routes = !routes">
      {{ telemetry && telemetry.lines.length ? '线路潮流' : '线路演示' }}
      <span v-if="spans.length > links.length">优先显示 {{ links.length }}/{{ spans.length }}</span>
    </button>
    <div v-if="region && route === level" class="choices" :key="level">
      <button v-for="name in unmatched" :key="'town' + name" @click="$emit('city', name)">{{ name }}</button>
      <button
        v-for="name in stations"
        :key="'site' + name"
        class="station"
        :class="{ fault: faultSites.has(name) }"
        @click="enter(name)"
      >
        <i class="el-icon-office-building" /> 进入{{ name }} <i class="el-icon-right" />
      </button>
      <span v-if="city && !stations.length">暂无变电站</span>
      <span v-else-if="!city && !towns.length && !stations.length">暂无城市记录</span>
    </div>
  </div>
</template>
<script>
import { checkPermi } from '@/utils/permission'
import { lookup } from '@/api/equipment/insight'
import { lineFeed } from './lineFeed'
import { corridors, measuredLinks, visibleLinks } from './network'
import { national, layers, division, standalone } from './geography'
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

async function districts(code) {
  if (standalone.has(code)) return []
  try {
    const data = await import(/* webpackChunkName: "cities-[request]" */ './cities/' + code + '.json')
    return data.default || data
  } catch {
    return []
  }
}

export default {
  props: {
    events: Array,
    orientations: Map,
    counts: Object,
    selected: String,
    region: String,
    city: String,
    records: Array
  },
  data: () => ({
    telemetry: null,
    now: Date.now(),
    routes: true,
    rotated: false,
    pending: null,
    areas: national,
    hover: '',
    ready: false,
    failed: false,

    level: '',
    single: false
  }),
  computed: {
    destinations() {
      const set = new Set()
      for (const e of this.events) {
        if (!this.region && e.region) set.add(e.region)
        else if (this.region && e.region === this.region && e.city) set.add(e.city)
      }
      return set
    },
    faultSites() {
      return new Set(this.events.filter((e) => e.region === this.region && e.city === this.city).map((e) => e.site))
    },
    links() {
      return visibleLinks(this.spans)
    },
    spans() {
      if (this.single || !this.telemetry) return []
      if (!this.telemetry.lines.length) return corridors(this.areas, this.totals, this.destinations)
      return measuredLinks(this.areas, this.records, this.telemetry.lines, this.region,
        Math.max(0, this.now - this.telemetry.received))
    },
    towns() {
      return [...new Set(this.records.map((r) => r.city).filter(Boolean))]
    },
    unmatched() {
      if (this.city) return []
      return this.towns.filter((name) => !this.areas.some((a) => a.name === name) || this.single)
    },
    stations() {
      const named = new Set(this.records.filter((r) => r.city).map((r) => r.site))
      const sites = new Set()
      for (const r of this.records) {
        if (r.city !== this.city || !r.site.endsWith('变电站')) continue
        if (this.city || !named.has(r.site)) sites.add(r.site)
      }
      return [...sites]
    },
    totals() {
      if (!this.region) return this.counts
      const totals = {}
      for (const { city } of this.records) if (city) totals[city] = (totals[city] || 0) + 1
      return totals
    },
    labels() {
      if (this.city || this.single) return []
      const pins = this.areas.filter(a => a.name)
      if (!this.raised) return pins
      return [...pins.filter(a => a !== this.raised), this.raised]
    },
    raised() {
      return this.active && this.areas.find((a) => a.name === this.active)
    },
    active() {
      return this.single ? '' : this.pending || this.hover || this.city || this.selected
    },
    route() {
      return JSON.stringify([this.region, this.city])
    }
  },
  watch: {
    route: { immediate: true, handler: 'load' },
    telemetry: { immediate: true, handler: 'expire' },
    active: 'highlight',
    hover() {
      this.map?.refresh()
    },
    routes() {
      this.map?.refresh()
    },
    links() {
      this.map?.refresh()
    },
    totals: 'highlight'
  },
  async mounted() {
    const allowed = ['equipment:device:list','equipment:status:list','equipment:alertRecord:list']
    if (allowed.every(p => checkPermi([p]))) {
      this.stopLines = lineFeed(page => lookup('lines', { page }), snapshot => { this.telemetry = snapshot })
    }
    try {
      const { relief } = await import(/* webpackChunkName: "grid-relief" */ './relief')
      if (this.dead) return
      this.map = relief(this.$refs.terrain, this.$refs.overlay)
      this.renderMap()
    } catch (e) {
      this.fallback()
    }
  },
  beforeDestroy() {
    this.dead = true
    this.stopLines?.()
    clearTimeout(this.expiry)
    clearTimeout(this.timer)
    if (this.map) this.map.dispose()
  },
  methods: {
    expire() {
      clearTimeout(this.expiry)
      this.now = Date.now()
      if (!this.telemetry) return
      let next = Infinity
      for (const line of this.telemetry.lines) {
        if (!Number.isFinite(line.age)) continue
        const delay = this.telemetry.received + 90000 - line.age - this.now
        if (delay > 0 && line.age >= 0) next = Math.min(next, delay)
      }
      if (Number.isFinite(next)) this.expiry = setTimeout(this.expire, Math.max(100, Math.ceil(next)))
    },
    begin(e) {
      this.appearance?.cancel()
      if (!this.map || this.pending || !e.isPrimary || e.button !== 0) return
      this.suppress = false
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, size: this.$refs.overlay.clientWidth }
      e.target.setPointerCapture(e.pointerId)
    },
    rotate(e) {
      const drag = this.drag
      if (!drag) {
        // Extrusion can move a boundary under a stationary pointer. Only user movement changes focus.
        if (!this.pending && e.pointerType !== 'touch') this.hover = e.target.closest('[data-area]')?.dataset.area || ''
        return
      }
      if (drag.id !== e.pointerId) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      if (!this.suppress && Math.hypot(dx, dy) < 6) return
      this.suppress = true
      this.rotated = true
      this.map.rotate(dx / drag.size, dy / drag.size)
      drag.x = e.clientX
      drag.y = e.clientY
    },
    end(e) {
      if (!this.drag || e.pointerId !== this.drag.id) return
      if (this.suppress) this.$emit('orientation', this.level, this.map.orientation())
      this.drag = null
    },
    guardClick(e) {
      if (this.suppress && e.detail) e.stopPropagation()
      this.suppress = false
    },
    resetMap() {
      this.rotated = false
      this.$emit('orientation', this.level, null)
      this.map.reset()
    },
    async load() {
      this.drag = null
      this.rotated = false
      clearTimeout(this.timer)
      this.hover = ''
      const route = this.route
      const parent = division(this.region)
      const children = parent ? await districts(parent.properties.adcode) : []
      if (this.dead || route !== this.route) return
      const focus = children.find((a) => a.properties.name === this.city)
      this.single = !!parent && (!children.length || !!this.city)
      this.areas = this.prepared?.route === route ? this.prepared.areas
        : !parent ? national : layers(focus ? [focus] : children.length ? children : [parent])
      this.prepared = null
      this.pending = null
      this.level = route
      this.renderMap()
    },
    fallback() {
      this.drag = null
      this.$refs.overlay?.querySelector('.surface')?.removeAttribute('transform')
      if (this.map) this.map.dispose()
      this.map = null
      this.failed = true
      this.ready = false
    },
    renderMap() {
      if (!this.map) return
      try {
        const pose = this.orientations?.get(this.level)
        this.rotated = !!pose
        this.map.show(this.areas, pose)
        this.highlight()
        this.ready = true
      } catch (e) {
        this.fallback()
      }
    },
    highlight() {
      if (this.map) this.map.mark(this.single ? {} : this.totals, this.active)
    },
    caption(a) {
      const label = this.region ? a.name : a.label
      return this.hover === a.name ? label + ' ' + (this.totals[a.name] || 0) : label
    },
    width(a) {
      return Math.min(330, 30 + this.caption(a).length * 23)
    },

    async stage(a) {
      const region = this.region || a.name
      const city = this.region ? a.name : ''
      this.$emit('prepare', region, city)
      const parent = division(region)
      if (!parent) return
      const children = await districts(parent.properties.adcode)
      if (this.dead || this.pending !== a.name || !this.map) return
      const focus = children.find(child => child.properties.name === city)
      const areas = layers(focus ? [focus] : children.length ? children : [parent])
      this.prepared = { route:JSON.stringify([region,city]), areas }
      this.map.prepare(areas)
    },
    navigate(name) {
      if (this.pending) return true
      const area = this.areas.find(item => item.name === name)
      if (!area || this.single || this.route !== this.level) return false
      this.pick(area)
      return true
    },
    pick(a) {
      if (!a || !a.name || this.single || this.route !== this.level || this.pending) return
      const event = this.region ? 'city' : 'filter'
      const next = () => this.$emit(event, a.name)
      if (!this.map || reduced()) return next()
      this.pending = a.name
      this.highlight()
      this.stage(a).catch(() => { this.prepared = null })
      this.map.approach(a.point)
      this.timer = setTimeout(next, 420)
    },
    reveal() {
      const plot = this.$refs.terrain.parentElement
      if (this.region || this.rotated || this.pending || !plot.animate || reduced()) return
      this.appearance = plot.animate([
        { transform:'scale(.65)', opacity:.3 },
        { transform:'none', opacity:1 }
      ],{ duration:850, easing:'cubic-bezier(.17,.64,.24,1)' })
    },
    enter(name) {
      if (!this.pending && this.stations.includes(name)) this.$emit('station', name)
    }
  }
}
</script>
<style scoped>
.wire {
  color: #6afffa;
}
.wire.idle { color:#799ab1; }
.wire.alarm {
  color: #ff9a41;
}
.alarm .ring {
  stroke: #ff9635;
}
.alarm circle:last-child,
.alarm ellipse:first-of-type {
  fill: #ffb261;
  stroke: #ffe4b3;
}
.choices button.station.fault {
  background: #ffb261;
}
.route-switch {
  position: absolute;
  bottom: 2%;
  left: 3%;
  z-index: 2;
  font-size: 17px;
  color: #b1cae4;
}
.route-switch::before {
  content: '◇';
  margin-right: 6px;
}
.route-switch[aria-pressed='true'] {
  color: #74f9e6;
}
.route-switch[aria-pressed='true']::before {
  content: '◆';
}
@media (prefers-reduced-motion: no-preference) {
  .spark {
    animation: transit var(--period) linear infinite;
  }
  .reverse .spark { animation-direction: reverse; }
  .wire.alarm path:first-child { animation: flare 1.25s ease-in-out infinite alternate; }
  @keyframes flare { to { opacity:.55; stroke-width:14; }
  }
  @keyframes transit {
    to {
      stroke-dashoffset: -80;
    }
  }
}
.grid-map {
  position: relative;
  min-width: 0;
  height: 100%;
  background: radial-gradient(ellipse, #0e579270, transparent 70%);
}
.plot {
  position: absolute;
  inset: 0;
}
@media (min-width: 1001px) {
  /* 全国图与设备共用边缘留白，只有省界以内和标记接收地图操作。 */
  .plot:not(.local) {
    inset: -5% -8% -5% -7%;
    z-index: 1;
    pointer-events: none;
  }
  .plot:not(.local):not(.approaching) .targets {
    pointer-events: auto;
  }
}
.plot.local {
  inset: 9% 0 18%;
}
canvas,
svg {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: contain;
  inset: 0;
}
canvas {
  filter: drop-shadow(0 14px 12px #00112caa) drop-shadow(0 3px 4px #008df44d);
}
.north {
  position: absolute;
  right: 14%;
  bottom: 7%;
  pointer-events: auto;
  background: #082541d9;
  border: 1px solid #58dbed85;
  border-radius: 50%;
  width: 42px;
  height: 42px;
  font-size: 22px;
}
.targets {
  touch-action: none;
}
.province {
  fill: transparent;
  cursor: pointer;
}
.fixed .province {
  cursor: grab;
}
.province.flat {
  fill: #104c82;
  stroke: #76caff;
}
.province.flat.active,
.province.flat:hover {
  fill: #0da8b9;
}
g[role] {
  cursor: pointer;
}
.tag rect {
  fill: #052440;
  stroke: #68e8e8;
}
.tag text {
  font: 600 22px sans-serif;
  fill: #f0ffff;
  text-anchor: middle;
}
.alarm .tag .chosen {
  stroke: #ffc27b;
  fill: #10263d;
}
.trail,
.choices {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  left: 0;
  right: 0;
  z-index: 1;
  flex-wrap: wrap;
}
.trail {
  top: 2%;
  font-size: clamp(20px, 1.7vw, 34px);
}
.trail > * + *:before {
  content: '／';
  color: #5284ab;
  margin-right: 10px;
}
button {
  cursor: pointer;
  background: none;
  color: #81fce1;
  border: 0;
  padding: 7px 0;
  font: inherit;
}
button:disabled {
  color: #f1fbff;
  cursor: default;
}
.choices {
  font-size: clamp(21px, 1.7vw, 34px);
  bottom: 3%;
  max-height: 18%;
  overflow: auto;
  color: #bfd8ed;
}
.choices button {
  border-radius: 24px;
  border: 1px solid #4aaecc;
  padding: 9px 16px;
  background: #092953;
}
.choices button.station {
  background: #7ff8df;
  color: #082945;
  font-weight: 600;
}
.choices button:hover {
  background: #bdfff6;
  color: #041832;
}
.station i {
  margin: 0 6px;
}
@media (prefers-reduced-motion: no-preference) {
  .ring {
    animation: pulse 2.8s ease-out infinite;
  }
  .targets {
    animation: appear 0.62s ease-out;
  }
  .choices {
    animation: appear 0.52s ease-out;
  }
  .approaching .targets {
    opacity: 0;
    animation: none;
  }
  .plot.approaching {
    opacity: 0.53;
    transition: opacity 0.42s ease-in;
    pointer-events: none;
  }
  .plot:not(.approaching) {
    transition: opacity 0.3s ease-out;
  }
  @keyframes pulse {
    from {
      transform: scale(0.7);
    }
    to {
      transform: scale(1.8);
      opacity: 0;
    }
  }
  @keyframes appear {
    0%,
    45% {
      opacity: 0;
    }
    100% {
      opacity: 1;
    }
  }
}
@media (max-width: 620px) {
  .trail {
    top: 0;
    font-size: 18px;
    gap: 5px;
  }
  .choices {
    bottom: 0;
    font-size: 18px;
  }
}
@media (min-width:901px) {
  .choices { bottom:calc(72px + 3svh); max-height:14%; }
  .plot.local { bottom:calc(110px + 8svh); }
  .route-switch { bottom:calc(72px + 3svh); }
  .plot.local ~ .route-switch { top:2%; bottom:auto; }
}
</style>
