<template>
  <div class="atlas">
    <div class="mast">
      <router-link to="/index" class="brand" title="返回设备概览">
        <svg viewBox="0 0 48 48" width="36" height="36" fill="none" stroke="currentColor" stroke-width="3.4">
          <path d="M5 32L22 4H35L18 32H5ZM43 16L26 44H13L30 16Z" /></svg
        >智能电网
      </router-link>
      <div class="switch">
        <button :aria-pressed="!expanded" @click="national">
          <i class="el-icon-map-location" aria-hidden="true" /> 全国分布
        </button>
        <button :aria-pressed="kind === 'yard'" @click="visit('yard')">
          <i class="el-icon-office-building" aria-hidden="true" /> 三维场站
        </button>
        <button :aria-pressed="expanded && kind !== 'yard'" @click="expand">
          <i class="el-icon-box" aria-hidden="true" /> 三维设备
        </button>
        <button @click="$emit('analysis')"><i class="el-icon-data-line" aria-hidden="true" /> 运维分析 ↓</button>
      </div>
      <button class="refresh" aria-label="刷新" title="刷新" :disabled="busy" @click="$emit('refresh')">
        <i :class="busy ? 'el-icon-loading' : 'el-icon-refresh'" />
      </button>
      <button class="screen" aria-label="切换全屏" @click="fullscreen"><i class="el-icon-full-screen" /></button>
    </div>
    <div class="stage" :class="{ inspection: expanded }">
      <svg class="field" viewBox="0 0 1440 680" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="current-band">
            <stop stop-color="#256ce3" stop-opacity=".04" />
            <stop offset=".26" stop-color="#36beff" stop-opacity=".32" />
            <stop offset=".6" stop-color="#168aff" stop-opacity=".09" />
            <stop offset=".87" stop-color="#37cbd4" stop-opacity=".25" />
            <stop offset="1" stop-color="#0967ad" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g stroke="url(#current-band)" fill="none" stroke-width=".85">
          <path
            v-for="n in 23"
            :key="n"
            :d="
              'M-20 ' +
              (468 + n * 10) +
              ' C380 ' +
              (780 - n * 3) +
              ' 484 ' +
              (238 + n * 11) +
              ' 814 ' +
              (448 + n * 7) +
              ' S1190 ' +
              (280 + n * 16) +
              ' 1480 ' +
              (465 + n * 7)
            "
          />
        </g>
      </svg>
      <div class="directory" :key="expanded ? (kind === 'yard' ? 'station' : 'equipment') : 'map'">
        <h1 :class="{ stationTitle: kind === 'yard' && site }">
          {{ kind === 'yard' ? site || '变电站' : expanded ? '设备解构' : '电网全景' }}
        </h1>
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
          <div
            v-if="ready && devices.length"
            class="ratio"
            role="img"
            :aria-label="'正常运行占比 ' + Math.round((normal / devices.length) * 100) + '%'"
          >
            <div :style="{ width: (normal / devices.length) * 100 + '%' }" />
          </div>
        </template>
        <div v-if="!expanded" class="heading">
          <select aria-label="按区域查看设备" :value="filterKey" @change="filter($event.target.value)">
            <option value="">全国设备</option>
            <option v-for="(count, name) in counts" :key="name" :value="name">{{ name }} · {{ count }}</option>
            <option v-if="filterKey && filterKey !== 'unknown' && !counts[filterKey]" :value="filterKey">
              {{ filterKey }} · 0
            </option>
            <option v-if="unknown || filterKey === 'unknown'" value="unknown">待定位 · {{ unknown }}</option>
          </select>
          <select aria-label="设备类型分布" v-model="type" @change="pickFirst">
            <option value="">全部类型</option>
            <option v-for="[name, count] in types" :key="name" :value="name">{{ name }} · {{ count }}</option>
          </select>
        </div>
        <div v-if="!expanded && filterKey && (cities.length || sites.length)" class="heading">
          <select aria-label="城市" :value="city" @change="selectCity($event.target.value)">
            <option value="">全部城市</option>
            <option v-for="c in cities" :key="c">{{ c }}</option>
          </select>
          <select aria-label="场站" :value="site" @change="selectSite($event.target.value)">
            <option value="">全部场站</option>
            <option v-for="v in sites" :key="v">{{ v }}</option>
          </select>
        </div>
        <div v-if="expanded && kind !== 'yard'" class="list">
          <button v-for="[code, label] in catalogue" :key="code" :aria-pressed="kind === code" @click="visit(code)">
            {{ label }} <i class="el-icon-right" />
          </button>
        </div>
        <div v-else class="list">
          <button v-for="d in visible" :key="d.deviceId" :aria-pressed="device === d" @click="choose(d)">
            <span class="device-name"
              ><i class="dot" :class="{ normal: Number(d.status) === 1 }" :title="d.statusName || '状态未知'" />{{
                d.deviceName || d.deviceNo || d.deviceId
              }}</span
            >
            <i class="el-icon-right" />
          </button>
          <p v-if="!visible.length">{{ ready ? '本区域暂无设备' : '暂无台账数据' }}</p>
        </div>
      </div>
      <GridMap
        v-if="!expanded"
        :counts="counts"
        :selected="selectedRegion"
        :region="filterKey === 'unknown' ? '' : filterKey"
        :records="locations"
        :city="city"
        @filter="filter"
        @city="selectCity"
        @station="openStation"
      />
      <Model
        v-show="expanded || !!visible.length || !ready"
        ref="model"
        :kind="kind"
        :title="title"
        :expanded="expanded"
        :alert="(bound && alerts && alerts[0]) || null"
        :identity="bound ? device.deviceId : null"
        @visit="visit"
        @expand="expand"
      />
      <div v-if="!expanded && (visible.length || !ready)" class="detail">
        <button v-if="device && alerts && alerts.length" class="warning" @click="trace(alerts[0])">
          {{ alerts.length }} 条告警 ↗
        </button>
        <h2>{{ device ? device.deviceName || device.deviceType : title }}</h2>
        <span class="location"
          ><i v-if="device && device.location" class="el-icon-location-outline" />{{
            device ? [device.location, device.statusName].filter(Boolean).join(' · ') : '结构示意'
          }}</span
        >
        <button class="explore" @click="expand">{{ kind ? '查看结构' : '查看模型库' }}　↗</button>
      </div>
      <div v-else-if="expanded" class="caption">
        <span class="badge">示意</span>
        <Circuit v-if="kind === 'yard'" @visit="visit" />
        <template v-else-if="bound">
          <b>{{ device.deviceName }}</b>
          <button v-if="diagnose" class="ai" @click="assistant">AI 诊断 ↗</button>
        </template>
        <button @click="expanded = false">返回地图</button>
      </div>
    </div>
    <section v-if="bound && device" class="meters">
      <template v-if="reading">
        <span class="metric" v-for="m in reading.metrics" :key="m.label"
          >{{ m.label }} <strong>{{ m.value }}</strong> {{ m.unit }}</span
        >
        <time><i class="el-icon-time" /> {{ reading.time }}</time>
      </template>
      <span v-else>{{ busy ? '读取中' : '暂无采样' }}</span>
    </section>
  </div>
</template>
<script>
import { inspect } from './inspection'
import Circuit from './Circuit'
import { locate } from './links'
import GridMap from './GridMap'
import Model from './Model'
import { catalogue, modelOf } from './catalogue'
import { province } from './region'

export default {
  components: { GridMap, Model, Circuit },
  props: {
    reading: Object,
    alerts: Array,
    diagnose: Boolean,
    devices: Array,
    device: Object,
    ready: Boolean,
    normal: Number,
    busy: Boolean
  },
  data: () => ({ catalogue, city: '', site: '', linked: true, filterKey: '', type: '', expanded: false, sample: null }),
  computed: {
    records() {
      return this.devices.map((d) => ({ d, ...locate(d.location) }))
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
    bound() {
      return (
        this.device &&
        ((!this.expanded && this.visible.includes(this.device)) ||
          (this.expanded && this.linked && modelOf(this.device) === this.kind))
      )
    },
    locations() {
      return this.records.filter((r) => !this.filterKey || (r.region || 'unknown') === this.filterKey)
    },
    cities() {
      return [...new Set(this.locations.map((r) => r.city).filter(Boolean))]
    },
    sites() {
      return [
        ...new Set(
          this.locations
            .filter((r) => !this.city || r.city === this.city)
            .map((r) => r.site)
            .filter(Boolean)
        )
      ]
    },
    regional() {
      return this.locations
        .filter((r) => (!this.city || this.city === r.city) && (!this.site || this.site === r.site))
        .map((r) => r.d)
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
      if (this.kind === 'yard') return '变电站'
      return (catalogue.find((item) => item[0] === this.kind) || [])[1] || ''
    }
  },
  watch: {
    device(next) {
      if (!next) return
      const q = this.$route.query
      if (q.part && q.deviceId === next.deviceId && modelOf(next) && !this.focused) {
        this.focused = true
        this.expand()
        this.$nextTick(() => this.$refs.model.openName(q.part))
      }
      if (!this.regional.includes(next)) this.filterKey = this.city = this.site = ''
      if (!this.visible.includes(next)) this.type = ''
    }
  },
  methods: {
    national() {
      this.expanded = false
      this.filter('')
    },
    selectCity(name) {
      this.city = name
      this.site = this.type = ''
      this.pickFirst()
    },
    selectSite(name) {
      if (name.endsWith('变电站')) {
        const matches = [...new Set(this.locations.filter((r) => r.site === name).map((r) => r.city))]
        if (!this.city && matches.length === 1) this.city = matches[0]
        if (this.city || matches.length === 1) return this.openStation(name)
      }
      this.site = name
      this.type = ''
      this.pickFirst()
    },
    openStation(name) {
      if (!this.sites.includes(name)) return
      this.site = name
      this.type = ''
      this.pickFirst()
      this.visit('yard')
    },
    assistant() {
      this.$router.push(inspect(this.device.deviceId, this.$refs.model))
    },
    choose(d) {
      this.$emit('pick', d)
      if (this.kind === 'yard') {
        this.$nextTick(() => {
          if (modelOf(d)) this.expand()
          else this.expanded = false
        })
      }
    },
    visit(kind) {
      this.linked = false
      this.sample = kind
      this.expanded = true
    },
    trace(alert) {
      if (!modelOf(this.device)) return this.$message.info('该设备暂无模型')
      this.expand()
      this.$nextTick(() => {
        this.$refs.model.trace(alert)
        this.$el.scrollIntoView()
      })
    },
    expand() {
      this.linked = true
      this.sample = modelOf(this.device) || 'transformer'
      this.expanded = true
    },
    filter(key) {
      this.city = this.site = ''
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
.heading,
.numbers,
.caption {
  display: flex;
  align-items: center;
}
.heading select {
  color: #bce1ff;
  border: 1px solid #6ca6d137;
  border-radius: 8px;
  background: #0a2242;
  padding: 8px;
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
  height: clamp(605px, 79vh, 1000px);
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
  padding: 12px 26px;
  box-shadow: 0 6px 26px #00f7ec15;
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
.heading {
  justify-content: space-between;
  color: #a1bedd;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 13px;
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
  .detail {
    width: 100%;
    padding: 30px 0 8px;
  }
  .machine:not(.wide) {
    height: 250px;
  }
}
.meters,
.caption {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: space-between;
}
.meters {
  padding: 18px 0;
  border-bottom: 1px solid #244267;
  color: #bcd1ea;
}
.meters strong {
  font: 500 22px Arial;
  color: #6bf9df;
  display: inline;
}
.badge {
  font-size: 16px;
  color: #ffce84;
  background: #533b35;
  border-radius: 6px;
  padding: 5px 10px;
}
.caption .ai {
  color: #6fffe1;
}
.inspection .list {
  max-height: 40vh;
}
.heading {
  margin-bottom: 8px;
}
@media (max-width: 620px) {
  .switch {
    font-size: 14px;
    gap: 6px;
  }
  .meters {
    gap: 10px;
  }
  .meters b {
    width: 100%;
  }
  .meters strong {
    font-size: 18px;
  }
}
@media (min-width: 951px) {
  .inspection {
    grid-template-columns: 16% minmax(0, 1fr) 18%;
  }
  .stage {
    background: radial-gradient(ellipse at 50% 49%, #11518b35, transparent 70%);
  }
  .list button[aria-pressed='true'] {
    box-shadow: inset 2px 0 #68f8df;
  }
  .switch button[aria-pressed='true'] {
    color: #8bffe8;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .directory,
  .grid-map,
  .detail {
    animation: reveal 0.4s ease-out;
  }
  @keyframes reveal {
    from {
      opacity: 0;
      transform: translateY(9px);
    }
  }
}
.field {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  pointer-events: none;
  mask-image: linear-gradient(to bottom, transparent 42%, black 75%, transparent);
}
.directory,
.detail,
.caption {
  position: relative;
}
.switch i {
  margin-right: 5px;
  font-size: 17px;
  vertical-align: -1px;
}
.ratio {
  height: 6px;
  background: #20446b;
  margin: 20px 0 26px;
  mask-image: linear-gradient(90deg, #000 62%, transparent 62%);
  mask-size: 8px 100%;
}
.ratio div {
  background: linear-gradient(90deg, #389aff, #61ffe0);
  height: 100%;
}
.dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #587695;
  margin-right: 11px;
  vertical-align: 2px;
}
.dot.normal {
  background: #68efcf;
  box-shadow: 0 0 10px #50ffdf69;
}
.device-name {
  min-width: 0;
}
.switch button,
.list button,
.explore {
  transition: color 0.2s, background-color 0.2s;
}
.list button:hover {
  background-color: #23588f40;
}
.warning {
  background: #3b2b20;
  color: #ffbc79;
  border: 1px solid #e9a05a54;
  border-radius: 20px;
  font-size: 14px;
  padding: 4px 12px;
}
.warning:before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin: 0 7px 2px 0;
  background: #ffb259;
}
.location {
  line-height: 1.6;
}
.location i {
  margin-right: 5px;
}
.meters {
  background: linear-gradient(90deg, transparent, #0e355360, transparent);
}
.metric {
  display: flex;
  align-items: baseline;
  gap: 7px;
  color: #a8c6df;
}
.metric strong {
  font-size: clamp(23px, 2.1vw, 36px);
  color: #e7f6ff;
  letter-spacing: -0.04em;
}
.meters time {
  color: #94b2cd;
  font-size: 14px;
}
@media (min-width: 951px) {
  .mast {
    padding: 19px 0;
  }
  .switch {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    gap: clamp(22px, 2.7vw, 55px);
    white-space: nowrap;
  }
  .switch button[aria-pressed='true']:after {
    bottom: -20px;
  }
  .refresh {
    margin-left: auto;
  }
  .brand {
    font-size: 23px;
  }
  .stage {
    height: clamp(555px, calc(100svh - 158px), 1060px);
    min-height: 555px;
  }
  .stage.inspection {
    min-height: 605px;
  }
  .stage:not(.inspection) {
    grid-template-columns: 20% minmax(0, 1fr) 21%;
  }
  .stage:not(.inspection) .directory {
    padding-right: 0.5vw;
  }
  .detail {
    align-self: start;
    padding: 0 0 clamp(65px, 11vh, 152px);
    text-align: center;
  }
  .detail h2 {
    margin: 16px 0 8px;
  }
  .machine:not(.wide) {
    height: 77%;
    align-self: end;
  }
  .explore {
    margin: 22px auto 0;
  }
  .numbers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4%;
  }
  .numbers strong {
    font-size: clamp(35px, 3.55vw, 64px);
    font-weight: 500;
    letter-spacing: -0.045em;
  }
  .numbers div {
    font-size: 15px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  h1 {
    font-weight: 650;
    letter-spacing: 0.015em;
    font-size: clamp(32px, 3.5vw, 74px);
  }
  .list button {
    font-size: 15px;
  }
  .meters b {
    max-width: 18%;
    overflow-wrap: anywhere;
  }
}
@media (min-width: 951px) and (max-height: 795px) {
  .stage:not(.inspection) .directory h1 {
    margin: 8px 0 18px;
  }
  .stage:not(.inspection) .list {
    max-height: 156px;
  }
  .detail {
    padding-bottom: 40px;
  }
  .meters {
    padding: 12px 0;
  }
}
@media (max-width: 1050px) {
  .switch i {
    display: none;
  }
}
@media (max-width: 620px) {
  .field {
    display: none;
  }
  .ratio {
    margin-top: 10px;
  }
  .detail {
    text-align: center;
    padding: 8px 0 25px;
  }
  .explore {
    margin: 16px auto 0;
  }
  .metric {
    flex-wrap: wrap;
    overflow-wrap: anywhere;
    width: 47%;
  }
  .meters time {
    font-size: 13px;
  }
}
.stationTitle {
  font-size: clamp(25px, 2.45vw, 46px);
  overflow-wrap: anywhere;
  line-height: 1.25;
}
.refresh {
  font-size: 20px;
}
.meters {
  justify-content: space-evenly;
}
</style>
