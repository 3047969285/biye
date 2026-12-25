<template>
  <div class="atlas">
    <div class="mast">
      <router-link to="/index" class="brand" title="返回设备概览">
        <svg viewBox="0 0 48 48" width="36" height="36" fill="none" stroke="currentColor" stroke-width="3.4">
          <path d="M5 32L22 4H35L18 32H5ZM43 16L26 44H13L30 16Z" /></svg
        >智能电网
      </router-link>
      <div class="switch">
        <button :aria-pressed="!expanded" @click="expanded = false">全国分布</button>
        <button :aria-pressed="expanded" @click="expand">三维设备</button>
        <button @click="$emit('analysis')">运维分析 ↓</button>
      </div>
      <button class="refresh" :disabled="busy" @click="$emit('refresh')">
        <i :class="busy ? 'el-icon-loading' : 'el-icon-refresh'" /> 刷新
      </button>
      <button class="screen" aria-label="切换全屏" @click="fullscreen"><i class="el-icon-full-screen" /></button>
    </div>
    <div class="stage" :class="{ inspection: expanded }">
      <div class="directory">
        <span class="overline"><i /> GRID　/　{{ expanded ? '3D' : 'CN' }}</span>
        <h1>{{ expanded ? '设备解构' : '电网全景' }}</h1>
        <template v-if="!expanded">
          <div class="numbers">
            <div>
              <strong>{{ ready ? devices.length : '—' }}</strong
              >在册设备
            </div>
            <div>
              <strong>{{ ready ? normal : '—' }}</strong
              >正常运行
            </div>
          </div>
          <div class="coverage">
            {{ Object.keys(counts).length }} 个省级区域
            <button @click="filter('unknown')">待定位 {{ unknown }} 台 ↗</button>
          </div>
        </template>
        <div class="heading">
          <span v-if="expanded">结构模型库</span>
          <select v-else aria-label="按区域查看设备" :value="filterKey" @change="filter($event.target.value)">
            <option value="">全国设备</option>
            <option v-for="(count, name) in counts" :key="name" :value="name">{{ name }} · {{ count }}</option>
            <option v-if="filterKey && filterKey !== 'unknown' && !counts[filterKey]" :value="filterKey">
              {{ filterKey }} · 0
            </option>
            <option value="unknown">待定位 · {{ unknown }}</option>
          </select>
          <select v-if="!expanded" aria-label="设备类型分布" v-model="type" @change="pickFirst">
            <option value="">全部类型</option>
            <option v-for="[name, count] in types" :key="name" :value="name">{{ name }} · {{ count }}</option>
          </select>
        </div>
        <div v-if="expanded" class="list">
          <button v-for="[code, label] in catalogue" :key="code" :aria-pressed="kind === code" @click="sample = code">
            {{ label }} <i class="el-icon-right" />
          </button>
        </div>
        <div v-else class="list">
          <button v-for="d in visible" :key="d.deviceId" :aria-pressed="device === d" @click="$emit('pick', d)">
            {{ d.deviceName || d.deviceNo || d.deviceId }} <i class="el-icon-right" />
          </button>
          <p v-if="!visible.length">{{ ready ? '本区域暂无设备' : '暂无台账数据' }}</p>
        </div>
        <router-link to="/index" class="home">← 返回设备概览</router-link>
      </div>
      <GridMap v-if="!expanded" :counts="counts" :selected="filterKey || selectedRegion" @filter="filter" />
      <Model :kind="kind" :title="title" :expanded="expanded" @expand="expand" />
      <div v-if="!expanded" class="detail">
        <span v-if="device && !visible.length">保留上次选中设备 · </span>
        <span class="overline">ASSET　/　{{ device ? device.deviceNo || '设备' : '模型库' }}</span>
        <h2>{{ device ? device.deviceName || device.deviceType : title }}</h2>
        <span>{{ device ? [device.location, device.statusName].filter(Boolean).join(' · ') : '结构示意' }}</span>
        <button class="explore" @click="expand">{{ kind ? '探索三维结构' : '查看模型库' }}　↗</button>
      </div>
      <div v-else class="caption">结构示意 · {{ title }}<button @click="expanded = false">返回分布图 ×</button></div>
    </div>
  </div>
</template>
<script>
import GridMap from './GridMap'
import Model from './Model'
import { catalogue, modelOf } from './catalogue'
import { province } from './region'

export default {
  components: { GridMap, Model },
  props: { devices: Array, device: Object, ready: Boolean, normal: Number, busy: Boolean },
  data: () => ({ catalogue, filterKey: '', type: '', expanded: false, sample: null }),
  computed: {
    records() {
      return this.devices.map((d) => ({ d, region: province(d.location) }))
    },
    selectedRegion() {
      return this.device ? province(this.device.location) : ''
    },
    counts() {
      const totals = {}
      this.records.forEach(({ region }) => {
        if (region) totals[region] = (totals[region] || 0) + 1
      })
      return totals
    },
    unknown() {
      return this.records.filter((r) => !r.region).length
    },
    regional() {
      return this.records.filter((r) => !this.filterKey || (r.region || 'unknown') === this.filterKey).map((r) => r.d)
    },
    types() {
      const totals = new Map()
      this.regional.forEach((d) => {
        const name = d.deviceType || '未分类'
        totals.set(name, (totals.get(name) || 0) + 1)
      })
      return Array.from(totals)
    },
    visible() {
      return this.type ? this.regional.filter((d) => (d.deviceType || '未分类') === this.type) : this.regional
    },
    kind() {
      return this.expanded ? this.sample : this.device ? modelOf(this.device) : this.ready ? 'transformer' : null
    },
    title() {
      return (catalogue.find((item) => item[0] === this.kind) || [])[1] || ''
    }
  },
  watch: {
    device(next) {
      if (!next) return
      if (!this.regional.includes(next)) this.filterKey = ''
      if (!this.visible.includes(next)) this.type = ''
    }
  },
  methods: {
    expand() {
      this.sample = this.kind || 'transformer'
      this.expanded = true
    },
    filter(key) {
      this.filterKey = key
      this.type = ''
      this.pickFirst()
    },
    pickFirst() {
      if (this.visible.length && !this.visible.includes(this.device)) this.$emit('pick', this.visible[0])
    },
    async fullscreen() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {
        this.$message.warning('当前浏览器不支持全屏')
      }
    }
  }
}
</script>
<style scoped lang="scss">
.atlas {
  position: relative;
}
.mast,
.switch,
.brand,
.coverage,
.heading,
.numbers,
.caption {
  display: flex;
  align-items: center;
}
.heading select {
  border: 0;
  color: #bce1ff;
  background: #0b294e;
  padding: 6px;
  border-radius: 5px;
  width: 48%;
  min-width: 0;
}
.mast {
  border-bottom: 1px solid #80b9ff30;
  gap: 18px;
  padding: 16px 0;
}
.brand {
  gap: 10px;
  color: #eefaff;
  font-size: 21px;
  font-weight: 650;
  letter-spacing: 2px;
}
.brand svg {
  color: #70f5df;
}
button {
  background: none;
  border: 0;
  color: #b1c8e4;
  cursor: pointer;
  padding: 0;
  line-height: 1.5;
}
button:hover,
button[aria-pressed='true'],
.coverage button,
.heading button {
  color: #65ffdb;
}
.switch {
  gap: 32px;
  margin: auto;
}
.switch button {
  position: relative;
  padding: 9px 0;
}
.switch button[aria-pressed='true']:after {
  content: '';
  position: absolute;
  bottom: -17px;
  left: 0;
  right: 0;
  height: 2px;
  background: #57ffe6;
  box-shadow: 0 0 14px #46ffd9;
}
.screen {
  font-size: 22px;
}
.stage {
  display: grid;
  grid-template-columns: 19% minmax(0, 1fr) 21%;
  grid-template-rows: 1fr auto;
  gap: 0 1.3vw;
  position: relative;
  min-height: 585px;
  height: clamp(585px, 72vh, 900px);
  border-bottom: 1px solid #80b9ff30;
}
.directory {
  grid-row: 1/3;
  align-self: center;
  min-width: 0;
}
.grid-map {
  grid-row: 1/3;
  grid-column: 2;
}
.machine:not(.wide) {
  grid-row: 1;
  grid-column: 3;
  align-self: end;
  width: 100%;
  height: 83%;
}
.detail {
  grid-row: 2;
  grid-column: 3;
  padding: 24px 0 42px;
  overflow-wrap: anywhere;
  color: #a8c4e5;
}
.detail h2 {
  color: #eefaff;
  font-size: clamp(19px, 1.65vw, 30px);
  margin: 10px 0;
}
.explore {
  display: block;
  background: #79f8df;
  color: #042543;
  border-radius: 28px;
  margin: 22px 0 0;
  padding: 12px 23px;
  font-weight: bold;
}
.explore:hover {
  background: #b6ffee;
  color: #032848;
}
.caption {
  grid-column: 2/-1;
  justify-content: space-between;
  padding: 18px 0;
  color: #93beda;
}
h1 {
  font-size: clamp(36px, 3.9vw, 82px);
  letter-spacing: -0.05em;
  font-weight: 550;
  line-height: 1.12;
  margin: 20px 0 30px;
}
.overline i {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: #4ffcd7;
  border-radius: 50%;
  box-shadow: 0 0 10px #61ffed;
}
.numbers {
  gap: 18%;
  color: #adc7e1;
  font-size: 13px;
}
strong {
  display: block;
  font: 400 clamp(32px, 3vw, 60px) / 1.25 Arial;
  color: #f5fbff;
}
.numbers div + div strong {
  color: #69ffe1;
}
.coverage,
.heading {
  justify-content: space-between;
  color: #a1bedd;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 13px;
}
.coverage {
  margin: 21px 0 30px;
}
.heading {
  margin-bottom: 9px;
}
.list {
  max-height: max(21vh, 186px);
  min-height: 108px;
  overflow: auto;
  scrollbar-width: thin;
}
.list button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  text-align: left;
  overflow-wrap: anywhere;
  width: 100%;
  padding: 12px 3px;
  border-top: 1px solid #75b2ed30;
}
.list button[aria-pressed='true'] {
  background: linear-gradient(90deg, #237ea140, transparent);
  padding-left: 10px;
}
.home {
  display: inline-block;
  margin-top: 20px;
  color: #97b7d8;
  font-size: 13px;
}
@media (max-width: 950px) {
  .stage {
    height: auto;
    grid-template-columns: 30% minmax(0, 1fr);
    padding: 20px 0;
  }
  .directory {
    grid-row: 1;
  }
  .inspection .list {
    display: flex;
    min-height: 0;
    gap: 12px;
    overflow-x: auto;
  }
  .inspection .list button {
    width: auto;
    flex: none;
    gap: 12px;
  }
  .grid-map {
    grid-row: 1;
    min-height: 440px;
  }
  .machine:not(.wide) {
    grid-column: 1;
    grid-row: 2;
    height: 100%;
  }
  .detail {
    grid-column: 2;
    align-self: center;
  }
  .caption {
    grid-column: 1/-1;
  }
  .switch {
    gap: 15px;
  }
  .inspection .directory {
    grid-column: 1/-1;
  }
}
@media (max-width: 620px) {
  .stage {
    display: flex;
    flex-direction: column;
  }
  .mast {
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px 0;
  }
  .switch {
    order: 4;
    width: 100%;
    justify-content: space-between;
  }
  .switch button[aria-pressed='true']:after {
    bottom: -12px;
  }
  .brand {
    margin-right: auto;
    font-size: 18px;
  }
  .directory {
    width: 100%;
  }
  .grid-map {
    height: 345px;
    min-height: 0;
  }
  h1 {
    margin: 12px 0;
  }
  .numbers {
    gap: 25px;
  }
  .numbers div {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .coverage {
    margin: 10px 0;
  }
  .list {
    display: flex;
    min-height: 0;
    gap: 10px;
  }
  .list button {
    flex: none;
    width: auto;
    padding: 8px;
    gap: 8px;
  }
  .home {
    display: none;
  }
  .detail {
    width: 100%;
    padding: 30px 0 8px;
  }
  .machine:not(.wide) {
    height: 250px;
  }
}
</style>
