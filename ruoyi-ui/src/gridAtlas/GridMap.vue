<template>
  <div class="grid-map">
    <svg viewBox="46 58 706 602" aria-label="中国省级设备分布图" role="group">
      <defs>
        <linearGradient id="sea" x1="0" y1="0" x2=".32" y2="1">
          <stop stop-color="#2875bd" />
          <stop offset=".56" stop-color="#104981" />
          <stop offset="1" stop-color="#092c60" />
        </linearGradient>
        <linearGradient id="occupied" x1="0" y1="0" x2=".4" y2="1">
          <stop stop-color="#239cce" />
          <stop offset="1" stop-color="#1156a3" />
        </linearGradient>
        <radialGradient id="beacon">
          <stop stop-color="#75fff0" stop-opacity=".74" />
          <stop offset="1" stop-color="#44ffed" stop-opacity="0" />
        </radialGradient>
        <pattern id="survey" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r=".68" fill="#a3eaff" opacity=".38" />
        </pattern>
        <path id="land" :d="land" fill-rule="evenodd" />
      </defs>
      <g fill="none" stroke="#4789bf" stroke-opacity=".29" stroke-width=".75" pointer-events="none">
        <circle v-for="r in [205, 281, 310]" :key="r" cx="400" cy="329" :r="r" stroke-dasharray="2 6" />
        <circle cx="400" cy="329" r="288" stroke-width="6" stroke-dasharray="1 12" />
        <path d="M60 329H738M400 45V636" stroke-dasharray="6 8" />
      </g>
      <use href="#land" fill="#04172e" stroke="#104889" transform="translate(0 12)" />
      <use href="#land" fill="#0b396e" stroke="#1d67a0" transform="translate(0 7)" />
      <use href="#land" fill="url(#sea)" stroke="#8ccaff" stroke-width="1.1" />
      <use href="#land" fill="url(#survey)" />
      <g v-for="area in shapes" :key="area.name || 'islands'">
        <path
          class="province"
          :d="area.path"
          :fill="counts[area.name] ? 'url(#occupied)' : 'transparent'"
          stroke="#68baf4"
          stroke-width=".76"
          fill-rule="evenodd"
          :class="{ hot: area.name && selected === area.name }"
          @mouseenter="hover = area.name"
          @mouseleave="hover = ''"
          @click="pick(area.name)"
        />
      </g>
      <g
        v-for="a in labels"
        :key="a.name + 'label'"
        :transform="'translate(' + a.point + ')'"
        @click="pick(a.name)"
        @mouseenter="hover = a.name"
        @mouseleave="hover = ''"
        @focus="hover = a.name"
        @blur="hover = ''"
        role="button"
        tabindex="0"
        :aria-label="a.name + ' ' + (counts[a.name] || 0) + ' 台'"
        @keydown.enter="pick(a.name)"
        @keydown.space.prevent="pick(a.name)"
      >
        <line
          v-if="a.offset && (counts[a.name] || major(a))"
          :x2="a.offset[0]"
          :y2="a.offset[1]"
          stroke="#75acd0"
          stroke-width=".7"
        />
        <g :transform="'translate(' + (a.offset || [0, 0]) + ')'">
          <circle :r="counts[a.name] ? 12 : 7" fill="transparent" />
          <g v-if="counts[a.name]" pointer-events="none">
            <circle r="23" fill="url(#beacon)" />
            <circle class="ring" r="10" fill="none" stroke="#62ffdf" stroke-width="1.2" />
            <circle r="4.5" stroke="#edffff" stroke-width="1.8" fill="#11ffd5" />
          </g>
          <g v-if="major(a)" class="tag">
            <path d="M0 -7V-24" stroke="#aaffee" />
            <rect :x="-width(a) / 2" y="-53" :width="width(a)" height="29" rx="6" :class="{ chosen: selected === a.name }" />
            <text y="-34">{{ a.label }}　{{ counts[a.name] || 0 }}</text>
          </g>
        </g>
      </g>
    </svg>
    <small>边界数据　DataV.GeoAtlas</small>
  </div>
</template>
<script>
import { shapes } from './region'
const offsets = {
  北京: [-20, -13],
  天津: [22, -4],
  河北: [8, 6],
  山西: [-13, 2],
  陕西: [-7, 9],
  安徽: [-7, 6],
  江苏: [8, -3],
  浙江: [12, 4],
  江西: [-5, 3],
  福建: [5, 4],
  湖北: [-6, 1],
  辽宁: [15, -6],
  广东: [-3, -4],
  上海: [25, 0],
  香港: [31, 12],
  澳门: [1, 21],
  宁夏: [-9, -14],
  甘肃: [-17, 0],
  山东: [11, 5]
}
const labels = shapes.filter((a) => a.name).map((a) => ({ ...a, offset: offsets[a.label] }))
export default {
  props: { counts: Object, selected: String },
  data: () => ({ shapes, labels, land: shapes.map((s) => s.path).join(''), hover: '' }),
  methods: {
    width(a) {
      return 34 + a.label.length * 15 + String(this.counts[a.name] || 0).length * 10
    },
    near(a, b) {
      return Math.abs(a.point[0] - b.point[0]) < 105 && Math.abs(a.point[1] - b.point[1]) < 68
    },
    major(a) {
      if (this.hover === a.name) return true
      const over = labels.find((b) => b.name === this.hover)
      if (over && this.near(a, over)) return false
      if (this.selected === a.name) return true
      if (!this.counts[a.name] || Object.keys(this.counts).length > 6) return false
      return !labels.some((b) => b !== a && (this.counts[b.name] || this.selected === b.name) && this.near(a, b))
    },
    pick(name) {
      this.hover = ''
      if (name) this.$emit('filter', name)
    }
  }
}
</script>
<style scoped>
.grid-map {
  position: relative;
  min-width: 0;
  height: 100%;
  background: radial-gradient(ellipse at 51% 48%, #1460a980, transparent 69%);
}
svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  display: block;
}
path,
g[role] {
  cursor: pointer;
  transition: fill 0.2s;
}
.province:hover,
.hot {
  fill: #128eb8;
  stroke: #7ef3ff;
}
text {
  fill: #efffff;
  font: 600 14px sans-serif;
  text-anchor: middle;
}
.tag path {
  pointer-events: stroke;
}
@media (max-width: 620px) {
  .tag {
    transform: scale(1.34);
  }
}
.tag rect {
  fill: #062440;
  stroke: #5adccf;
  stroke-width: 1;
}
.tag .chosen {
  fill: #81ffe5;
  stroke: #c4fff5;
}
.chosen + text {
  fill: #042944;
}
@media (prefers-reduced-motion: no-preference) {
  .ring {
    animation: pulse 3s ease-out infinite;
  }
  @keyframes pulse {
    from {
      transform: scale(0.65);
      opacity: 1;
    }
    to {
      transform: scale(1.65);
      opacity: 0;
    }
  }
}
small {
  position: absolute;
  color: #8eb9df;
  right: 0;
  bottom: 1%;
  font-size: 10px;
}
</style>
