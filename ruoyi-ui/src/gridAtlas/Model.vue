<template>
  <section class="machine" :class="{ wide: expanded }">
    <div class="frame">
      <canvas v-show="!failed && kind" ref="canvas" :aria-label="title + ' 三维结构'" />
      <p v-if="!kind">此类型暂无对应模型</p>
      <p v-else-if="failed">无法启用三维视图，请检查 WebGL 2 支持后重试。<button @click="init">重试</button></p>
      <p v-else-if="!parts.length">正在装配模型…</p>
      <div class="hint" v-else>
        {{ sub !== null ? '拖动旋转 · 滚轮或双指缩放' : current ? '点选构件 · 单独查看' : '拖动旋转 · 缩放 · 点选部件' }}
      </div>
    </div>
    <div class="inspector" v-if="expanded">
      <span class="overline">COMPONENTS　/　{{ parts.length }}</span>
      <h2>{{ current ? current.labels[sub] || current.name : title }}</h2>
      <p>{{ current ? current.info : '通用结构示意，选择部件可单独查看。' }}</p>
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
          :aria-pressed="!current && i === Number(explode)"
          @click="display(i)"
        >
          {{ label }}
        </button>
      </div>
      <div class="parts" ref="list">
        <button v-for="(p, i) in parts" :key="p.name" :aria-pressed="index === i" @click="focus(i)">
          <span>{{ String(i + 1).padStart(2, '0') }}</span
          >{{ p.name }}
        </button>
      </div>
    </div>
  </section>
</template>
<script>
export default {
  props: { kind: String, expanded: Boolean, title: String },
  data: () => ({ parts: [], index: null, sub: null, explode: false, failed: false }),
  computed: {
    current() {
      return this.parts[this.index]
    }
  },
  watch: {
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
      this.parts = []
      if (this.$refs.list) this.$refs.list.scrollTop = 0
      this.sub = null
      this.index = null
      this.explode = false
      if (this.kind && this.viewer) this.parts = this.viewer.load(this.kind)
    },
    piece(step) {
      const count = this.current.count
      const next = this.sub === null ? (step < 0 ? count - 1 : 0) : step ? (this.sub + step + count) % count : null
      this.focus(this.index, next)
    },
    focus(i, sub = null) {
      if (!this.expanded) this.$emit('expand')
      this.index = i
      this.sub = sub
      this.viewer.show(false, i, true, sub)
    },
    display(i) {
      this.sub = null
      this.index = null
      this.explode = i === 1
      if (this.parts.length) this.viewer.show(this.explode, null, i === 2)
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
  gap: 7px;
  margin: 10px 0;
}
.tools button {
  padding: 9px 16px;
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
</style>
