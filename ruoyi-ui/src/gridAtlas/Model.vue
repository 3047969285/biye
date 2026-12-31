<template>
  <section class="machine" :class="{ wide: expanded, stationView: yard }">
    <div v-if="expanded && yard" key="controls" class="site-controls">
      <slot name="station" />
      <button
        v-if="stationAlert"
        class="station-alert"
        @click="$emit('trace-station', stationAlert)"
      >
        <i class="el-icon-warning-outline" /> {{ stationAlert.alertType || '设备告警' }} ↗
      </button>
      <div v-if="parts.length" class="sim">
        <button :aria-pressed="playing" @click="run">{{ playing ? '停止仿真' : '运行仿真' }}</button>
        <template v-if="playing">
          <button
            v-for="(name, i) in ['双路', 'Ⅰ 路', 'Ⅱ 路']"
            :key="name"
            :aria-pressed="feed === i"
            @click="selectFeed(i)"
          >
            {{ name }}
          </button>
        </template>
      </div>
      <select v-if="parts.length" class="light-mode" aria-label="场景光照" v-model.number="lighting">
        <option :value="-1">自动 · {{ weather.weather || '昼夜' }}</option>
        <option v-for="(item,i) in ['晴日','阴天','暮色','夜景']" :key="item" :value="i">{{ item }}</option>
      </select>
      <div v-if="parts.length" class="perspectives">
        <button :aria-pressed="road" @click="toggleView('road')">巡检</button>
        <button :aria-pressed="!aerial && !road" @click="toggleView('wide')">全景</button>
        <button class="vantage" :aria-pressed="aerial" @click="toggleView('above')">俯瞰</button>
      </div>
      <div v-if="parts.length" class="controls-hint">
        {{ road ? '点击后 WASD 移动 · 拖动环顾' : '拖动旋转 · 滚轮缩放 · 点选设备' }}
      </div>
      <slot name="navigation" />
    </div>
    <div key="viewport" ref="viewport" class="frame">
      <canvas
        v-show="!failed && kind"
        key="webgl"
        ref="canvas"
        :tabindex="road ? 0 : -1"
        :title="road ? 'WASD 或方向键移动，拖动环顾' : operating ? animation + '演示' : null"
        :aria-label="title + ' 三维结构'"
      />
      <canvas key="snapshot" ref="previous" class="previous" aria-hidden="true" />
      <button v-if="yard && marker && parts.length" ref="pin" class="bay-marker" :class="{ hot:marker.alert }"
        @click="$emit('marker')">{{ marker.label }} ↗</button>
      <p v-if="!kind">此类型暂无对应模型</p>
      <p v-else-if="failed">无法启用三维视图，请检查 WebGL 2 支持后重试。<button @click="init">重试</button></p>
      <p v-else-if="!parts.length">正在装配模型…</p>
    </div>
    <div class="inspector" v-if="expanded && !yard && kind">
      <template v-if="assetPath">
        <h2>{{ panelOpen ? '控制箱示例' : '装配模型' }}</h2>
        <template v-if="assemblyNames.length > 1">
          <select class="light-mode component" v-model.number="isolated" @change="spread">
            <option :value="-1">全部零件 · {{ assemblyNames.length }}</option>
            <option v-for="(name,i) in assemblyNames" :key="i" :value="i">{{ i+1 }} · {{ name }}</option>
          </select>
          <label v-if="isolated < 0" class="slice">拆解
            <input aria-label="装配拆解" type="range" min="0" max="100" v-model.number="fraction" @input="spread" />
          </label>
        </template>
        <div v-for="(part,i) in assetPath" :key="i">
          <button class="play" v-if="parts.some(p => p.name === part)" @click="openName(part)">{{ part }} ↗</button>
          <span v-else>{{ part }}</span>
        </div>
        <button class="play" @click="display(2)">返回拆解视图</button>
      </template>
      <template v-else>
      <h2>{{ current ? current.labels[sub] || current.name : title }}</h2>
      <PartChat ref="chat" v-if="canAsk && identity && (current || wholeChat)" :key="JSON.stringify([identity,current && current.name,sub])"
        @layout="refreshCanvas" :device-id="identity" :part="current ? [current.name,current.labels[sub]].filter(Boolean).join(' · ') : '整机'" />
      <button v-if="current && current.name === '就地控制箱'" class="play" :disabled="panelBusy" @click="openPanel">
        {{ panelBusy ? '装配中…' : '查看箱内 CAD 示例' }}
      </button>
      <details v-if="current" :key="current.name">
        <summary>部件说明</summary>
        {{ current.info }}
      </details>
      <button v-if="alert && !yard && index !== matched" class="signal" @click="trace(alert)">定位告警 ↗</button>
      <div v-if="current" class="subparts">
        <button @click="piece(-1)" aria-label="上一个构件">‹</button>
        <button @click="piece(0)">
          {{ sub === null ? '逐件查看 · ' + current.count : '返回部件组 · ' + (sub + 1) + ' / ' + current.count }}
        </button>
        <button @click="piece(1)" aria-label="下一个构件">›</button>
      </div>
      <button
        v-if="
          animation &&
          !mode &&
          (!inside || kind === 'breaker') &&
          (playing || !current) &&
          !explode &&
          parts.length
        "
        class="play"
        @click="run"
      >
        {{ playing ? '停止' : animation + '演示' }}
      </button>
      <div class="tools">
        <button
          v-for="(label, i) in ['整机', '拆解', '复位']"
          :key="label"
          :aria-pressed="!mode && !inside && !current && i === Number(explode)"
          @click="display(i)"
        >
          {{ label }}
        </button>
        <button v-if="hasInside" :aria-pressed="inside" @click="display(3)">
          {{ kind === 'transformer' ? '器身' : '内部' }}
        </button>
        <button v-if="hasInside" :aria-pressed="mode === 'glass'" @click="inspect('glass')">透视</button>
        <button :aria-pressed="mode === 'cut'" @click="inspect('cut')">剖切</button>
      </div>
      <label v-if="mode" class="slice">
        {{ mode === 'cut' ? '深度' : '外壳' }}
        <input type="range" min="1" max="99" v-model.number="amount" @input="adjust" />
        <output>{{ amount }}%</output>
      </label>
      <button class="model-file" :disabled="exporting" @click="saveModel">
        <i class="el-icon-download" /> {{ exporting ? '正在导出' : '导出整机 GLB' }}
      </button>
      <details :key="kind" class="parts-menu">
        <summary>选择零件 · {{ parts.length }}</summary>
        <div class="parts" ref="list">
          <button
            v-for="(p, i) in parts"
            :key="p.name"
            :class="{ signal: matched === i }"
            :aria-pressed="index === i"
            @click="focus(i)"
          >
            {{ p.name }}
          </button>
        </div>
      </details>
      </template>
    </div>
  </section>
</template>
<script>
import { loadStationAsset } from './stationSync'
import Message from 'element-ui/lib/message'
import { catalogue } from './catalogue'
import { namedPart } from './links'
export default {
  components: { PartChat: () => import('./PartChat') },
  props: {
    canAsk: Boolean,
    operating: Boolean,
    cycling: Boolean,
    presenting: Boolean,
    identity: String,
    alert: Object,
    stationAlert: Object,
    marker: Object,
    revision: String,
    weather: Object,
    stationModels: String,
    terrainScope: Object,
    indicators: Array,
    circuits: Number,
    kind: String,
    expanded: Boolean,
    title: String
  },
  data: () => ({
    mode: '',
    amount: 50,
    wholeChat: false,
    spinning: false,
    feed: 0,
    lighting: -1,
    assemblyNames: [],
    fraction:0,
    isolated:-1,
    assetPath: null,
    panelBusy:false,
    panelOpen:false,
    aerial: false,
    road: false,
    exporting: false,
    inside: false,
    playing: false,
    parts: [],
    index: null,
    sub: null,
    explode: false,
    failed: false
  }),
  computed: {
    lightKey() { return this.lighting < 0 ? JSON.stringify(this.weather) : String(this.lighting) },
    hasInside() {
      return ['transformer', 'gis', 'breaker'].includes(this.kind)
    },
    yardTypes() {
      return this.parts.filter((p, i, all) => p.type && all.findIndex((t) => t.type === p.type) === i)
    },
    yard() {
      return this.kind === 'yard'
    },
    matched() {
      return namedPart(this.alert, this.parts)
    },
    animation() {
      return {
        cabinet: '仪表',
        instrument: '感应测量',
        arrester: '泄漏监测',
        tower: '风偏',
        solar: '光照',
        storage: '通信',
        gis: '监测',
        disconnect: '刀闸',
        breaker: '触头',
        wind: '叶轮',
        transformer: '散热',
        generator: '转子'
      }[this.kind]
    },
    current() {
      return this.parts[this.index]
    }
  },
  watch: {
    lightKey() { if (this.viewer && this.yard && this.parts.length) this.viewer.light(JSON.parse(this.lightKey),this.windowReduced()) },
    terrainScope() { if (this.yard) this.applyTerrain() },
    stationModels() { if (this.yard && this.parts.length) this.replaceSlots() },
    revision() { if (this.assetPath) this.display(2) },
    indicators(rows) { this.viewer?.signals(rows) },
    marker(next, old) {
      if (next && next.slot !== old?.slot && this.road && this.viewer) this.toggleView('wide')
      this.markBay()
    },
    spinning() { this.present() },
    circuits(mask) {
      this.viewer?.warn(mask)
    },
    operating() {
      this.present()
    },
    cycling() {
      this.present()
    },
    presenting() {
      this.present()
    },
    identity(next, prev) {
      if (next !== prev && this.parts.length) this.display(2)
    },
    kind() {
      this.load()
    },
    expanded(value) {
      this.moveViewport()
      if (value && this.exit) {
        this.exit.cancel()
        this.exit = null
        this.entry?.cancel()
      }
      if (!value) this.display(2)
    }
  },
  mounted() {
    this.init()
  },
  beforeDestroy() {
    this.dead = true
    this.travel?.cancel()
    if (this.exit) this.exit.cancel()
    if (this.viewer) this.viewer.dispose()
  },
  methods: {
    // Keep one WebGL surface throughout the preview/detail transition.
    moveViewport() {
      const frame = this.$refs.viewport
      const before = frame?.getBoundingClientRect()
      this.travel?.cancel()
      if (!before?.width || !frame.animate || this.yard || this.$el.classList.contains('stationView') ||
          this.windowReduced() || window.innerWidth <= 950) return
      this.$nextTick(() => {
        if (this.dead || this.yard || !frame.isConnected) return
        const after = frame.getBoundingClientRect()
        if (!after.width || !after.height) return
        const dx = before.left - after.left + (before.width - after.width) / 2
        const dy = before.top - after.top + (before.height - after.height) / 2
        const scale = Math.min(before.width, before.height) / Math.min(after.width, after.height)
        this.travel = frame.animate([
          { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { transform: 'none' }
        ], { duration: 720, easing: 'cubic-bezier(.2,.76,.18,1)' })
      })
    },
    applyTerrain() {
      this.viewer?.terrain(this.terrainScope,label=>this.$emit('terrain-label',label))
    },
    refreshCanvas() {
      this.viewer?.redraw()
    },
    present() {
      if (this.viewer)
        this.viewer.present(
          (this.presenting || (this.expanded && this.spinning)) && !!this.kind,
          this.cycling ? this.advance : null,
          this.operating ? this.kind : null
        )
    },
    advance() {
      if (this.presenting) this.$emit('advance')
    },
    crossfade(direction = 'next') {
      const old = this.$refs.previous
      if (!old.animate || !this.viewer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      this.exit?.cancel()
      this.viewer.snapshot(old)
      this.exit = old.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: direction === 'out' ? 'scale(.64)' : direction === 'in' ? 'scale(1.72)' : 'translateX(-5%) scale(.91)' }
        ],
        { duration: 820, easing: 'cubic-bezier(.4,0,.2,1)' }
      )
      this.exit.onfinish = () => {
        old.width = old.height = 0
        this.exit = null
      }
    },
    enterModel() {
      const canvas = this.$refs.canvas
      if (!canvas.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (this.entry) this.entry.cancel()
      this.entry = canvas.animate(
        [
          this.exit
            ? { opacity: 0, transform: this.current ? 'none' : 'translateX(5%) scale(.91)' }
            : { opacity: 0.16, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' }
        ],
        this.exit ? { duration: 820, easing: 'cubic-bezier(.4,0,.2,1)' } : { duration: 350, easing: 'ease-out' }
      )
    },
    label(key) {
      return (catalogue.find((r) => r[0] === key) || [])[1]
    },
    markBay() {
      this.$nextTick(() => {
        if (!this.dead) this.viewer?.mark(this.$refs.pin, this.marker)
      })
    },
    async saveModel() {
      if (this.exporting || this.yard || !this.kind) return
      const kind = this.kind
      this.exporting = true
      try {
        const {downloadModel} = await import('./equipmentFile')
        if (!this.dead && kind === this.kind) await downloadModel(kind)
      } catch { Message.error('模型导出失败，请重试') }
      finally { this.exporting = false }
    },
    toggleView(mode) {
      this.aerial = mode === 'above'
      this.road = mode === 'road'
      this.viewer.vantage(this.aerial, this.road)
      if (this.road) this.$nextTick(() => this.$refs.canvas?.focus({preventScroll:true}))
    },
    selectFeed(i) {
      this.feed = i
      this.viewer.feed(i)
      if (this.road) this.$refs.canvas.focus({preventScroll:true})
    },
    inspect(mode) {
      this.display(0)
      this.mode = mode
      this.amount = mode === 'cut' ? 50 : 12
      this.adjust()
    },
    adjust() {
      this.viewer.section(this.mode, this.amount)
    },
    windowReduced() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches },
    run() {
      if (this.playing) return this.display(2)
      if (this.kind === 'breaker') this.display(3)
      this.feed = 0
      if (this.kind === 'generator') this.focus(this.parts.findIndex((p) => p.name === '转轴与转子磁极'))
      this.playing = true
      this.viewer.run(this.kind)
    },
    openName(name) {
      if (!this.parts.length) {
        this.requested = name
        return
      }
      const i = this.parts.findIndex((p) => p.name === name)
      if (i >= 0) this.focus(i)
    },
    trace(alert) {
      if (!this.parts.length) {
        this.pending = alert
        return
      }
      if (String(alert.deviceId) !== String(this.identity)) return
      const match = namedPart(alert, this.parts)
      if (match < 0) {
        this.display(2)
        Message.info('未匹配到唯一零件，已定位整机')
      } else {
        this.display(2)
        this.focus(match)
      }
      this.$emit('located', alert, match < 0 ? '' : this.parts[match].name)
      if (match < 0) {
        this.viewer.approachPart()
        this.enterModel()
      }
    },
    async init() {
      this.failed = false
      try {
        const { createViewer } = await import(/* webpackChunkName: 'grid-machine' */ './viewer')
        if (this.dead) return
        this.viewer = createViewer(this.$refs.canvas, this.focus)
        this.load()
      } catch (error) {
        if (this.viewer) this.viewer.dispose()
        this.viewer = null
        this.failed = true
        if (this.pending && this.pending.deviceId === this.identity) this.$emit('located', this.pending, '')
        console.warn('三维视图初始化失败', error.name)
      }
    },
    load() {
      this.panelOpen = false
      this.assetPath = null
      this.aerial = false
      this.road = false
      this.spinning = this.wholeChat = false
      this.inside = false
      this.mode = ''
      this.playing = false
      this.parts = []
      if (this.$refs.list) this.$refs.list.scrollTop = 0
      this.sub = null
      this.index = null
      this.explode = false
      if (this.kind && this.viewer) {
        if (this.viewer.waitForYard(this.yard ? () => this.load() : null)) {
          this.viewer.present(false, null, null)
          return
        }
        this.parts = this.viewer.load(this.kind,this.terrainScope)
        this.viewer.signals(this.indicators || [])
        if (this.yard) {
          this.applyTerrain()
          this.viewer.light(JSON.parse(this.lightKey),true)
          if (!this.marker && this.expanded) this.toggleView('road')
          this.replaceSlots()
          this.markBay()
          this.viewer.warn(this.circuits)
          this.run()
          this.$emit(
            'yard-types',
            this.yardTypes.map((p) => [p.type, this.label(p.type)])
          )
        }
        this.enterModel()
      } else if (this.viewer) {
        this.viewer.waitForYard(null)
        this.viewer.run(null)
      }
      this.present()
      if (this.requested && this.parts.length) {
        this.openName(this.requested)
        this.requested = null
      }
      if (this.pending && this.parts.length) {
        this.trace(this.pending)
        this.pending = null
      }
    },
    piece(step) {
      const count = this.current.count
      const next = this.sub === null ? (step < 0 ? count - 1 : 0) : step ? (this.sub + step + count) % count : null
      this.focus(this.index, next)
    },
    replaceSlots() {
      this.viewer.replaceSlots(this.stationModels,loadStationAsset,
        row => Message.warning(row.name+' 加载失败，保留通用模型'))
    },
    spread() {
      this.assetPath = []
      this.viewer.spread(this.fraction/100,this.isolated)
    },
    async openPanel() {
      if (this.panelBusy) return
      const part = this.current
      this.panelBusy = true
      try {
        const {localModel} = await import('./siteAssets')
        const asset = await localModel('control-panel')
        if (this.dead || !this.expanded || part !== this.current || this.assetPath) return asset.dispose()
        this.showAsset(asset)
        this.panelOpen = true
      } catch {
        if (!this.dead) Message.error('控制箱模型加载失败，请重试')
      } finally { this.panelBusy = false }
    },
    showAsset(asset) {
      if (!this.viewer || this.yard || !this.expanded || !this.parts.length) return asset.dispose()
      this.display(2)
      this.assetPath = []
      this.assemblyNames = asset.components
      this.fraction = 0
      this.isolated = -1
      this.viewer.asset(asset,path => { this.assetPath = path })
    },
    focus(i, sub = null, point) {
      this.panelOpen = false
      this.assetPath = null
      if (this.yard) {
        const part = this.parts[i]
        if (part && part.type) this.$emit('visit', part.type, point)
        return
      }
      this.inside = false
      this.mode = ''
      this.playing = false
      if (!this.expanded) this.$emit('expand')
      const zoom = this.expanded && sub === null && this.index === null && !this.explode
      if (zoom) this.crossfade('in')
      this.index = i
      this.sub = sub
      this.viewer.show(false, i, true, sub)
      if (zoom) this.enterModel()
    },
    display(i) {
      this.panelOpen = false
      this.assetPath = null
      if (this.exit && this.expanded) {
        this.exit.cancel()
        this.entry?.cancel()
        this.exit = null
        this.$refs.previous.width = this.$refs.previous.height = 0
      }
      const reverse = this.expanded && this.current && !this.yard
      if (reverse) this.crossfade('out')
      this.spinning = this.wholeChat = false
      this.mode = ''
      this.playing = false
      this.sub = null
      this.index = null
      this.inside = i === 3
      this.explode = i === 1
      if (this.parts.length) this.viewer.show(this.explode, null, i === 2, undefined, this.inside)
      if (reverse) this.enterModel()
    }
  }
}
</script>
<style scoped>
.machine {
  min-width: 0;
  position: relative;
}
.frame {
  position: relative;
  height: 100%;
  min-height: 240px;
  min-width: 0;
}
.machine:not(.wide) .frame:before {
  content:'';
  position:absolute;
  bottom:var(--base-offset,15%);
  left:8%;
  right:8%;
  height:12%;
  background:radial-gradient(ellipse,#000c1dd9,transparent 70%);
}
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
}
.previous {
  pointer-events: none;
  opacity: 0;
}
canvas:active {
  cursor: grabbing;
}
.hint,
.frame p {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  text-align: center;
  color: #97bad8;
  font-size: 12px;
  pointer-events: none;
}
.frame p {
  bottom: 42%;
  pointer-events: auto;
}
.wide {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(236px, 18vw, 290px);
  grid-column: 2/-1;
  gap: 2vw;
}
.inspector {
  padding: 18px 0;
  min-width: 0;
}
.inspector h2 {
  margin: 12px 0;
  color: #ecf6ff;
  font-size: 22px;
}
.subparts {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #72b6ed12;
  border: 1px solid #9ec6ed22;
  border-radius: 10px;
}
.subparts button {
  padding: 6px;
  font-size: clamp(15px, 1.15vw, 24px);
  min-height: 42px;
}
.subparts button:first-child,
.subparts button:last-child {
  font-size: 20px;
}
.inspector p {
  font-size: 14px;
  color: #afcbe9;
  min-height: 44px;
  line-height: 1.65;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin: 10px 0;
}
.tools button {
  padding: 7px 10px;
  border: 1px solid #345779;
  border-radius: 20px;
}
.parts {
  max-height: clamp(160px, 26vh, 310px);
  overflow: auto;
}
.parts button {
  display: block;
  width: 100%;
  text-align: left;
  border-top: 1px solid #274666;
  padding: 12px;
}
.parts span {
  font: 12px monospace;
  margin-right: 14px;
  color: #85a5ce;
}
button {
  color: #cbddf5;
  background: none;
  border: 0;
  cursor: pointer;
}
button:hover,
button[aria-pressed='true'] {
  color: #63ffe0;
  background: #154066;
}
@media (max-width: 950px) {
  .wide {
    grid-column: 1/-1;
    grid-template-columns: minmax(0, 1fr) 230px;
  }
  .frame {
    min-height: 300px;
  }
}
@media (max-width: 620px) {
  .wide {
    display: block;
  }
  .wide .frame {
    height: 350px;
  }
  .frame {
    height: 250px;
  }
  .parts {
    max-height: 250px;
  }
}
.play {
  width: 100%;
  margin-top: 8px;
  border: 1px solid #54d3d066;
  border-radius: 10px;
  padding: 9px 18px;
  background: #56d8d315;
  color: #8affec;
  font-size: 16px;
}
.inspector .signal,
.signal {
  color: #ffb565 !important;
}
.parts.yard {
  max-height: 46vh;
}
.inspector details {
  font-size: 16px;
  line-height: 1.55;
  margin: 12px 0;
  color: #b3cdea;
}
summary {
  cursor: pointer;
}
.slice { display:flex; align-items:center; gap:6px; color:#b9dbef; }
.slice {
  margin: 18px 0;
  font-size: 14px;
}
.slice input {
  flex: 1;
  min-width: 0;
  accent-color: #64f6de;
  cursor: ew-resize;
}
.slice output {
  min-width: 38px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
@media (min-width: 951px) {
  .inspector {
    align-self: center;
    max-height: calc(100svh - 120px);
    overflow-y: auto;
    overflow-anchor: none;
    scrollbar-width: thin;
  }
}
.inspector h2 {
  font-size: clamp(25px, 2.2vw, 46px);
}
.tools button,
.play,
.sim button,
.inspector summary,
.parts button,
.inspector .signal {
  font-size: clamp(18px, 1.42vw, 30px);
}
.tools button {
  padding: 10px 14px;
  border-radius: 12px;
}
.tools {
  gap: 10px;
}
.model-file { color:#b6cde0; margin:0 0 .7em; font-size:clamp(16px,1.1vw,26px); }
.parts-menu summary {
  color: #83f9df;
}
@media (max-width: 740px), (max-width: 950px) and (orientation: portrait) {
  .machine:not(.wide) .frame {
    min-height: 0;
    height: 100%;
  }
  .wide {
    display: block;
  }
  .stationView {
    margin: 0;
  }
  .wide .frame {
    height: clamp(315px, 49svh, 500px);
  }
  .stationView .frame {
    height: clamp(355px, 60svh, 610px);
  }
  .sim button {
    font-size: 17px;
    padding: 8px 10px;
  }
}
.previous { object-fit:contain; }
.bay-marker {
  position:absolute;
  top:0;
  left:0;
  transform:translateX(-200%);
  translate:-50% calc(-100% - 38px);
  padding:7px 12px;
  font-size:clamp(15px,1.12vw,28px);
  color:#9afbe6;
  border:1px solid currentColor;
  border-radius:8px;
  background:#06182bea;
}
.bay-marker.hot { color:#ffca83; }
.bay-marker:after {
  content:'';
  position:absolute;
  left:50%;
  top:100%;
  height:38px;
  width:2px;
  background:currentColor;
  pointer-events:none;
}
.stationView .frame {
  border-radius:clamp(12px,1.3vw,28px);
  overflow:hidden;
  box-shadow:0 16px 54px #010d1d42;
}
.controls-hint {font-size:clamp(16px,1.08vw,26px);line-height:1.6;color:#c2e3ff}
@media(pointer:coarse){.controls-hint {display:none}}
.stationView canvas:focus { outline:none; }
.perspectives { display:grid; grid-template-columns:repeat(3,1fr); padding:4px; background:#b0d6ff0b; border:1px solid #b0d6ff28; border-radius:40px; }
.perspectives button { padding:.58em 0; color:#c0d1e5; border-radius:40px; font-size:var(--control); }
.perspectives button[aria-pressed=true] { background:#b5f6ff; color:#071931; }
.perspectives button:not([aria-pressed=true]):hover { color:white; }
.component { width:100%; min-width:0; }
.light-mode { background:#0a2137; color:#e0edff; font:inherit; font-size:var(--control); padding:10px 15px; border:1px solid #abcdee32; border-radius:40px; }
.site-controls { align-self:center; min-width:0; display:grid; gap:clamp(18px,3.5vh,50px); }
.station-alert { text-align:left; color:#ffb976; font-size:var(--control); line-height:1.55; overflow-wrap:anywhere; }
.sim { display:grid; grid-template-columns:repeat(3,1fr); border-block:1px solid #abcdee32; padding:18px 0; gap:6px; }
.sim button { padding:10px 0; font-size:var(--control); border-radius:40px; color:#adbed3; }
.sim button:first-child { background:none; grid-column:1/-1; text-align:left; color:#e2f0ff; }
.sim button:first-child:before { content:'▶'; color:var(--mint); display:inline-block; margin-right:12px; }
.sim button:first-child[aria-pressed=true]:before { content:'Ⅱ'; font-weight:bold; }
.sim button:not(:first-child) { background:#98cbff0d; }
.sim button:not(:first-child)[aria-pressed=true] { background:#b5f6ff; color:#071931; }
.sim button:not([aria-pressed=true]):hover { color:white; background:#74bfff22; }
@media(min-width:951px) {
  .stationView { grid-template-columns:20% minmax(0,1fr); gap:2%; }
  .site-controls { gap:clamp(18px,3vh,42px); }
  .sim { padding:clamp(12px,2vh,32px) 0; gap:8px; }
  .sim button:first-child { padding:4px 0 12px; background:none; }
  .sim button:not(:first-child) { padding-block:clamp(10px,1.45vh,26px); }
  .sim button:not(:first-child)[aria-pressed=true] { box-shadow:inset 0 0 0 1px #79e7dc45; }
  .station-alert { display:flex; align-items:baseline; gap:.5em; }
  .station-alert i { flex:none; }
  .stationView .frame { height:100%; }

  .wide:not(.stationView) { grid-template-columns:minmax(0,1fr) clamp(250px,18vw,480px); }
  .inspector .tools { width:100%; padding:0; display:grid; grid-template-columns:1fr 1fr; gap:6px; }
  .tools button { border:1px solid #9ec6ed22; background:#87bbfc0c; border-radius:9px; }
  .tools button[aria-pressed=true] { background:#56d8d323; color:#7ff5e6; }
}
@media(max-width:950px) {
  .stationView { display:flex; flex-direction:column; }
  .site-controls { width:100%; gap:10px; }
  .stationView .frame { min-height:260px; }
  .sim { display:flex; align-items:center; justify-content:space-between; padding:6px 0; }
  .sim button { flex:1; font-size:16px; }
  .sim button:first-child { flex:1.8; }
  .stationView .frame { height:clamp(280px,46svh,560px); }
}
@media(prefers-reduced-motion:no-preference) {
  .site-controls {animation:site-in .7s cubic-bezier(.2,.78,.2,1) both}
  .stationView .frame {animation:scene-in .85s cubic-bezier(.17,.77,.16,1) both}
  .perspectives button,.sim button,.tools button,.play {transition:background-color .28s,color .28s}
  @keyframes site-in {from {opacity:0;transform:translateX(-16px)}}
  @keyframes scene-in {from {opacity:.35;transform:scale(.974)}}
}
</style>
