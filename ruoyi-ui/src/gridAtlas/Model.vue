<template>
  <section class="machine" :class="{ wide: expanded }">
    <div class="frame">
      <canvas v-show="!failed && kind" ref="canvas" :aria-label="title + ' 三维结构'" />
      <p v-if="!kind">此类型暂无对应模型</p>
      <p v-else-if="failed">无法启用三维视图，请检查 WebGL 2 支持后重试。<button @click="init">重试</button></p>
      <p v-else-if="!parts.length">正在装配模型…</p>
      <button
        v-if="expanded && animation && !inside && (playing || !current) && !explode && parts.length"
        class="play"
        @click="run"
      >
        {{ playing ? '停止' : animation + '演示' }}
      </button>
    </div>
    <div class="inspector" v-if="expanded">
      <h2>{{ current ? current.labels[sub] || current.name : title }}</h2>
      <details v-if="current" :key="current.name">
        <summary>部件说明</summary>
        {{ current.info }}
      </details>
      <button v-if="alert && !yard" class="signal" @click="trace(alert)">● {{ alert.alertType || '告警' }} ↗</button>
      <div v-if="yard" class="parts yard">
        <button v-for="p in yardTypes" :key="p.type" @click="$emit('visit', p.type)">{{ label(p.type) }} ↗</button>
      </div>
      <template v-else>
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
            :aria-pressed="!inside && !current && i === Number(explode)"
            @click="display(i)"
          >
            {{ label }}
          </button>
          <button v-if="['transformer', 'gis', 'breaker'].includes(kind)" :aria-pressed="inside" @click="display(3)">
            {{ kind === 'transformer' ? '器身' : '内部' }}
          </button>
        </div>
        <div class="parts" ref="list">
          <button
            v-for="(p, i) in parts"
            :key="p.name"
            :class="{ signal: matched === i }"
            :aria-pressed="index === i"
            @click="focus(i)"
          >
            <span>{{ String(i + 1).padStart(2, '0') }}</span
            >{{ p.name }}
          </button>
        </div>
      </template>
    </div>
  </section>
</template>
<script>
import { catalogue } from './catalogue'
import { namedPart } from './links'
export default {
  props: { identity: String, alert: Object, kind: String, expanded: Boolean, title: String },
  data: () => ({ inside: false, playing: false, parts: [], index: null, sub: null, explode: false, failed: false }),
  computed: {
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
      return { wind: '叶轮', transformer: '散热', generator: '转子' }[this.kind]
    },
    current() {
      return this.parts[this.index]
    }
  },
  watch: {
    identity(next, prev) {
      if (next !== prev && this.parts.length) this.display(2)
    },
    alert(next, prev) {
      if (next && prev && next.alertId !== prev.alertId && this.expanded && !this.yard) this.trace(next)
    },
    kind() {
      this.load()
    },
    expanded(value) {
      if (!value) this.display(2)
    }
  },
  mounted() {
    this.init()
  },
  beforeDestroy() {
    this.dead = true
    if (this.viewer) this.viewer.dispose()
  },
  methods: {
    label(key) {
      return (catalogue.find((r) => r[0] === key) || [])[1]
    },
    run() {
      if (this.playing) return this.display(2)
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
      if (match < 0) this.display(2)
      else this.focus(match)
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
        console.warn('三维视图初始化失败', error.name)
      }
    },
    load() {
      this.inside = false
      this.playing = false
      this.parts = []
      if (this.$refs.list) this.$refs.list.scrollTop = 0
      this.sub = null
      this.index = null
      this.explode = false
      if (this.kind && this.viewer) this.parts = this.viewer.load(this.kind)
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
      this.playing = false
      if (!this.expanded) this.$emit('expand')
      this.index = i
      this.sub = sub
      this.viewer.show(false, i, true, sub)
    },
    display(i) {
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
  bottom: 13%;
  height: 14%;
  border: 1px solid #67caff59;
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
  grid-template-columns: minmax(0, 1fr) 290px;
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
  padding: 9px 11px;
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
</style>
