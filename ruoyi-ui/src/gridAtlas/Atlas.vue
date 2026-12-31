<template>
  <div class="atlas">
    <Earth v-if="intro" @approach="$refs.geography && $refs.geography.reveal()" @finish="intro = false" />
    <div class="sky" aria-hidden="true">
      <AtlasDust />
      <svg v-if="!expanded" class="isobars" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="atlas-ridge">
            <stop stop-color="#4577ff" />
            <stop offset=".38" stop-color="#498bff" stop-opacity=".18" />
            <stop offset=".75" stop-color="#70f6ff" />
            <stop offset="1" stop-color="#5393ff" />
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#atlas-ridge)" stroke-width=".85">
          <path v-for="i in 46" :key="i"
            :d="'M-60 '+(395+i*7)+' C320 '+(865+i*3)+' 500 '+(135+i*16)+' 900 '+(468+i*8)+' S1340 '+(165+i*23)+' 1660 '+(278+i*10)" />
        </g>
      </svg>
    </div>
    <div class="mast">
      <router-link to="/index" class="brand" title="返回设备概览">
        <svg viewBox="0 0 48 48" width="36" height="36" fill="none" stroke="currentColor" stroke-width="3.4">
          <path d="M5 32L22 4H35L18 32H5ZM43 16L26 44H13L30 16Z" /></svg
        >智能电网
      </router-link>
      <div class="switch" :style="{ '--page': expanded ? (kind === 'yard' ? 1 : 2) : 0 }">
        <button :aria-pressed="!expanded" @click="national">
          <i class="el-icon-map-location" aria-hidden="true" /> 全国分布
        </button>
        <button :aria-pressed="kind === 'yard'" @click="enterStation">
          <i class="el-icon-office-building" aria-hidden="true" /> 三维场站
        </button>
        <button :aria-pressed="expanded && kind !== 'yard'" @click="expand">
          <i class="el-icon-box" aria-hidden="true" /> 三维设备
        </button>
        <button @click="openAnalysis"><i class="el-icon-data-line" aria-hidden="true" /> 运维分析</button>
      </div>
      <Guide :monitor="monitor" :diagnose="diagnose" @choose="startGuide" />
      <AlarmList ref="alarmList"
        v-if="monitor"
        :events="events"
        :loading="!fleet"
        :delayed="delayed"
        @hold="holding = $event"
        @locate="trace"
      />
      <button class="refresh" aria-label="刷新" title="刷新" :disabled="busy" @click="$emit('refresh')">
        <i :class="busy ? 'el-icon-loading' : 'el-icon-refresh'" />
      </button>
      <button class="screen" aria-label="切换全屏" @click="fullscreen"><i class="el-icon-full-screen" /></button>
    </div>
    <div class="stage" :class="{ inspection: expanded, yard: kind === 'yard' }">
      <div
        v-if="kind !== 'yard'"
        class="directory"
        :class="{ working: expanded && bound && monitor }"
        :key="expanded ? 'equipment' : 'map'"
      >
        <div v-if="!expanded" class="wordmark" aria-hidden="true">GRID ATLAS</div>
        <h1 :key="expanded ? 'detail' : areaTitle" :style="{ '--letters': areaTitle.length }">
          {{
            expanded
              ? bound && device
                ? device.deviceName || device.deviceNo || '设备解构'
                : '设备解构'
              : areaTitle
          }}
        </h1>
        <template v-if="!expanded">
          <div class="numbers">
            <div>
              <strong>{{ ready ? visible.length : '—' }}</strong
              ><span>在册设备</span>
            </div>
            <div>
              <strong>{{ ready ? displayedNormal : '—' }}</strong
              ><span>正常运行</span>
            </div>
          </div>
          <div v-if="monitor && fleet && !delayed" class="spectrum" role="group" aria-label="告警分布">
            <button v-for="item in levels" :key="item.name" :disabled="!item.first"
                    :title="item.first ? '定位' + item.name + '告警' : '暂无' + item.name + '告警'"
                    @click="trace(item.first.alert)">
              <span>{{ item.name }}</span><b>{{ item.count }}</b>
            </button>
          </div>
          <button v-if="unknown && !filterKey" class="unplaced" @click="pendingLocations">
            <span>待定位</span><b>{{ unknown }}</b>
          </button>
        </template>
        <div v-if="expanded && bound && monitor" class="score" title="按未解决告警计分，一般扣10分、严重扣25分、紧急扣40分">
          告警健康分 · {{ score(device) }} {{ change(device) }}
        </div>
        <AssetPanel ref="assetPanel" v-if="expanded && kind !== 'yard' && bound && currentSample" :key="currentSample.id"
          :row="currentSample" :offline="disconnected" @refresh="refreshStation" @asset="$refs.model.showAsset($event)" />
        <DeviceRecord v-if="expanded && bound && device && sources" :key="device.deviceId"
          :device="device" :sources="sources" :busy="busy" />
        <AlertCare ref="care"
          v-if="care"
          :key="care.key"
          :draft="patrolDraft && patrolDraft.alertId === focusedId && patrolDraft.deviceId === device.deviceId ? patrolDraft : null"
          :part="care.part"
          :alert="focusedAlert"
          :diagnose="diagnose"
          :revision="revision"
          @changed="$emit('changed')"
        />
        <Insight ref="insight" v-if="expanded && bound && monitor" :key="care ? care.key : device.deviceId"
          :device-id="String(device.deviceId)" :alert="care ? focusedAlert : null"
          :part="care && care.part" :diagnose="diagnose" />
        <button v-if="!expanded" class="browse" aria-haspopup="dialog" @click="openPanel">
          <i class="el-icon-menu" /> 设备清单
        </button>
        <div v-else class="device-links">
          <button class="browse" aria-haspopup="dialog" @click="openPanel"><i class="el-icon-menu" />模型库</button>
          <button v-if="bound && diagnose" class="ai" @click="assistant">
            {{ care ? '追问 AI' : 'AI 诊断' }} ↗
          </button>
          <button v-if="fromStation" class="back" @click="visit('yard')">← 场站</button>
          <button class="back" @click="expanded = false">← 地图</button>
        </div>
      </div>
      <GridMap ref="geography"
        v-if="!expanded"
        :counts="filterKey === 'unknown' ? {} : counts"
        :events="filterKey === 'unknown' ? [] : events"
        :orientations="mapViews"
        @orientation="rememberView"
        :selected="selectedRegion"
        :region="filterKey === 'unknown' ? '' : filterKey"
        :records="locations"
        :city="city"
        @filter="filter"
        @city="selectCity"
        @station="openStation"
        @prepare="prepareDevice"
      />
      <button v-if="!expanded && nextPlace" class="drill" :key="nextPlace.label" @click="drill">
        {{ nextPlace.label }} <i class="el-icon-right" />
      </button>
      <div v-if="!expanded && shown" class="context"
           @mouseenter="holding = true" @mouseleave="holding = false"
           @focusin="holding = true" @focusout="holding = false">
        <button @click="currentPlace.region ? locatePreview() : pendingLocations()">
          <i class="el-icon-location-outline" /> {{ placeTitle }} <i v-if="currentPlace.region" class="el-icon-arrow-right" />
        </button>
      </div>
      <Model
        :revision="currentSample && [currentSample.revision,currentSample.original].join('/')"
        :terrain-scope="terrainScope" @terrain-label="terrainLabel = $event"
        :weather="weather" :station-models="stationModels" :marker="stationMarker" :indicators="indicators"
        @marker="openMarker"
        :station-alert="stationEvents[0] && stationEvents[0].alert"
        :circuits="circuits"
        @located="onLocated"
        @trace-station="trace"
        @yard-types="yardTypes = $event"
        v-show="expanded || !!visible.length || !ready"
        ref="model"
        :kind="kind"
        :title="title"
        :expanded="expanded"
        :presenting="!expanded && !panelOpen && !holding && !pinned && !planning && !!shown && visible.includes(shown)"
        :operating="!expanded && !!shown && Number(shown.status) === 1 && (!currentSample || !!previewState.active)"
        :cycling="!expanded && lineup.length > 1"
        @advance="advance"
        :alert="shown === device && bound ? focusedAlert : null"
        :can-ask="localAssistant && diagnose"
        :identity="bound && shown ? shown.deviceId : null"
        @visit="visit"
        @expand="expand"
      >
        <template #station>
          <h1 class="stationTitle">{{ site || '变电站' }}<span v-if="terrainLabel" class="terrain-source">{{ terrainLabel }}</span></h1>
        </template>
        <template #navigation>
          <div class="site-links">
            <button class="browse" aria-haspopup="dialog" @click="openPanel"><i class="el-icon-menu" />站内设备</button>
            <button class="back" @click="expanded = false">← 返回地图</button>
          </div>
        </template>
      </Model>
      <div
        v-if="!expanded && (visible.length || !ready)"
        class="detail"
        @mouseenter="holding = true"
        @mouseleave="holding = false"
        @focusin="holding = true"
        @focusout="holding = false"
      >
        <button v-if="kind" class="inspect-now" @click="expand">设备结构 <i class="el-icon-right" /></button>
        <div v-if="visible.length > 1" class="step-model">
          <button aria-label="上一台设备" @click="advance(-1)"><i class="el-icon-arrow-left" /></button>
          <button aria-label="下一台设备" @click="advance(1)"><i class="el-icon-arrow-right" /></button>
        </div>
        <button v-if="monitor && previewEvents.length" class="warning" @click="$refs.alarmList.open(shown.deviceId)">
          告警 {{ previewEvents.length }}
        </button>
        <button v-if="monitor && shown && scores.has(String(shown.deviceId))" class="score" title="按未解决告警计分" @click="expand">
          健康分<b>{{ score(shown) }}</b>
        </button>
        <button
          class="explore"
          :key="shown && shown.deviceId"
          @click="expand"
          :title="kind ? '查看结构' : '查看模型库'"
        >
          {{ shown ? shown.deviceName || shown.deviceType || title : title }}
        </button>
      </div>
      <span v-else-if="!expanded" class="empty">暂无设备</span>
    </div>
    <ConsoleBar v-if="localAssistant && diagnose" :atlas="self" @report="$emit('report', $event)" />
    <dialog
      ref="panel"
      class="panel"
      @close="panelOpen = false"
      aria-labelledby="panel-title"
      @click.self="$refs.panel.close()"
    >
      <div class="sheet">
        <header>
          <h2 id="panel-title">{{ expanded && kind !== 'yard' ? '模型库' : '设备清单' }}</h2>
          <button aria-label="关闭" autofocus @click="$refs.panel.close()"><i class="el-icon-close" /></button>
        </header>
        <template v-if="kind === 'yard'">
          <Circuit @visit="visit" />
          <Placement v-if="bindingKey" :devices="regional" :bindings="bindings" :legacy="legacy" :busy="!canAssign || syncing || disconnected || !snapshots.length" @assign="assign" />
          <details v-if="bindingKey" class="yard-models">
            <summary>场站地形</summary>
            <input ref="dem" hidden type="file" accept=".dem" @change="saveTerrain($event.target)" />
            <button @click="$refs.dem.click()">导入本站高程</button>
            <button v-if="terrainLabel==='站址地形 · 本机'" @click="saveTerrain(null)">恢复区域参考</button>
          </details>
          <details class="yard-models">
            <summary>场站模型</summary>
            <button v-for="[code, label] in yardTypes" :key="code" @click="visit(code)">{{ label }}</button>
          </details>
        </template>
        <div v-if="bound" class="summary">
          <b>{{ device.deviceName || device.deviceNo }}</b>
          {{ [device.location, device.statusName].filter(Boolean).join(' · ') }}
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
            <span v-if="monitor" class="score">{{ score(d) }}</span>
            <i class="el-icon-right" />
          </button>
          <p v-if="!visible.length">{{ ready ? '本区域暂无设备' : '暂无台账数据' }}</p>
        </div>
      </div>
    </dialog>
  </div>
</template>
<script>
import Message from 'element-ui/lib/message'
import { localTerrain, checkTerrain } from './terrainStore'
import { inspect } from './inspection'
import Circuit from './Circuit'
import Placement from './Placement'
import DeviceRecord from './DeviceRecord'
import live from './stationSync'
import { sampleState } from './sampleState'
import AssetPanel from './AssetPanel'
import { slots } from './placements'
const AlertCare = () => import(/* webpackChunkName: "grid-alert-care" */ './AlertCare')
import Guide from './Guide'
import AlarmList from './AlarmList'
import { healthIndex } from './health'
const Insight = () => import('./Insight')
import { ranked } from './commandScope'
import { joinAlerts } from './live'
import { circuitOf } from './network'
import { depart, bridge } from './flight'
import { locate } from './links'
import GridMap from './GridMap'
import AtlasDust from './AtlasDust'
import Model from './Model'
import { catalogue, modelOf } from './catalogue'


export default {
  mixins:[live],
  components: { AtlasDust, Guide, AssetPanel, DeviceRecord, Placement, Earth: () => import('./Earth'), ConsoleBar: () => import('./ConsoleBar'), GridMap, Model, Circuit, AlarmList, AlertCare, Insight },
  props: {
    reading: Object,
    sources: Object,
    alerts: Array,
    fleet: Array,
    monitor: Boolean,
    delayed: Boolean,
    revision: Number,
    diagnose: Boolean,
    devices: Array,
    device: Object,
    ready: Boolean,
    normal: Number,
    busy: Boolean
  },
  mounted() {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && !sessionStorage.getItem('atlas-arrived')) {
      sessionStorage.setItem('atlas-arrived', '1')
      this.intro = true
    }
    if (this.diagnose) import('@/api/equipment/insight').then(({ lookup }) =>
      lookup('assistant').then(res => { this.localAssistant = res.data === true })
    ).catch(() => {})
  },
  beforeDestroy() { this.flight?.cancel() },
  data: () => ({
    intro: false,
    patrolDraft: null,
    localAssistant: false,
    previousScores: null,
    located: null,
    focusedId: null,
    mapViews: new Map(),
    yardTypes: [],
    catalogue,
    city: '',
    site: '',
    terrainVersion: 0,
    terrainLabel: '',
    linked: true,
    filterKey: '',
    type: '',
    expanded: false,
    preview: null,
    panelOpen: false,
    holding: false,
    pinned: false,
    planning: false,
    fromStation: false,
    sample: null
  }),
  computed: {
    self() { return this },
    areaTitle() {
      return this.city || (this.filterKey === 'unknown' ? '待定位' : this.filterKey) || '电网全景'
    },
    levels() {
      const ids = new Set(this.visible.map(d => d.deviceId))
      const groups = ['一般', '严重', '紧急'].map(name => ({ name, count: 0, first: null }))
      for (const row of this.events) {
        const item = groups[Number(row.alert.alertLevel) - 1]
        if (!item || !ids.has(row.d.deviceId)) continue
        item.count++
        if (!item.first) item.first = row
      }
      return groups
    },
    displayedNormal() {
      if (!this.filterKey && !this.type && !this.city && !this.site) return this.normal
      return this.visible.filter((d) => Number(d.status) === 1).length
    },
    records() {
      return this.devices.map((d) => ({ d, ...locate(d.location) }))
    },
    events() {
      return joinAlerts(this.monitor ? this.fleet : this.alerts, this.records)
    },
    terrainScope() {
      return { region:this.filterKey,city:this.city,site:this.site,key:this.bindingKey,version:this.terrainVersion }
    },
    bindingKey() {
      const user = this.$store.getters.id
      if (!user || !this.site || !this.filterKey || this.filterKey === 'unknown') return ''
      return 'atlas.slots.' + JSON.stringify([user,this.filterKey,this.city,this.site])
    },
    previewState() { return sampleState(this.currentSample,this.disconnected) },
    stationMarker() {
      if (this.kind !== 'yard' || !this.bindings.size) return null
      const event = this.stationEvents.find(e => this.bindings.has(String(e.d.deviceId)))
      const d = event?.d || this.regional.find(item => this.bindings.has(String(item.deviceId)))
      if (!d) return null
      const slot = this.bindings.get(String(d.deviceId))
      const position = slots.find(s => s.id === slot)
      const state = this.indicators.find(item => item.slot === slot)
      return { d, slot, type:position.type, alert:event?.alert, label:[position.label,d.deviceNo || d.deviceName,state?.label].join(' · ') }
    },
    stationEvents() {
      if (this.kind !== 'yard' || !this.site) return []
      const rows = this.events.filter((e) => e.region === this.filterKey && e.city === this.city && e.site === this.site)
      return ranked(rows, this.scores)
    },
    circuits() {
      return this.stationEvents.reduce((mask, e) => mask | circuitOf(e.alert), 0)
    },
    scores() {
      return healthIndex(this.devices, this.fleet)
    },
    care() {
      const a = this.focusedAlert
      if (
        !this.monitor ||
        !this.expanded ||
        !this.bound ||
        !a ||
        this.located?.id !== a.alertId ||
        this.located.device !== a.deviceId
      )
        return null
      return {
        ...this.located,
        key: JSON.stringify([a.deviceId, a.alertId, this.located.part, a.alertType, a.alertMessage, a.alertLevel])
      }
    },
    focusedAlert() {
      if (!this.alerts) return null
      if (this.focusedId != null && this.expanded) return this.alerts.find((a) => a.alertId === this.focusedId) || null
      return this.alerts[0] || null
    },
    currentPlace() {
      return locate(this.shown?.location)
    },
    placeTitle() {
      const { region, city, site } = this.currentPlace
      return [...new Set([city || region, site].filter(Boolean))].join(' · ') || '待定位'
    },
    previewEvents() {
      return this.shown ? this.events.filter(e => e.d === this.shown) : []
    },
    nextPlace() {
      const place=this.currentPlace
      if(!this.filterKey) {
        const region=place.region || this.locations.find(r=>r.region)?.region
        return region ? {key:'region',name:region,label:'进入'+region} : null
      }
      if(!this.city && this.cities.length) {
        const city=this.cities.includes(place.city) ? place.city : this.cities[0]
        return {key:'city',name:city,label:'进入'+city}
      }
      return null
    },
    selectedRegion() {
      if (this.filterKey === 'unknown') return ''
      return this.filterKey ? this.currentPlace.city : this.currentPlace.region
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
    shown() {
      if (this.expanded) return this.device
      if (this.visible.includes(this.preview)) return this.preview
      return this.visible.includes(this.device) ? this.device : this.visible[0]
    },
    lineup() {
      const models = new Map()
      for (const d of this.visible) {
        const key = modelOf(d)
        const existing = models.get(key)
        if (key && (!existing || (Number(existing.status) !== 1 && Number(d.status) === 1))) models.set(key, d)
      }
      return Array.from(models.values())
    },
    kind() {
      return this.expanded ? this.sample : this.shown ? modelOf(this.shown) : this.ready ? 'transformer' : null
    },
    title() {
      if (this.kind === 'yard') return '变电站'
      return (catalogue.find((item) => item[0] === this.kind) || [])[1] || ''
    }
  },
  watch: {
    fleet(next, before) {
      this.previousScores = next && before ? healthIndex(this.devices, before) : null
    },
    expanded(value) {
      if (!value) {
        this.fromStation = false
        this.patrolDraft = null
        this.focusedId = null
        this.located = null
      }
      this.holding = false
      this.preview = null
    },
    device(next) {
      this.preview = null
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
    async saveTerrain(input) {
      const key=this.bindingKey
      const file=input?.files?.[0]
      if(!key || (input && !file)) return
      try {
        if(file && file.size!==111362) throw Error('请使用场站高程转换脚本生成的 DEM 文件')
        const data=file ? await file.arrayBuffer() : null
        if(data) checkTerrain(data)
        if(key!==this.bindingKey) return
        await localTerrain(key,data)
        this.terrainVersion++
        Message.success(data ? '本站地形已保存到本机' : '已恢复区域参考')
      } catch(e) {
        Message.error(e.message || '地形导入失败')
      } finally {
        if(input) input.value=''
      }
    },
    openMarker() {
      const target = this.stationMarker
      if (!target) return
      if (target.alert) return this.trace(target.alert)
      this.choose(target.d)
    },
    rememberView(level, pose) {
      if (pose) this.mapViews.set(level, pose)
      else this.mapViews.delete(level)
    },
    pendingLocations() {
      const pending = this.shown && !this.currentPlace.region ? this.shown : null
      this.filter('unknown')
      if (pending) this.preview = pending
      this.openPanel()
    },
    commitPreview() {
      if (!this.expanded && this.shown && this.shown !== this.device) this.$emit('pick', this.shown)
    },
    drill() {
      if(!this.nextPlace) return
      const {key,name}=this.nextPlace
      if (this.$refs.geography?.navigate(name)) return
      if(key==='region') this.filter(name)
      else this.selectCity(name)
    },
    startGuide(task) {
      if(task==='alerts') return this.$refs.alarmList?.open()
      if(task==='report') return this.openAnalysis()
      if(task==='map') return this.national()
      if(task==='yard') return this.enterStation()
      if(task==='model' && (!this.expanded || this.kind==='yard')) this.expand()
    },
    openAnalysis() {
      this.commitPreview()
      this.$nextTick(() => this.$emit('analysis'))
    },
    locatePreview() {
      const {region,city,site} = this.currentPlace
      if (site.endsWith('变电站')) return this.enterStation()
      this.commitPreview()
      this.filterKey = region
      this.city = city
      this.type = this.site = ''
    },
    enterStation() {
      if (this.kind === 'yard') return
      const {region,city,site} = this.currentPlace
      if (site.endsWith('变电站') && region) {
        this.commitPreview()
        this.filterKey = region
        this.city = city
        this.site = site
        this.type = ''
      }
      this.visit('yard')
    },
    showRecord(d, open = false) {
      if (!d) return
      const {region, city, site} = locate(d.location)
      this.expanded = false
      this.filterKey = region || 'unknown'
      this.city = city
      this.site = site
      this.type = ''
      this.focusedId = this.located = null
      this.linked = true
      this.preview = d
      if (open) {
        if (modelOf(d)) this.expand()
        this.$el.scrollIntoView({block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
      }
    },
    advance(step) {
      const manual = step === 1 || step === -1
      const options = manual ? this.visible : this.lineup
      if (options.length < 2 || this.expanded) return
      const index = manual ? options.indexOf(this.shown) : options.findIndex(d => modelOf(d) === this.kind)
      const next = options[(index + (step === -1 ? -1 : 1) + options.length) % options.length]
      if (modelOf(next) !== this.kind && this.kind) this.$refs.model.crossfade()
      this.preview = next
      if (manual) this.commitPreview()
    },
    openPanel() {
      if (this.preview) this.commitPreview()
      this.panelOpen = true
      this.preview = null
      this.$refs.panel.showModal()
    },
    national() {
      this.expanded = false
      this.filter('')
    },
    prepareDevice(region, city) {
      const target = this.locations.find(r => r.region === region && (!city || r.city === city))
      if (target) this.$refs.model.viewer?.prefetch(modelOf(target.d))
    },
    selectCity(name) {
      if (name) this.$refs.model.viewer?.prepare()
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
    score(d) {
      const value = this.scores.get(String(d.deviceId))
      return value == null ? '—' : value + ' 分'
    },
    change(d) {
      const key = String(d.deviceId)
      const delta = this.scores.get(key) - this.previousScores?.get(key)
      return delta ? (delta > 0 ? '↑ ' : '↓ ') + Math.abs(delta) : ''
    },
    choose(d) {
      this.$refs.panel.close()
      this.$emit('pick', d)
      if (this.kind === 'yard') {
        this.$nextTick(() => {
          if (modelOf(d)) this.expand()
          else this.expanded = false
        })
      }
    },
    transfer(row, point) {
      this.flight?.cancel()
      if (!this.expanded) this.flight = depart(this.$refs.geography, row || this.currentPlace)
      else if (this.kind === 'yard') this.flight = bridge(this.$refs.model.$refs.canvas, this.$el, point?.x, point?.y)
    },
    visit(kind, point) {
      this.fromStation = this.kind === 'yard' && kind !== 'yard'
      if (kind !== this.kind) this.transfer(null, point)
      if (this.fromStation && this.site.endsWith('变电站')) {
        const candidates = this.regional.filter(d => modelOf(d) === kind)
        const matches = point?.slot
          ? candidates.filter(d => this.bindings.get(String(d.deviceId)) === point.slot)
          : candidates
        if (!matches.length && candidates.length === 1 && !this.bindings.has(String(candidates[0].deviceId))
          && slots.filter(s => s.type === kind).length === 1) matches.push(candidates[0])
        if (matches.length === 1) {
          this.$emit('pick', matches[0])
          this.$refs.panel.close()
          this.linked = true
          this.sample = kind
          this.focusedId = this.located = null
          if (point?.installed) this.$nextTick(() => {
            const row = this.currentSample
            if (row?.displayRevision && row.id === String(matches[0].deviceId))
              this.$refs.assetPanel?.open(row.revision === row.displayRevision ? 'model' : 'source')
          })
          return
        }
      }
      this.located = null
      this.focusedId = null
      this.$refs.panel.close()
      this.linked = false
      this.sample = kind
      this.expanded = true
    },
    onLocated(alert, part) {
      if (this.device?.deviceId !== alert.deviceId) return
      this.focusedId = alert.alertId
      this.located = {
        id: alert.alertId,
        device: alert.deviceId,
        part
      }
    },
    trace(alert) {
      this.patrolDraft = null
      const row = this.events.find(
        (e) => e.alert.alertId === alert.alertId && String(e.d.deviceId) === String(alert.deviceId)
      )
      if (!row) return Message.info('告警已更新')
      const { d, region, city, site } = row
      const sameStation = this.kind === 'yard' && this.stationEvents.includes(row)
      this.fromStation = sameStation
      const point = sameStation && this.$refs.model.viewer?.anchor(modelOf(d), circuitOf(alert), this.bindings.get(String(d.deviceId)))
      this.transfer(row, point)
      this.preview = null
      this.type = ''
      this.filterKey = region || 'unknown'
      this.city = city
      this.site = site
      this.focusedId = alert.alertId
      this.$emit('pick', d)
      this.linked = true
      this.sample = modelOf(d)
      this.expanded = true
      this.$nextTick(() => {
        if (this.device !== d || this.focusedId !== alert.alertId || !this.expanded) return
        if (!this.sample || this.$refs.model.failed) this.onLocated(row.alert, '')
        else this.$refs.model.trace(row.alert)
        this.$el.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        })
      })
    },
    expand() {
      this.fromStation = this.kind === 'yard'
      this.located = null
      this.focusedId = null
      const selected = this.shown
      if (selected && selected !== this.device) this.$emit('pick', selected)
      this.linked = true
      this.sample = modelOf(selected) || 'transformer'
      this.expanded = true
    },
    filter(key) {
      this.city = this.site = ''
      this.filterKey = key
      this.type = ''
      this.pickFirst()
    },
    pickFirst() {
      this.preview = null
      if (this.visible.length && !this.visible.includes(this.device)) this.$emit('pick', this.visible[0])
    },
    async fullscreen() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {
        Message.warning('当前浏览器不支持全屏')
      }
    }
  }
}
</script>
<style scoped>
.atlas {
  --mint: #7ff9e1;
  --control: clamp(19px, 1.48vw, 29px);
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: max(650px, 100svh);
  border-bottom: 1px solid #80b9ff30;
}
button {
  background: none;
  border: 0;
  color: #c3d8f2;
  font: inherit;
  cursor: pointer;
  padding: 0;
}
button:hover,
button[aria-pressed='true'] {
  color: var(--mint);
}
button:focus-visible,
select:focus-visible {
  outline: 2px solid var(--mint);
  outline-offset: 3px;
}
.mast,
.brand,
.switch,
.numbers,
.caption,
.heading,
.list button,
header {
  display: flex;
  align-items: center;
}
.mast {
  gap: 24px;
  border-bottom: 1px solid #82b9ef2b;
  padding: clamp(16px, 2.6vh, 34px) 0;
  font-size: var(--control);
}
.brand {
  gap: 10px;
  font-size: clamp(22px, 1.85vw, 40px);
  color: #efffff;
  font-weight: 650;
}
.brand svg,
.ai {
  color: var(--mint);
}
.switch {
  gap: clamp(22px, 3vw, 70px);
  margin: auto;
}
.switch button {
  position: relative;
  min-height: 44px;
}
.switch button[aria-pressed='true']:after {
  content: '';
  position: absolute;
  bottom: calc(-1 * clamp(16px, 2.6vh, 34px));
  left: 0;
  right: 0;
  height: 3px;
  background: var(--mint);
  box-shadow: 0 0 15px #47faff99;
}
.switch i {
  display: none;
}
.screen,
.refresh {
  font-size: 26px;
  min-width: 34px;
}
.stage {
  flex: 1;
  position: relative;
  display: grid;
  grid-template-columns: 21% minmax(0, 1fr) 23%;
  grid-template-rows: 60% 40%;
  height: max(552px, calc(100svh - 98px));
}
.directory,
.detail,
.empty {
  position: relative;
  align-self: center;
  min-width: 0;
}
.directory {
  grid-area: 1/1/3/2;
  z-index: 1;
}
h1 {
  font-size: clamp(40px, 4.55vw, 105px);
  font-weight: 650;
  line-height: 1.16;
  margin: 0;
  letter-spacing: -0.04em;
  overflow-wrap: anywhere;
}
.numbers {
  margin: clamp(28px, 6vh, 90px) 0;
  flex-direction: column;
  align-items: stretch;
  gap: clamp(20px, 4vh, 62px);
  font-size: clamp(21px, 1.7vw, 42px);
  color: #b5d3ef;
}
.numbers div {
  display: flex;
  align-items: baseline;
  gap: 1.3vw;
  flex-wrap: wrap;
}
.numbers strong {
  font: 500 clamp(52px, 5.4vw, 120px) / 1 Arial;
  letter-spacing: -0.04em;
  color: white;
  overflow-wrap: anywhere;
}
.numbers div + div strong {
  color: var(--mint);
}
.browse,
.back,
.ai {
  display: block;
  font-size: var(--control);
  padding: 12px 0;
}
.browse {
  border: 1px solid #73c6ff66;
  border-radius: 100px;
  padding: 12px 24px;
  background: #11355680;
}
.browse i {
  color: var(--mint);
  margin-right: 6px;
}
.grid-map {
  grid-area: 1/2/3/3;
  min-width: 0;
  margin-inline: -2vw;
}
.machine:not(.wide) {
  grid-area: 1/3/2/4;
  height: 85%;
  align-self: end;
  width: 100%;
}
.detail,
.empty {
  grid-area: 2/3/3/4;
  align-self: start;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 22px;
  padding-top: 1vh;
  font-size: var(--control);
}
.score {
  color: var(--mint);
  font-size: clamp(16px, 1.28vw, 24px);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.working .score { margin-bottom: 10px; }
.detail:has(.score) { gap: 8px; }
.warning {
  font-size: var(--control);
  color: #ffc68a;
}
.warning:before {
  content: '';
  display: inline-block;
  width: 0.45em;
  height: 0.45em;
  border-radius: 50%;
  background: #ffaf5b;
  vertical-align: middle;
  margin-right: 0.6em;
}
.explore {
  font-size: clamp(24px, 2.3vw, 50px);
  font-weight: 600;
  color: #fff;
  overflow-wrap: anywhere;
  max-width: 100%;
}
@media (prefers-reduced-motion: no-preference) {
  .explore {
    animation: reveal-name 0.7s ease-out;
  }
  @keyframes reveal-name {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
}
.explore i {
  color: var(--mint);
}
.inspection .machine {
  grid-area: 1/2/3/4;
}
.inspection h1 {
  font-size: clamp(36px, 3.7vw, 85px);
  margin-bottom: 3vh;
}
.working {
  max-height: min(100%, max(552px, calc(100svh - 112px)));
  overflow: auto;
  padding: 10px 4px 10px 0;
  scrollbar-width: thin;
}
.inspection .working h1 {
  font-size: clamp(25px, 2.4vw, 50px);
  margin-bottom: 1.5vh;
}
.device-links {
  display:grid;
  grid-template-columns:repeat(2, minmax(0, 1fr));
  gap:8px;
  width:100%;
  margin-top:14px;
}
.device-links button {
  padding:10px 2px;
  font-size:var(--control);
}
.terrain-source {
  display:block;
  margin-top:.65em;
  font-size:clamp(15px,1.1vw,22px);
  color:#a6dbe3;
  font-weight:500;
}
.inspection .stationTitle {
  font-size: clamp(30px, 3vw, 70px);
}
.panel {
  border: 1px solid #396784;
  background: #071f39;
  color: #ecf8ff;
  width: min(500px, 94vw);
  max-height: 86svh;
  overflow: auto;
  border-radius: 22px;
  padding: 0;
  box-shadow: 0 25px 80px #020b1b8a;
}
.panel::backdrop {
  background: #020d21aa;
}
.sheet {
  padding: 24px;
  font-size: 18px;
}
header,
.list button,
.heading {
  justify-content: space-between;
  gap: 12px;
}
header {
  margin-bottom: 22px;
}
header h2 {
  margin: 0;
  font-size: 30px;
}
header button {
  font-size: 26px;
  width: 44px;
  height: 44px;
}
.summary {
  color: #bbd4ea;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.summary b {
  display: block;
  color: white;
  font-size: 22px;
}
.meters {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding: 20px 0;
  color: #bfdaef;
}
.meters strong {
  color: var(--mint);
  font-size: 23px;
}
time {
  grid-column: 1/-1;
}
.heading {
  margin: 14px 0;
}
select {
  border: 1px solid #446689;
  border-radius: 9px;
  background: #0b294b;
  color: #effaff;
  padding: 10px;
  min-width: 0;
  width: 48%;
}
.list button {
  width: 100%;
  border-top: 1px solid #659dd844;
  text-align: left;
  padding: 15px 4px;
  overflow-wrap: anywhere;
}
.dot {
  display: inline-block;
  height: 9px;
  width: 9px;
  background: #51718e;
  border-radius: 50%;
  margin-right: 12px;
}
.dot.normal {
  background: var(--mint);
}
@media (min-width: 1001px) {
  .inspection { min-height: 0; }
}
@media (max-width: 1000px) {
  .brand {
    font-size: 0;
    gap: 0;
  }
  .stage {
    grid-template-columns: 22% minmax(0, 1fr) 24%;
  }
  .numbers div {
    flex-direction: column;
    gap: 6px;
  }
  .switch {
    gap: 20px;
  }
  h1 {
    font-size: 4.6vw;
  }
}
@media (max-width: 740px), (max-width: 950px) and (orientation: portrait) {
  .atlas {
    min-height: 100svh;
  }
  .mast {
    gap: 10px;
    flex-wrap: wrap;
    padding: 12px 0;
  }
  .brand {
    font-size: 22px;
    gap: 6px;
    margin-right: auto;
  }
  .switch {
    order: 4;
    width: 100%;
    gap: 4px;
    font-size: clamp(16px, 4.6vw, 22px);
    justify-content: space-between;
  }
  .switch button[aria-pressed='true']:after {
    bottom: -12px;
  }
  .stage {
    height: auto;
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: auto auto auto;
    align-content: start;
    padding: 24px 0;
  }
  .working { max-height: none; }
  .directory {
    grid-area: 1/1/2/-1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 15px;
    justify-content: space-between;
  }
  h1,
  .inspection h1 {
    font-size: clamp(32px, 8vw, 54px);
    margin: 0;
  }
  .numbers {
    order: 3;
    margin: 0;
    flex-direction: row;
    font-size: 18px;
    gap: 20px;
    width: 100%;
  }
  .numbers div {
    flex-direction: row;
    gap: 8px;
  }
  .numbers strong {
    font-size: 38px;
  }
  .browse,
  .back,
  .ai {
    padding: 8px 12px;
    font-size: 18px;
  }
  .grid-map {
    grid-area: 2/1/3/-1;
    height: clamp(310px, 85vw, 510px);
    margin: 0;
  }
  .machine:not(.wide) {
    grid-area: 3/1/4/2;
    height: clamp(200px, 40vw, 265px);
  }
  .detail,
  .empty {
    grid-area: 3/2/4/3;
    align-self: center;
    gap: 10px;
  }
  .explore {
    font-size: clamp(22px, 5vw, 32px);
  }
  .inspection .machine {
    grid-area: 2/1/3/-1;
    margin-top: 10px;
  }
  .sheet {
    font-size: 16px;
    padding: 16px;
  }
}
.yard-models {
  margin: 18px 0;
  line-height: 2;
  color: #85fce0;
  cursor: pointer;
}
.yard-models button {
  padding: 8px 10px;
}
</style>

<style scoped src="./commandDeck.css"></style>
