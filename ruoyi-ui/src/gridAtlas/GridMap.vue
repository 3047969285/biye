<template>
  <div class="grid-map">
    <svg viewBox="48 65 700 590" aria-label="中国省级设备分布图" role="group">
      <defs>
        <linearGradient id="sea" x1="0" y1="0" x2=".65" y2="1">
          <stop stop-color="#246aa8" />
          <stop offset="1" stop-color="#09356c" />
        </linearGradient>
        <pattern id="survey" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r=".68" fill="#8fcfff" opacity=".36" />
        </pattern>
        <path id="land" :d="land" fill-rule="evenodd" />
      </defs>
      <g fill="none" stroke="#428aca" stroke-opacity=".23" stroke-width=".7">
        <circle v-for="r in [182, 260, 327]" :key="r" cx="400" cy="325" :r="r" stroke-dasharray="3 5" />
        <path d="M60 325H738M400 75V636" />
      </g>
      <use href="#land" fill="#061d44" stroke="#2380cc" transform="translate(0 10)" />
      <use href="#land" fill="#0a4181" stroke="#226399" transform="translate(0 6)" />
      <use href="#land" fill="url(#sea)" stroke="#7fbfff" stroke-width="1.2" />
      <use href="#land" fill="url(#survey)" />
      <g v-for="area in shapes" :key="area.name || 'islands'">
        <path
          :d="area.path"
          :fill="counts[area.name] ? '#117db2' : 'transparent'"
          stroke="#68bfff"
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
        role="button"
        tabindex="0"
        :aria-label="a.name + ' ' + (counts[a.name] || 0) + ' 台'"
        @keydown.enter="pick(a.name)"
        @keydown.space.prevent="pick(a.name)"
      >
        <line v-if="a.offset" :x2="a.offset[0]" :y2="a.offset[1]" stroke="#75acd0" stroke-width=".7" />
        <g :transform="'translate(' + (a.offset || [0, 0]) + ')'">
          <circle v-if="counts[a.name]" r="12" fill="#48ffda" opacity=".22" />
          <circle v-if="counts[a.name]" r="4.6" stroke="#e0fff7" fill="#35ffd6" />
          <text :y="counts[a.name] ? -10 : 4" :class="{ active: counts[a.name] || selected === a.name }">
            {{ a.label }}{{ counts[a.name] ? ' ' + counts[a.name] : '' }}
          </text>
        </g>
      </g>
    </svg>
    <div class="map-caption">{{ hover ? hover + ' · ' + (counts[hover] || 0) + ' 台' : '省级汇总 · 选择区域查看设备' }}</div>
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
    pick(name) {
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
  background: radial-gradient(ellipse, #0d408d7a, transparent 68%);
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
path:hover,
.hot {
  fill: #1487c7;
  stroke: #7ef3ff;
}
text {
  fill: #c1e4ff;
  font: 11.5px sans-serif;
  text-anchor: middle;
  paint-order: stroke;
  stroke: #083569;
  stroke-width: 2px;
}
text.active,
g[role]:hover text {
  fill: #85ffeb;
  font-weight: bold;
}
.map-caption,
small {
  position: absolute;
  bottom: 4%;
  color: #8eb9df;
  font-size: 12px;
}
small {
  right: 0;
  bottom: 1%;
  font-size: 10px;
}
</style>
