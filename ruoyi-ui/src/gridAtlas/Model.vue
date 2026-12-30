<template>
  <section class="machine" :class="{ wide: expanded, stationView: yard }">
    <div class="frame">
      <Orbit v-if="!yard" class="pedestal" />
      <canvas
        v-show="!failed && kind"
        key="webgl"
        ref="canvas"
        :title="operating ? animation + '演示' : null"
        :aria-label="title + ' 三维结构'"
      />
      <canvas key="snapshot" ref="previous" class="previous" aria-hidden="true" />
      <p v-if="!kind">此类型暂无对应模型</p>
      <p v-else-if="failed">无法启用三维视图，请检查 WebGL 2 支持后重试。<button @click="init">重试</button></p>
      <p v-else-if="!parts.length">正在装配模型…</p>
      <button
        v-if="expanded && yard && stationAlert"
        class="station-alert"
        @click="$emit('trace-station', stationAlert)"
      >
        ● {{ stationAlert.alertType || '设备告警' }} ↗
      </button>
      <div v-if="expanded && yard && parts.length" class="sim">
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
      <button
        v-if="
          expanded &&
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
    </div>
    <div class="inspector" v-if="expanded && !yard && kind">
      <h2>{{ current ? current.labels[sub] || current.name : title }}</h2>
      <PartChat ref="chat" v-if="canAsk && identity && (current || wholeChat)" :key="JSON.stringify([identity,current && current.name,sub])"
        @layout="refreshCanvas" :device-id="identity" :part="current ? [current.name,current.labels[sub]].filter(Boolean).join(' · ') : '整机'" />
      <details v-if="current" :key="current.name">
        <summary>部件说明</summary>
        {{ current.info }}
      </details>
      <button v-if="alert && !yard" class="signal" @click="trace(alert)">● {{ alert.alertType || '告警' }} ↗</button>
      <div v-if="current" class="subparts">
        <button @click="piece(-1)" aria-label="上一个构件">‹</button>
        <button @click="piece(0)">
          {{ sub === null ? '逐件查看 · ' + current.count : '返回部件组 · ' + (sub + 1) + ' / ' + current.count }}
        </button>
        <button @click="piece(1)" aria-label="下一个构件">›</button>
      </div>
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
      <details :key="kind" class="parts-menu">
        <summary>零件</summary>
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
    </div>
  </section>
</template>
<script>
import Orbit from './Orbit'
import Message from 'element-ui/lib/message'
import { catalogue } from './catalogue'
import { namedPart } from './links'
export default {
  components: { Orbit, PartChat: () => import('./PartChat') },
  props: {
    canAsk: Boolean,
    operating: Boolean,
    cycling: Boolean,
    presenting: Boolean,
    identity: String,
    alert: Object,
    stationAlert: Object,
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
    inside: false,
    playing: false,
    parts: [],
    index: null,
    sub: null,
    explode: false,
    failed: false
  }),
  computed: {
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
    if (this.exit) this.exit.cancel()
    if (this.viewer) this.viewer.dispose()
  },
  methods: {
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
    crossfade(zoom = false) {
      const old = this.$refs.previous
      if (!old.animate || !this.viewer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      this.exit?.cancel()
      this.viewer.snapshot(old)
      this.exit = old.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: zoom ? 'scale(1.72)' : 'translateX(-5%) scale(.91)' }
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
    selectFeed(i) {
      this.feed = i
      this.viewer.feed(i)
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
        this.parts = this.viewer.load(this.kind)
        if (this.yard) {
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
    focus(i, sub = null) {
      if (this.yard) {
        const part = this.parts[i]
        if (part && part.type) this.$emit('visit', part.type)
        return
      }
      this.inside = false
      this.mode = ''
      this.playing = false
      if (!this.expanded) this.$emit('expand')
      const zoom = this.expanded && sub === null && this.index === null && !this.explode
      if (zoom) this.crossfade(true)
      this.index = i
      this.sub = sub
      this.viewer.show(false, i, true, sub)
      if (zoom) this.enterModel()
    },
    display(i) {
      if (this.exit && this.expanded) {
        this.exit.cancel()
        this.entry?.cancel()
        this.exit = null
      }
      this.spinning = this.wholeChat = false
      this.mode = ''
      this.playing = false
      this.sub = null
      this.index = null
      this.inside = i === 3
      this.explode = i === 1
      if (this.parts.length) this.viewer.show(this.explode, null, i === 2, undefined, this.inside)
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
  background: radial-gradient(ellipse, #1256a85e, transparent 70%);
}
.frame:before {
  content: '';
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: 12%;
  height: 14%;
  border: 1px solid #69e7ffbd;
  background: radial-gradient(ellipse, #008eea47, #0b8cff0a 58%, #21ceff33 76%, transparent);
  border-radius: 100%;
  box-shadow: 0 0 26px #36aaff21, inset 0 0 30px #369aff35;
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
  background: #11325a;
}
.subparts button {
  padding: 6px 10px;
  font-size: 13px;
  min-height: 34px;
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
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
  border: 1px solid #54d3d0;
  border-radius: 24px;
  padding: 9px 18px;
  background: #10315d;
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
.station-alert {
  position: absolute;
  top: 6px;
  right: 4%;
  max-width: 92%;
  padding: 9px 15px;
  border-radius: 20px;
  color: #ffbd77;
  background: #301e18eb;
  font-size: 18px;
}
.sim,
.slice {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #b9dbef;
}
.sim {
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
  background: #061c34e8;
  border: 1px solid #83dbec55;
  border-radius: 24px;
  padding: 4px;
  white-space: nowrap;
}
.sim button {
  font-size: 15px;
  padding: 8px 12px;
  border-radius: 18px;
  color: #cbebff;
}
.sim button[aria-pressed='true'] {
  background: #77f4da;
  color: #022536;
}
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
  .wide .frame {
    background: radial-gradient(ellipse, #1f639956, transparent 69%);
  }
  .wide .frame:before {
    background: repeating-radial-gradient(ellipse, #5cb8f420 0 1px, transparent 2px 15%);
    height: 19%;
    bottom: 10%;
    opacity: 0.65;
  }
  .inspector {
    align-self: center;
    max-height: calc(100svh - 120px);
    overflow-y: auto;
    overflow-anchor: none;
    scrollbar-width: thin;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .machine:not(.wide) .frame:before {
    transition: bottom 0.82s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .inspector {
    animation: arrive 0.48s ease-out;
  }
  @keyframes arrive {
    from {
      opacity: 0.15;
      transform: translateY(8px) scale(0.97);
    }
  }
}
.machine:not(.wide) .frame:before {
  height: 16%;
  bottom: var(--base-offset, 15%);
  left: 4%;
  right: 4%;
  border-color: #4de7ff6b;
  background: radial-gradient(ellipse, #50eeff2e, #0c569945 54%, transparent 58%, #2394cb4d 60%, transparent 62%);
  box-shadow: 0 0 32px #116dd778, inset 0 -5px 15px #299fff54, 0 7px 0 -1px #0b2647, 0 8px 0 #2586c188;
}
.stationView {
  display: block;
  margin-right: 2%;
}
.stationView .frame {
  height: 100%;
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
.pedestal {
  width:100%; aspect-ratio:1; left:0; top:calc(92% - var(--base-offset, 15%));
  transform:translateY(-50%) scaleY(.24);
}
@media (prefers-reduced-motion:no-preference) {
  .machine:not(.wide) .pedestal { transition:top .82s cubic-bezier(.4,0,.2,1); }
}
.wide .pedestal { top:81%; opacity:.46; width:min(93%,62vh); left:50%; transform:translate(-50%,-50%) scaleY(.29); }
.machine .frame {
  background: radial-gradient(ellipse at 50% 58%, #0fa8ff40, #0572ef17 42%, transparent 69%);
}
.machine:not(.wide) .frame:after {
  content:""; pointer-events:none; position:absolute; inset:16% 4% 19%;
  background:linear-gradient(to top,#12bcff18,transparent 78%);
  mask-image:linear-gradient(90deg,transparent,#fff 20% 80%,transparent);
}
@media (min-width:901px) {
  .sim { top:6px; bottom:auto; left:2%; transform:none; }
  .station-alert { max-width:43%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
  .play { bottom:calc(72px + 3svh); }
  .stationView .frame { height:calc(100% - 68px); }
}
.previous { object-fit:contain; }
</style>
