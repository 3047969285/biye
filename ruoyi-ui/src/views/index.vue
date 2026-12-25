<template>
  <div class="dashboard-container">
    <div class="dashboard-header">
      <div>
        <h2 class="dashboard-title">设备概览</h2>
        <div v-if="updatedAt" class="overview-meta">共 {{ deviceData.length }} 台 · {{ updatedAt }} 更新</div>
      </div>
      <router-link to="/operations" class="board-link">运维大屏 ↗</router-link>
      <el-button
        type="primary"
        icon="el-icon-refresh"
        size="small"
        plain
        @click="loadData"
        :loading="loading"
      >刷新</el-button>
    </div>

    <div v-if="missing.length" class="dashboard-error" role="alert">部分统计不可用，合计仅含已读取的数据表。未读取 {{ missing.join('、') }}</div>
    <div v-if="loadFailed" class="dashboard-error" role="alert">
      {{ updatedAt ? '刷新失败，当前保留上次成功加载的数据。' : '设备列表加载失败，请重新刷新。' }}
    </div>
    <div class="stats-row" role="group" aria-label="按设备状态筛选">
      <button
        v-for="item in statusOptions"
        :key="item.id"
        type="button"
        class="stat-card"
        :class="'stat-card--' + item.key"
        :aria-pressed="statusFilter === item.id"
        :disabled="!updatedAt"
        @click="toggleStatus(item.id)"
      >
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ updatedAt ? statistics[item.key] : '—' }}</strong>
        <i :class="statusFilter === item.id ? 'el-icon-check' : item.icon" aria-hidden="true" />
      </button>
    </div>

    <el-card class="device-list-card" shadow="never">
      <div slot="header" class="card-header">
        <div class="list-summary">
          <span class="card-title">设备列表</span>
          <span v-if="updatedAt" aria-live="polite">{{ totalDevices }} 台</span>
          <el-button v-if="hasFilters" type="text" size="mini" @click="clearFilters">清空筛选</el-button>
        </div>
        <el-input
          v-model="searchKeyword"
          placeholder="搜索名称、编号、类型或位置"
          prefix-icon="el-icon-search"
          size="small"
          class="device-search-input"
          clearable
          @input="handleSearch"
        />
      </div>
      <div class="device-list-container">
        <div v-if="loading" class="loading-data">
          <i class="el-icon-loading"></i>
          <span>加载中</span>
        </div>
        <div v-else-if="totalDevices === 0" class="empty-data">
          <el-button v-if="loadFailed && !updatedAt" type="text" @click="loadData">重新加载</el-button>
          <template v-else>
            <span>{{ hasFilters ? '没有符合筛选条件的设备' : '暂无设备' }}</span>
            <el-button v-if="hasFilters" type="text" @click="clearFilters">查看全部</el-button>
          </template>
        </div>
        <el-collapse v-else v-model="collapseActiveNames" class="device-type-collapse">
          <el-collapse-item
            v-for="grp in groupedPagedDevices"
            :key="grp.key"
            :name="grp.key"
          >
            <template slot="title">
              <span class="collapse-title-text">{{ grp.label }}</span>
              <span class="collapse-title-count">{{ grp.devices.length }} 台</span>
            </template>
            <div class="device-grid">
              <div
                v-for="device in grp.devices"
                :key="device.deviceId"
                class="device-card"
                :class="{
                  'status-normal': device.status === 1,
                  'status-stopped': device.status === 2,
                  'status-maintenance': device.status === 3,
                  'status-scrapped': device.status === 4
                }"
                role="button"
                tabindex="0"
                @keydown.enter.self.prevent="showDeviceDetail(device)"
                @keydown.space.self.prevent="showDeviceDetail(device)"
                @click="showDeviceDetail(device)"
              >
                <div class="device-card-header">
                  <div class="device-name">{{ device.deviceName || '未命名设备' }}</div>
                  <el-tag :type="getStatusTagType(device.status)" size="mini">
                    {{ device.statusName }}
                  </el-tag>
                </div>
                <div class="device-card-body">
                  <div class="device-info-row">
                    <span class="info-label">编号</span>
                    <span class="info-value">{{ device.deviceNo || '—' }}</span>
                  </div>
                  <div class="device-info-row">
                    <span class="info-label">类型</span>
                    <span class="info-value">{{ device.deviceType || '—' }}</span>
                  </div>
                  <div class="device-info-row">
                    <span class="info-label">位置</span>
                    <span class="info-value">{{ device.location || '—' }}</span>
                  </div>
                  <div class="device-info-row device-info-row--foot">
                    <span class="info-label">数据</span>
                    <div class="device-data-summary">
                      <span class="summary-total">
                        <strong class="highlight-count">{{ missing.length ? '≥ ' + (device.totalCount || 0) : device.totalCount || 0 }}</strong>
                        <span class="summary-unit">条</span>
                      </span>
                      <span class="summary-sep" aria-hidden="true">·</span>
                      <el-tooltip
                        effect="dark"
                        placement="top"
                        :open-delay="280"
                        popper-class="device-dim-tooltip"
                      >
                        <div slot="content" class="dim-tooltip-body">
                          「类」表示系统为该设备统计的<strong>业务数据表种类</strong>（如设备状态、参数、告警等）。<br>
                          形如「3/{{ dataDimensionTotal }}」表示：共有 {{ dataDimensionTotal }} 类表参与统计，其中 3 类里已有数据。<br>
                          这与<strong>设备总台数</strong>无关；您当前列表里的设备台数见分组标题上的「N 台」。
                        </div>
                        <span class="summary-dim">
                          {{ deviceActiveDataTypeCount(device) }}/{{ dataDimensionTotal }} 类有数据
                        </span>
                      </el-tooltip>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </el-collapse-item>
        </el-collapse>
      </div>
      <!-- 分页 -->
      <div v-if="totalDevices > 0" class="pagination-container">
        <el-pagination
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
          :current-page="currentPage"
          :page-sizes="[12, 24, 48, 96]"
          :page-size="pageSize"
          :pager-count="5"
          layout="total, sizes, prev, pager, next, jumper"
          :total="totalDevices"
        />
      </div>
    </el-card>

    <!-- 设备详情对话框 -->
    <el-dialog
      title="设备详情"
      append-to-body
      top="6vh"
      :visible.sync="dialogVisible"
      width="88%"
      :before-close="handleClose"
      class="device-detail-dialog"
    >
      <div v-if="selectedDevice" class="device-detail-content">
        <!-- 设备基本信息卡片 -->
        <el-card class="device-info-card" shadow="never">
          <div slot="header" class="card-header-title">基本信息
            <router-link class="board-link" :to="{path:'/operations',query:{deviceId:selectedDevice.deviceId}}" @click.native="dialogVisible=false">设备运维分析 ↗</router-link>
          </div>
          <div class="detail-fields">
            <div class="info-item">
              <div class="info-label">设备编号</div>
              <div class="info-value">{{ selectedDevice.deviceNo || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">设备名称</div>
              <div class="info-value primary">{{ selectedDevice.deviceName || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">设备类型</div>
              <div class="info-value">{{ selectedDevice.deviceType || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">安装位置</div>
              <div class="info-value">{{ selectedDevice.location || '-' }}</div>
            </div>
            <div class="info-item">
              <div class="info-label">运行状态</div>
              <div class="info-value">
                <el-tag :type="getStatusTagType(selectedDevice.status)" size="small">
                  {{ selectedDevice.statusName }}
                </el-tag>
              </div>
            </div>
          </div>
        </el-card>

        <!-- 设备详细数据 - 使用标签页展示所有维度 -->
        <el-card class="device-data-card" shadow="never">
          <div slot="header" class="card-header-title tab-heading">
            <el-select v-model="activeTab" size="small" aria-label="跳转分项" @change="loadTab(currentTab)">
              <el-option v-for="tab in dataTabs" :key="tab.name" :label="tab.label" :value="tab.name" />
            </el-select>
            <el-button type="text" size="mini" icon="el-icon-refresh" :disabled="!currentTab || currentTab.loading"
              @click="loadTab(currentTab)">刷新当前项</el-button>
          </div>
          <el-tabs v-model="activeTab" type="border-card" @tab-click="handleTabClick">
            <el-tab-pane v-for="tab in dataTabs" :key="tab.name" :label="tab.label" :name="tab.name" lazy>
              <div v-if="activeTab === tab.name" class="tab-pane-inner" v-loading="tab.loading">
                <div v-if="tab.failed" class="tab-error" role="alert">
                  {{ tab.label }}加载失败{{ tab.data.length ? '，仍显示上次加载的内容' : '' }}
                  <el-button type="text" size="small" @click="loadTab(tab, tab.retryPage)">重试</el-button>
                </div>
                <div v-if="!tab.loading && !tab.failed && !tab.data.length" class="empty-data-tip">
                  {{ tab.name === 'prediction' ? '暂无预测记录。请在发电预测中选择这台设备执行预测，确认保存后刷新当前项。' : '暂无数据' }}
                </div>
                <el-table
                  v-if="tab.data.length"
                  :data="visibleRows"
                  border
                  stripe
                  :max-height="500"
                  style="width: 100%;"
                  class="device-detail-table"
                >
                  <el-table-column
                    v-for="col in tab.columns"
                    :key="col.prop"
                    :prop="col.prop"
                    :label="col.label"
                    :width="col.width"
                    :min-width="col.minWidth || 120"
                    :formatter="col.formatter"
                    align="center"
                    show-overflow-tooltip
                  />
                </el-table>
                <el-pagination
                  v-if="tab.total > detailPageSize"
                  class="detail-pages"
                  small
                  :disabled="tab.loading"
                  :current-page="tab.page"
                  :page-size="detailPageSize"
                  :total="tab.total"
                  :pager-count="5"
                  layout="total, prev, pager, next"
                  @current-change="changeDetailPage(tab, $event)"
                />
              </div>
            </el-tab-pane>
          </el-tabs>
        </el-card>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { getDeviceDashboardData } from '@/api/equipment/device'
import { listDeviceParamByDeviceId } from '@/api/equipment/deviceParam'
import { listDeviceStatByDeviceId } from '@/api/equipment/deviceStat'
import { listMaintenanceRecordByDeviceId } from '@/api/equipment/maintenanceRecord'
import { listAlertRecordByDeviceId } from '@/api/equipment/alertRecord'
import { listEnvironmentDataByDeviceId } from '@/api/equipment/environmentData'
import { listEconomicDataByDeviceId } from '@/api/equipment/economicData'
import { listElectricalDataByDeviceId } from '@/api/equipment/electricalData'
import { listTechnologyDataByDeviceId } from '@/api/equipment/technologyData'
import { listMechanicalDataByDeviceId } from '@/api/equipment/mechanicalData'
import { listOperationalDataByDeviceId } from '@/api/equipment/operationalData'
import { listSensorByDeviceId } from '@/api/equipment/sensor'
import { listClimateDataByDeviceId } from '@/api/equipment/climateData'
import { listFaultRecordByDeviceId } from '@/api/equipment/faultRecord'
import { listDeviceRuleByDeviceId } from '@/api/equipment/deviceRule'
import { listPredictionByDeviceId } from '@/api/equipment/prediction'
import { listDeviceStatus } from '@/api/equipment/deviceStatus'

/** 详情表空值显示（与 el-table formatter 签名一致） */
function fmtDash(row, column, cellValue) {
  if (cellValue === null || cellValue === undefined || cellValue === '') return '—'
  return cellValue
}

function mkEnumFormatter(map) {
  return (row, column, cellValue) => {
    if (cellValue === null || cellValue === undefined || cellValue === '') return '—'
    return map[cellValue] != null ? map[cellValue] : String(cellValue)
  }
}

const MAP_MAINT_TYPE = { 1: '预防性', 2: '纠正性', 3: '预测性', 4: '紧急' }
const MAP_MAINT_STATUS = { 1: '已完成', 2: '安排中', 3: '进行中', 4: '已取消' }
const MAP_ALERT_STATUS = { 1: '已触发', 2: '已解决', 3: '已确认' }
const MAP_DEVICE_STATUS = { 1: '正常', 2: '警告', 3: '错误', 4: '离线' }
const MAP_OPERATION_TYPE = { 1: '开机', 2: '关机', 3: '调试', 4: '维护', 5: '故障处理' }
const MAP_OPERATION_RESULT = { 1: '成功', 2: '失败', 3: '警告' }
const MAP_RULE_COND = { 1: '大于', 2: '小于', 3: '等于', 4: '区间' }
const MAP_RULE_ALERT = { 1: '一般', 2: '严重', 3: '紧急' }
const MAP_ENABLED = { 0: '禁用', 1: '启用' }
const MAP_FAULT_STATUS = { 1: '待处理', 2: '已解决', 3: '处理中' }
const MAP_SENSOR_STATUS = { 1: '启用', 2: '停用', 3: '校准中' }
const MAP_TECH_LEVEL = { 1: '落后', 2: '一般', 3: '先进', 4: '领先' }
const MAP_GRADE_4 = { 1: '优良', 2: '良好', 3: '一般', 4: '较差' }
const MAP_CERT = { 1: '有效', 2: '过期', 3: '待审核' }
const MAP_POLLUTION = { 1: '优', 2: '良', 3: '轻度污染', 4: '中度污染', 5: '重度污染' }
const MAP_SEASON = { 1: '春', 2: '夏', 3: '秋', 4: '冬' }
const MAP_PREDICTED_STATUS = { 1: '正常', 2: '警告', 3: '错误', 4: '离线' }
const MAP_RISK_LEVEL = { 1: '低', 2: '中', 3: '高' }
const MAP_ACTION_TAKEN = { 1: '待处理', 2: '已处理', 3: '忽略' }

export default {
  name: 'Dashboard',
  data() {
    return {
      loading: false,
      deviceData: [],
      filteredDeviceData: [],
      searchKeyword: '',
      statusFilter: null,
      loadFailed: false,
      missing: [],
      updatedAt: '',
      statusOptions: [
        { id: 1, key: 'normal', label: '正常', icon: 'el-icon-success' },
        { id: 2, key: 'stopped', label: '停用', icon: 'el-icon-video-pause' },
        { id: 3, key: 'maintenance', label: '维护中', icon: 'el-icon-setting' },
        { id: 4, key: 'scrapped', label: '已报废', icon: 'el-icon-remove-outline' }
      ],
      dialogVisible: false,
      selectedDevice: null,
      activeTab: 'deviceStatus',
      dataTabs: [],
      currentPage: 1,
      pageSize: 24,
      detailPageSize: 20,
      totalDevices: 0,
      /** 按类型折叠面板：当前页切换或筛选后默认全部展开 */
      collapseActiveNames: [],
      /** 后台参与统计的数据表种类数（与设备台数无关） */
      dataDimensionTotal: 16
    }
  },
  computed: {
    hasFilters() {
      return this.statusFilter !== null || !!this.searchKeyword.trim()
    },
    currentTab() {
      return this.dataTabs.find(tab => tab.name === this.activeTab)
    },
    visibleRows() {
      const tab = this.currentTab
      if (!tab) return []
      if (tab.remote) return tab.data
      const start = (tab.page - 1) * this.detailPageSize
      return tab.data.slice(start, start + this.detailPageSize)
    },
    statistics() {
      const totals = { normal: 0, stopped: 0, maintenance: 0, scrapped: 0 }
      for (const device of this.deviceData) {
        const option = this.statusOptions.find(item => item.id === device.status)
        if (option) totals[option.key]++
      }
      return totals
    },
    /** 当前页设备按 deviceType 分组 */
    groupedPagedDevices() {
      const list = this.filteredDeviceData || []
      const map = new Map()
      for (const d of list) {
        const t = (d.deviceType && String(d.deviceType).trim()) || ''
        const key = t || '__uncat__'
        if (!map.has(key)) {
          map.set(key, { key, label: t || '未分类', devices: [] })
        }
        map.get(key).devices.push(d)
      }
      return Array.from(map.values()).sort((a, b) => {
        if (a.key === '__uncat__') return 1
        if (b.key === '__uncat__') return -1
        return a.label.localeCompare(b.label, 'zh-CN')
      })
    }
  },
  watch: {
    groupedPagedDevices: {
      handler(groups) {
        this.collapseActiveNames = (groups || []).map(g => g.key)
      },
      immediate: true
    }
  },
  mounted() {
    this.loadData()
  },
  methods: {
    async loadData() {
      if (this.loading) return
      this.loading = true
      try {
        const response = await getDeviceDashboardData()
        const payload = response.data
        if (response.code !== 200 || !payload || payload.error || !Array.isArray(payload.devices)) {
          this.loadFailed = true
          return
        }
        const sample = payload.devices.find(device => device.tableCounts)
        const count = Array.isArray(payload.tables) ? payload.tables.length : 0
        this.dataDimensionTotal = count || (sample && Object.keys(sample.tableCounts).length) || 16
        this.missing = payload.unavailableTables || []
        this.deviceData = payload.devices
        this.applyPagination()
        this.updatedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
        this.loadFailed = false
      } catch {
        this.loadFailed = true
      } finally {
        this.loading = false
      }
    },
    toggleStatus(status) {
      this.statusFilter = this.statusFilter === status ? null : status
      this.handleSearch()
    },
    clearFilters() {
      this.statusFilter = null
      this.searchKeyword = ''
      this.handleSearch()
    },
    handleSearch() {
      this.currentPage = 1
      this.applyPagination()
    },
    getFilteredData() {
      const keyword = this.searchKeyword.toLowerCase().trim()
      if (!this.hasFilters) return this.deviceData
      return this.deviceData.filter(device => {
        if (this.statusFilter !== null && device.status !== this.statusFilter) return false
        return !keyword || [device.deviceName, device.deviceNo, device.deviceType, device.location]
          .some(value => value != null && String(value).toLowerCase().includes(keyword))
      })
    },
    applyPagination() {
      const allFiltered = this.getFilteredData()
      this.totalDevices = allFiltered.length
      const lastPage = Math.max(1, Math.ceil(this.totalDevices / this.pageSize))
      this.currentPage = Math.max(1, Math.min(this.currentPage, lastPage))
      const start = (this.currentPage - 1) * this.pageSize
      const end = start + this.pageSize
      this.filteredDeviceData = allFiltered.slice(start, end)
    },
    handleSizeChange(val) {
      this.pageSize = val
      this.currentPage = 1
      this.applyPagination()
    },
    handleCurrentChange(val) {
      this.currentPage = val
      this.applyPagination()
    },
    showDeviceDetail(device) {
      this.selectedDevice = device
      this.activeTab = 'deviceStatus'
      this.initializeDataTabs()
      this.dialogVisible = true
      this.loadTab(this.currentTab)
    },
    initializeDataTabs() {
      // 列 prop 须与 ruoyi-system/domain 下实体字段一致，否则表格会一直空白
      this.dataTabs = [
        {
          name: 'deviceStatus',
          label: '设备状态',
          remote: true,
          api: (id, pageNum) => listDeviceStatus({ deviceId: id, pageNum, pageSize: this.detailPageSize }),
          columns: [
            { prop: 'timestamp', label: '采集时间', minWidth: 168 },
            { prop: 'temperature', label: '温度(℃)', width: 100, formatter: fmtDash },
            { prop: 'humidity', label: '湿度(%)', width: 100, formatter: fmtDash },
            { prop: 'pressure', label: '压力(Pa)', width: 110, formatter: fmtDash },
            { prop: 'current', label: '电流(A)', width: 100, formatter: fmtDash },
            { prop: 'voltage', label: '电压(V)', width: 100, formatter: fmtDash },
            { prop: 'power', label: '功率(kW)', width: 100, formatter: fmtDash },
            { prop: 'status', label: '状态', width: 100, formatter: mkEnumFormatter(MAP_DEVICE_STATUS) }
          ]
        },
        {
          name: 'deviceParam',
          label: '设备参数',
          api: listDeviceParamByDeviceId,
          columns: [
            { prop: 'paramId', label: '参数ID', width: 90 },
            { prop: 'parameterName', label: '参数名称', minWidth: 130 },
            { prop: 'parameterValue', label: '参数值', width: 100, formatter: fmtDash },
            { prop: 'unit', label: '单位', width: 72, formatter: fmtDash },
            { prop: 'defaultValue', label: '默认值', width: 100, formatter: fmtDash },
            { prop: 'minValue', label: '最小值', width: 100, formatter: fmtDash },
            { prop: 'maxValue', label: '最大值', width: 100, formatter: fmtDash },
            { prop: 'criticalThreshold', label: '临界阈值', width: 110, formatter: fmtDash },
            { prop: 'warningThreshold', label: '警告阈值', width: 110, formatter: fmtDash },
            { prop: 'lastUpdated', label: '最后更新', minWidth: 160, formatter: fmtDash }
          ]
        },
        {
          name: 'deviceStat',
          label: '统计数据',
          api: listDeviceStatByDeviceId,
          columns: [
            { prop: 'statId', label: '统计ID', width: 90 },
            { prop: 'statDate', label: '统计日期', minWidth: 160 },
            { prop: 'totalRuntimeHours', label: '总运行时间(小时)', width: 140, formatter: fmtDash },
            { prop: 'totalFaultCount', label: '总故障次数', width: 100, formatter: fmtDash },
            { prop: 'totalMaintenanceCount', label: '总维护次数', width: 110, formatter: fmtDash },
            { prop: 'averageTemperature', label: '平均温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'maximumTemperature', label: '最高温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'minimumTemperature', label: '最低温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'uptimePercentage', label: '运行率(%)', width: 110, formatter: fmtDash },
            { prop: 'faultRatePerHour', label: '故障率(/小时)', width: 120, formatter: fmtDash }
          ]
        },
        {
          name: 'maintenanceRecord',
          label: '维护记录',
          api: listMaintenanceRecordByDeviceId,
          columns: [
            { prop: 'recordId', label: '记录ID', width: 90 },
            { prop: 'maintenanceDate', label: '维护日期', minWidth: 160 },
            { prop: 'maintenanceType', label: '维护类型', width: 100, formatter: mkEnumFormatter(MAP_MAINT_TYPE) },
            { prop: 'performedBy', label: '执行人员', minWidth: 100, formatter: fmtDash },
            { prop: 'maintenanceCost', label: '维护费用', width: 110, formatter: fmtDash },
            { prop: 'description', label: '维护描述', minWidth: 160, formatter: fmtDash },
            { prop: 'nextMaintenanceDate', label: '下次维护', minWidth: 160, formatter: fmtDash },
            { prop: 'status', label: '记录状态', width: 100, formatter: mkEnumFormatter(MAP_MAINT_STATUS) }
          ]
        },
        {
          name: 'alertRecord',
          label: '告警记录',
          api: listAlertRecordByDeviceId,
          columns: [
            { prop: 'alertId', label: '告警ID', width: 90 },
            { prop: 'triggeredTime', label: '告警时间', minWidth: 168 },
            { prop: 'alertLevel', label: '告警级别', width: 100, formatter: fmtDash },
            { prop: 'alertType', label: '告警类型', minWidth: 130, formatter: fmtDash },
            { prop: 'alertMessage', label: '告警信息', minWidth: 200, formatter: fmtDash },
            { prop: 'status', label: '告警状态', width: 100, formatter: mkEnumFormatter(MAP_ALERT_STATUS) },
            { prop: 'resolvedTime', label: '解决时间', minWidth: 168, formatter: fmtDash }
          ]
        },
        {
          name: 'environmentData',
          label: '环境数据',
          api: listEnvironmentDataByDeviceId,
          columns: [
            { prop: 'envId', label: '环境ID', width: 90 },
            { prop: 'timestamp', label: '采集时间', minWidth: 168 },
            { prop: 'ambientTemperature', label: '环境温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'deviceTemperature', label: '设备温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'humidity', label: '湿度(%)', width: 100, formatter: fmtDash },
            { prop: 'dewPoint', label: '露点(℃)', width: 100, formatter: fmtDash },
            { prop: 'vibrationX', label: '振动X(mm/s)', width: 120, formatter: fmtDash },
            { prop: 'vibrationY', label: '振动Y(mm/s)', width: 120, formatter: fmtDash },
            { prop: 'environmentGrade', label: '环境等级', width: 100, formatter: mkEnumFormatter(MAP_GRADE_4) }
          ]
        },
        {
          name: 'economicData',
          label: '经济数据',
          api: listEconomicDataByDeviceId,
          columns: [
            { prop: 'economicId', label: '经济ID', width: 90 },
            { prop: 'timestamp', label: '记录时间', minWidth: 168 },
            { prop: 'maintenanceCost', label: '维护成本', width: 110, formatter: fmtDash },
            { prop: 'energyConsumption', label: '能耗', width: 110, formatter: fmtDash },
            { prop: 'laborCost', label: '人工成本', width: 110, formatter: fmtDash },
            { prop: 'partsCost', label: '配件成本', width: 110, formatter: fmtDash },
            { prop: 'downtimeCost', label: '停机损失', width: 110, formatter: fmtDash },
            { prop: 'actualSpending', label: '实际支出', width: 110, formatter: fmtDash },
            { prop: 'roi', label: 'ROI', width: 90, formatter: fmtDash }
          ]
        },
        {
          name: 'electricalData',
          label: '电气数据',
          api: listElectricalDataByDeviceId,
          columns: [
            { prop: 'electricalId', label: '电气ID', width: 90 },
            { prop: 'timestamp', label: '采集时间', minWidth: 168 },
            { prop: 'voltageL1', label: 'L1电压', width: 100, formatter: fmtDash },
            { prop: 'voltageL2', label: 'L2电压', width: 100, formatter: fmtDash },
            { prop: 'voltageL3', label: 'L3电压', width: 100, formatter: fmtDash },
            { prop: 'currentL1', label: 'L1电流', width: 100, formatter: fmtDash },
            { prop: 'currentL2', label: 'L2电流', width: 100, formatter: fmtDash },
            { prop: 'currentL3', label: 'L3电流', width: 100, formatter: fmtDash },
            { prop: 'activePower', label: '有功功率(kW)', width: 120, formatter: fmtDash },
            { prop: 'frequency', label: '频率(Hz)', width: 100, formatter: fmtDash },
            { prop: 'powerFactor', label: '功率因数', width: 100, formatter: fmtDash },
            { prop: 'electricalGrade', label: '电气等级', width: 100, formatter: mkEnumFormatter(MAP_GRADE_4) }
          ]
        },
        {
          name: 'technologyData',
          label: '技术数据',
          api: listTechnologyDataByDeviceId,
          columns: [
            { prop: 'techId', label: '技术ID', width: 90 },
            { prop: 'timestamp', label: '更新时间', minWidth: 168 },
            { prop: 'technologyLevel', label: '技术等级', width: 100, formatter: mkEnumFormatter(MAP_TECH_LEVEL) },
            { prop: 'softwareVersion', label: '软件版本', minWidth: 110, formatter: fmtDash },
            { prop: 'firmwareVersion', label: '固件版本', minWidth: 110, formatter: fmtDash },
            { prop: 'digitalizationLevel', label: '数字化等级', width: 110, formatter: fmtDash },
            { prop: 'technologyMaturity', label: '技术成熟度', width: 110, formatter: fmtDash },
            { prop: 'certificationStatus', label: '认证状态', width: 100, formatter: mkEnumFormatter(MAP_CERT) },
            { prop: 'obsolescenceRisk', label: '淘汰风险', width: 100, formatter: fmtDash }
          ]
        },
        {
          name: 'mechanicalData',
          label: '机械数据',
          api: listMechanicalDataByDeviceId,
          columns: [
            { prop: 'mechanicalId', label: '机械ID', width: 90 },
            { prop: 'timestamp', label: '采集时间', minWidth: 168 },
            { prop: 'vibrationVelocity', label: '振动速度(mm/s)', width: 130, formatter: fmtDash },
            { prop: 'vibrationAmplitude', label: '振动振幅(mm)', width: 120, formatter: fmtDash },
            { prop: 'materialTemperature', label: '材料温度(℃)', width: 120, formatter: fmtDash },
            { prop: 'loadWeight', label: '载荷(kg)', width: 100, formatter: fmtDash },
            { prop: 'fatigueCycles', label: '疲劳循环', width: 100, formatter: fmtDash },
            { prop: 'mechanicalGrade', label: '机械等级', width: 100, formatter: mkEnumFormatter(MAP_GRADE_4) }
          ]
        },
        {
          name: 'operationalData',
          label: '操作数据',
          api: listOperationalDataByDeviceId,
          columns: [
            { prop: 'operationalId', label: '操作ID', width: 90 },
            { prop: 'timestamp', label: '操作时间', minWidth: 168 },
            { prop: 'operationType', label: '操作类型', width: 100, formatter: mkEnumFormatter(MAP_OPERATION_TYPE) },
            { prop: 'operationDuration', label: '时长(秒)', width: 100, formatter: fmtDash },
            { prop: 'operationResult', label: '操作结果', width: 100, formatter: mkEnumFormatter(MAP_OPERATION_RESULT) },
            { prop: 'operatorName', label: '操作员', minWidth: 100, formatter: fmtDash },
            { prop: 'operationNotes', label: '操作备注', minWidth: 160, formatter: fmtDash }
          ]
        },
        {
          name: 'sensor',
          label: '传感器',
          api: listSensorByDeviceId,
          columns: [
            { prop: 'sensorId', label: '传感器ID', width: 100 },
            { prop: 'sensorType', label: '传感器类型', minWidth: 120, formatter: fmtDash },
            { prop: 'sensorName', label: '传感器名称', minWidth: 120, formatter: fmtDash },
            { prop: 'location', label: '安装位置', minWidth: 120, formatter: fmtDash },
            { prop: 'unit', label: '单位', width: 72, formatter: fmtDash },
            { prop: 'status', label: '状态', width: 90, formatter: mkEnumFormatter(MAP_SENSOR_STATUS) },
            { prop: 'calibrationTime', label: '校准时间', minWidth: 160, formatter: fmtDash },
            { prop: 'nextCalibrationTime', label: '下次校准', minWidth: 160, formatter: fmtDash }
          ]
        },
        {
          name: 'climateData',
          label: '气候数据',
          api: listClimateDataByDeviceId,
          columns: [
            { prop: 'climateId', label: '气候ID', width: 90 },
            { prop: 'timestamp', label: '采集时间', minWidth: 168 },
            { prop: 'season', label: '季节(库)', width: 80, formatter: mkEnumFormatter(MAP_SEASON) },
            { prop: 'weatherCondition', label: '天气状况', minWidth: 100, formatter: fmtDash },
            { prop: 'precipitation', label: '降水量(mm)', width: 110, formatter: fmtDash },
            { prop: 'windSpeed', label: '风速(m/s)', width: 100, formatter: fmtDash },
            { prop: 'windDirection', label: '风向', minWidth: 90, formatter: fmtDash },
            { prop: 'extremeWeather', label: '极端天气', width: 100, formatter: fmtDash },
            { prop: 'weatherDuration', label: '天气持续(h)', width: 110, formatter: fmtDash },
            { prop: 'temperatureExtreme', label: '极端温度', width: 100, formatter: fmtDash },
            { prop: 'naturalDisasters', label: '自然灾害', width: 100, formatter: fmtDash },
            { prop: 'disasterIntensity', label: '灾害强度', width: 100, formatter: fmtDash },
            { prop: 'disasterDuration', label: '灾害持续(h)', width: 110, formatter: fmtDash },
            { prop: 'airQualityIndex', label: '空气质量指数', width: 120, formatter: fmtDash },
            { prop: 'pollutionLevel', label: '污染等级', width: 110, formatter: mkEnumFormatter(MAP_POLLUTION) },
            { prop: 'uvIndex', label: '紫外线指数', width: 110, formatter: fmtDash }
          ]
        },
        {
          name: 'faultRecord',
          label: '故障记录',
          api: listFaultRecordByDeviceId,
          columns: [
            { prop: 'faultId', label: '故障ID', width: 90 },
            { prop: 'detectedTime', label: '发现时间', minWidth: 168, formatter: fmtDash },
            { prop: 'faultCode', label: '故障代码', minWidth: 100, formatter: fmtDash },
            { prop: 'faultLevel', label: '故障等级', width: 100, formatter: fmtDash },
            { prop: 'faultDescription', label: '故障描述', minWidth: 180, formatter: fmtDash },
            { prop: 'status', label: '处理状态', width: 100, formatter: mkEnumFormatter(MAP_FAULT_STATUS) },
            { prop: 'resolvedTime', label: '解决时间', minWidth: 168, formatter: fmtDash },
            { prop: 'repairCost', label: '修复成本', width: 100, formatter: fmtDash }
          ]
        },
        {
          name: 'prediction',
          label: '预测结果',
          api: listPredictionByDeviceId,
          columns: [
            { prop: 'predictionId', label: '预测ID', width: 90 },
            { prop: 'predictionTime', label: '预测时间', minWidth: 168, formatter: fmtDash },
            { prop: 'predictedStatus', label: '预测状态', width: 100, formatter: mkEnumFormatter(MAP_PREDICTED_STATUS) },
            { prop: 'predictionConfidence', label: '置信度', width: 100, formatter: fmtDash },
            { prop: 'riskLevel', label: '风险', width: 80, formatter: mkEnumFormatter(MAP_RISK_LEVEL) },
            { prop: 'expectedFailureTime', label: '预计故障时间', minWidth: 168, formatter: fmtDash },
            { prop: 'preventiveCost', label: '预防成本', width: 100, formatter: fmtDash },
            { prop: 'actionTaken', label: '行动', width: 90, formatter: mkEnumFormatter(MAP_ACTION_TAKEN) },
            { prop: 'recommendedAction', label: '建议措施', minWidth: 160, formatter: fmtDash },
            { prop: 'notes', label: '备注(notes)', minWidth: 120, formatter: fmtDash }
          ]
        },
        {
          name: 'deviceRule',
          label: '设备规则',
          api: listDeviceRuleByDeviceId,
          columns: [
            { prop: 'ruleId', label: '规则ID', width: 90 },
            { prop: 'ruleName', label: '规则名称', minWidth: 140, formatter: fmtDash },
            { prop: 'parameterName', label: '参数名称', minWidth: 120, formatter: fmtDash },
            { prop: 'conditionType', label: '条件类型', width: 100, formatter: mkEnumFormatter(MAP_RULE_COND) },
            { prop: 'thresholdValue', label: '阈值', width: 100, formatter: fmtDash },
            { prop: 'thresholdUnit', label: '阈值单位', width: 100, formatter: fmtDash },
            { prop: 'alertLevel', label: '告警等级', width: 100, formatter: mkEnumFormatter(MAP_RULE_ALERT) },
            { prop: 'enabled', label: '启用', width: 80, formatter: mkEnumFormatter(MAP_ENABLED) },
            { prop: 'notificationChannels', label: '通知渠道', minWidth: 140, formatter: fmtDash }
          ]
        }
      ].map(tab => ({ ...tab, data: [], page: 1, total: 0, loading: false, failed: false, retryPage: 1 }))
    },
    handleTabClick(tab) {
      this.loadTab(this.dataTabs.find(item => item.name === tab.name))
    },
    changeDetailPage(tab, page) {
      if (tab.loading || tab.page === page) return
      if (tab.remote) this.loadTab(tab, page)
      else tab.page = page
    },
    async loadTab(tab, page = tab && tab.page) {
      if (!this.selectedDevice || !tab || tab.loading) return
      const device = this.selectedDevice
      tab.loading = true
      tab.failed = false
      tab.retryPage = page
      try {
        const result = await this.fetchPage(tab, device, page)
        if (this.selectedDevice === device && this.dataTabs.includes(tab)) {
          Object.assign(tab, result)
        }
      } catch {
        tab.failed = true
      } finally {
        tab.loading = false
      }
    },
    async fetchPage(tab, device, page) {
      const response = tab.remote ? await tab.api(device.deviceId, page) : await tab.api(device.deviceId)
      const rows = response && response.code === 200 ? (response.data ?? response.rows) : response
      if (!Array.isArray(rows)) throw new Error('分项数据格式异常')
      const total = tab.remote && Number.isSafeInteger(response.total) ? response.total : rows.length
      const last = Math.max(1, Math.ceil(total / this.detailPageSize))
      if (tab.remote && page > last && total > 0 && this.dataTabs.includes(tab)) {
        tab.retryPage = last
        return this.fetchPage(tab, device, last)
      }
      return { data: rows, total, page: Math.min(page, last) }
    },
    handleClose() {
      this.dialogVisible = false
      this.selectedDevice = null
      this.dataTabs = []
      this.activeTab = 'deviceStatus'
    },
    getStatusTagType(status) {
      if (status === 1) return 'success'
      if (status === 2) return 'info'
      if (status === 3) return 'warning'
      if (status === 4) return 'danger'
      return ''
    },
    /** 该设备在多少类业务表中已有至少一条记录 */
    deviceActiveDataTypeCount(device) {
      const tc = device.tableCounts || {}
      return Object.keys(tc).filter(k => (tc[k] || 0) > 0).length
    }
  }
}
</script>

<style lang="scss" scoped>
@import "~@/assets/styles/variables.scss";

.dashboard-container {
  padding: 20px;
  background: transparent;
  min-height: calc(100vh - 94px);
  position: relative;
  overflow: hidden;
  animation: none;

  &::before {
    content: '';
    position: absolute;
    width: min(520px, 100%);
    height: 520px;
    right: 0;
    top: -180px;
    pointer-events: none;
    background: radial-gradient(circle at center, rgba(233, 130, 53, 0.1) 0%, rgba(233, 130, 53, 0.035) 38%, rgba(233, 130, 53, 0) 72%);
    filter: blur(4px);
    animation: none;
  }
}

.board-link { margin: 0 12px 0 auto; color: #a04413; font-size: 14px; font-weight: 600; }
.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;

  .dashboard-title {
    margin: 0;
    color: $text-primary;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.035em;
    animation: none;
  }
}

.overview-meta, .list-summary {
  color: $text-secondary;
  font-size: 13px;
}

.overview-meta { margin-top: 6px; }
.list-summary, .tab-heading { display: flex; align-items: center; gap: 12px; }
.tab-heading { justify-content: space-between; }
.tab-heading .el-select { width: 142px; max-width: 55%; }
.dashboard-error, .tab-error {
  padding: 10px 14px;
  margin-bottom: 12px;
  background: #fff3eb;
  color: #913f22;
}

.stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.stat-card {
  --state: #31795f;
  position: relative;
  padding: 14px 18px;
  border: 1px solid #e9e4dc;
  border-left: 3px solid var(--state);
  border-radius: 8px;
  background: #fff;
  text-align: left;
  cursor: pointer;

  &--stopped { --state: #64748b; }
  &--maintenance { --state: #b16a12; }
  &--scrapped { --state: #b84b40; }

  &:hover, &[aria-pressed="true"] { border-color: var(--state); }
  &[aria-pressed="true"] {
    outline: 2px solid var(--state);
    outline-offset: -2px;
    background: #fffdf9;
  }

  i {
    position: absolute;
    top: 50%;
    right: 16px;
    transform: translateY(-50%);
    color: var(--state);
    font-size: 22px;
  }

  .stat-value { display: block; color: $text-primary; font-size: 24px; margin-top: 5px; }
  .stat-label { font-size: 13px; color: $text-secondary; }
}

.stat-card:focus-visible, .device-card:focus-visible {
  outline: 2px solid $accent-color;
  outline-offset: -3px;
}

@media (max-width: 768px) {
  .dashboard-container { padding: 12px !important; }
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .stat-card { padding: 10px 12px; }
  .pagination-container { overflow-x: auto; }
  .device-detail-dialog ::v-deep .el-dialog { width: 96% !important; }
  .device-detail-dialog ::v-deep .el-dialog .el-dialog__body { padding: 8px; max-height: 78vh; }
  .device-detail-dialog ::v-deep .el-dialog .el-card__body { padding: 10px; }
  .dashboard-container .device-list-card .card-header .device-search-input { width: 100%; }
  .device-detail-content .detail-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .device-detail-content .detail-fields .info-item { margin: 0; padding: 8px; }
  .device-detail-content .detail-fields .info-item:last-child { grid-column: 1 / -1; }
  .dashboard-container .pagination-container ::v-deep .el-pagination {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    row-gap: 8px;
  }
}

.device-list-card {
  background: #fff;
  border: 1px solid #e9e4dc;
  border-radius: 0;
  box-shadow: 0 7px 22px rgba(35, 31, 26, 0.045);
  animation: none;
  
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;

    .card-title {
      font-size: 15px;
      font-weight: 600;
      color: $text-primary;
    }

    .device-search-input {
      width: 260px;
      max-width: 100%;
    }
    
    ::v-deep .device-search-input {
      .el-input__inner {
        background: #fff;
        border-color: #e3ddd4;
        color: #252b2f;
        
        &::placeholder {
          color: #a0a4a6;
        }
      }
      
      .el-input__prefix {
        .el-input__icon {
          color: #e98235;
        }
      }
    }
  }
  
      .device-list-container {
        min-height: 280px;
        
        .loading-data,
        .empty-data {
          text-align: center;
          padding: 48px 16px;
          color: $text-secondary;
          font-size: 14px;

          i {
            font-size: 28px;
            display: block;
            margin-bottom: 8px;
            color: $text-disabled;
          }
        }
        
        .device-type-collapse {
          border: none;

          ::v-deep .el-collapse-item {
            margin-bottom: 10px;
            border: 1px solid $border-color;
            border-radius: 7px;
            overflow: hidden;
            background: $primary-bg;
          }

          ::v-deep .el-collapse-item__header {
            height: 44px;
            line-height: 44px;
            padding: 0 14px;
            background: $primary-bg;
            color: $text-primary;
            font-weight: 500;
            font-size: 14px;
            border-bottom: 1px solid transparent;
          }

          ::v-deep .el-collapse-item__header.is-active {
            border-bottom-color: $border-color;
          }

          ::v-deep .el-collapse-item__wrap {
            background: $secondary-bg;
            border-bottom: none;
          }

          ::v-deep .el-collapse-item__content {
            padding: 10px 12px 12px;
          }

          ::v-deep .el-collapse-item__arrow {
            color: $text-secondary;
          }
        }

        .collapse-title-text {
          margin-right: 10px;
        }

        .collapse-title-count {
          font-size: 12px;
          color: $text-disabled;
          font-weight: 400;
        }

        .device-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          padding: 0;
        }
    
    .device-card {
      background: linear-gradient(145deg, #fff 0%, #fcfbf9 100%);
      padding: 10px 12px;
      cursor: pointer;
      border: 1px solid #e9e4dc;
      border-left: 3px solid $accent-color;
      transition: background-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1), transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
      box-shadow: 0 5px 16px rgba(35, 31, 26, 0.04);
      border-radius: 8px;
      animation: none;

      &:hover {
        background: #fffdfb;
        border-color: #e6c4a4;
        box-shadow: 0 12px 26px rgba(35, 31, 26, 0.08);
        transform: translateY(-2px);
      }

      &.status-normal {
        border-left-color: $green;
      }
      
      &.status-stopped {
        border-left-color: #909399;
      }
      
      &.status-maintenance {
        border-left-color: $yellow;
      }
      
      &.status-scrapped {
        border-left-color: $red;
      }
      
        .device-card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        padding-bottom: 8px;
        border-bottom: 1px solid $border-color;
        
        .device-name {
          font-size: 14px;
          font-weight: 600;
          color: $text-primary;
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          letter-spacing: 0.01em;
        }
      }
      
      .device-card-body {
        margin-bottom: 8px;
        
        .device-info-row {
          display: flex;
          margin-bottom: 6px;
          font-size: 12px;
          
          .info-label {
            color: $text-secondary;
            width: 36px;
            flex-shrink: 0;
            font-size: 12px;
          }

          .info-value {
            color: $text-primary;
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 12px;

            &.highlight-count {
              color: $accent-color;
              font-weight: 600;
            }
          }

          &.device-info-row--foot {
            margin-top: 6px;
            padding-top: 8px;
            border-top: 1px solid $border-color;
            align-items: center;
            gap: 8px;

            .info-label {
              width: 36px;
            }

            .device-data-summary {
              flex: 1;
              min-width: 0;
              display: flex;
              align-items: center;
              flex-wrap: wrap;
              gap: 2px 6px;
              font-size: 12px;
              color: $text-primary;
            }

            .summary-total {
              display: inline-flex;
              align-items: baseline;
            }

            .summary-unit {
              margin-left: 2px;
              font-size: 11px;
              color: $text-secondary;
              font-weight: 400;
            }

            .summary-sep {
              color: $text-disabled;
              margin: 0 2px;
              user-select: none;
            }

            .summary-dim {
              font-size: 11px;
              color: $text-secondary;
              cursor: help;
              border-bottom: 1px dashed rgba(102, 109, 115, 0.35);
              line-height: 1.3;
            }
          }
        }
      }
      
      .device-card-footer {
        padding-top: 15px;
        border-top: 1px solid $border-color;
        
        .data-count {
          display: flex;
          align-items: center;
          margin-bottom: 10px;
          color: $text-secondary;
          font-size: 14px;
          
          i {
            margin-right: 5px;
            color: $accent-color;
          }
          
          strong {
            color: $accent-color;
            font-size: 16px;
            margin-left: 5px;
          }
        }
        
        .data-categories {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          
          .no-data-tip {
            font-size: 12px;
            color: $text-disabled;
            font-style: italic;
          }
        }
      }
    }
  }
  
  @media (max-width: 1200px) {
    .device-list-container {
      .device-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  }
  
  @media (max-width: 992px) {
    .device-list-container {
      .device-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  }
  
  @media (max-width: 768px) {
    .device-list-container {
      .device-grid {
        grid-template-columns: 1fr;
      }
    }
  }
  
  .pagination-container {
    margin-top: 20px;
    text-align: right;
    padding-top: 20px;
    border-top: 1px solid $border-color;
    
    ::v-deep .el-pagination {
      .el-pagination__total,
      .el-pagination__jump,
      .btn-prev,
      .btn-next,
      .el-pager li {
        color: $text-secondary;
      }
      
      .el-pager li.active {
        color: $accent-color;
      }
      
      .el-select .el-input__inner {
        background: #fff;
        border-color: $border-color;
        color: $text-primary;
      }
    }
  }
}

.device-grid .device-card:nth-child(1) { animation-delay: 0s; }
.device-grid .device-card:nth-child(2) { animation-delay: 0s; }
.device-grid .device-card:nth-child(3) { animation-delay: 0s; }
.device-grid .device-card:nth-child(4) { animation-delay: 0s; }
.device-grid .device-card:nth-child(5) { animation-delay: 0s; }
.device-grid .device-card:nth-child(6) { animation-delay: 0s; }
.device-grid .device-card:nth-child(7) { animation-delay: 0s; }
.device-grid .device-card:nth-child(8) { animation-delay: 0s; }

.device-detail-content {
  padding: 10px 0;
  animation: none;
}

.detail-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
  gap: 10px;
  overflow-wrap: anywhere;
}

.device-info-card {
  margin-bottom: 20px;
  background: #fff;
  border: 1px solid #e9e4dc;
  border-radius: 0;
  animation: none;
  
  ::v-deep .el-card__body {
    background: #fff;
  }

  .card-header-title {
    font-size: 15px;
    font-weight: 600;
    color: $text-primary;
  }

  .info-item {
    padding: 10px 12px;
    margin-bottom: 10px;
    background: $primary-bg;
    border: 1px solid $border-color;
    border-radius: 2px;

    .info-label {
      font-size: 12px;
      color: $text-secondary;
      margin-bottom: 4px;
    }

    .info-value {
      font-size: 14px;
      color: $text-primary;
      font-weight: 500;

      &.highlight {
        color: $accent-color;
        font-size: 15px;
        font-weight: 600;
      }

      &.primary {
        color: $text-primary;
        font-size: 15px;
        font-weight: 600;
      }
    }
  }
}

.device-data-card {
  margin-top: 20px;
  background: #fff;
  border: 1px solid #e9e4dc;
  border-radius: 0;
  animation: none;
  
  ::v-deep .el-card__body {
    background: #fff;
    padding: 0;
  }
  
  .card-header-title {
    font-size: 15px;
    font-weight: 600;
    color: $text-primary;
  }

  .detail-pages {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 12px;
  }

  .tab-pane-inner {
    min-height: 260px;
    background: $secondary-bg;
    padding: 12px;
  }

  .empty-data-tip {
    text-align: center;
    padding: 40px 16px;
    color: $text-disabled;
    font-size: 13px;
    background: $primary-bg;
    border: 1px dashed $border-color;
  }
  
  ::v-deep .el-tabs--border-card {
    background: #fff;
    border: 1px solid $border-color;
    
    .el-tabs__header {
      background: #f7f5f1;
      border-bottom: 1px solid $border-color;
      margin: 0;
      padding: 0 20px;
      
      .el-tabs__item {
        color: $text-secondary;
        font-weight: 400;

        &.is-active {
          color: $accent-color;
          font-weight: 500;
        }
      }
    }
    
    .el-tabs__content {
      padding: 20px;
      background: #fff;
    }
  }
  
  ::v-deep .device-detail-table {
    background: #fff !important;
    
    th {
      background-color: #f7f5f1 !important;
      color: $text-primary !important;
      font-weight: 600 !important;
      border-color: $border-color !important;
    }
    
    td {
      background-color: #fff !important;
      color: $text-secondary !important;
      border-color: $border-color !important;
    }
    
    .el-table__row {
      background-color: #fff !important;

      &:hover td {
        background-color: #fff7ef !important;
      }
    }

    .el-table__row--striped {
      background-color: #fcfbf9 !important;

      td {
        background-color: #fcfbf9 !important;
      }

      &:hover td {
        background-color: #fff7ef !important;
      }
    }
  }
}

@keyframes dashboard-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes dashboard-title-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes section-rise-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes card-rise-in {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes card-breathe {
  0%, 100% {
    box-shadow: 0 7px 22px rgba(35, 31, 26, 0.045);
  }
  50% {
    box-shadow: 0 10px 26px rgba(35, 31, 26, 0.07);
  }
}

@keyframes device-card-float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-1.5px);
  }
}

@keyframes dashboard-aurora-drift {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 0.9;
  }
  50% {
    transform: translate3d(-36px, 22px, 0) scale(1.06);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dashboard-container,
  .dashboard-container::before,
  .dashboard-title,
  .stat-card,
  .device-list-card,
  .device-card,
  .device-detail-content,
  .device-info-card,
  .device-data-card {
    animation: none !important;
  }
}

::v-deep .el-card__header {
  background: #fff;
  border-bottom: 1px solid $border-color;
  
  .card-header {
    color: $text-primary;
  }
}

.device-detail-dialog ::v-deep {
  .el-dialog {
    overflow: hidden;
    background: transparent;
  }
  
  .el-dialog__header {
    background: #fff;
    padding: 14px 20px;
    border-bottom: 1px solid $border-color;

    .el-dialog__title {
      color: $text-primary;
      font-weight: 600;
      font-size: 16px;
    }
    
    .el-dialog__headerbtn {
      top: 20px;
      right: 20px;
      
      .el-dialog__close {
        color: $text-primary;
        font-size: 24px;
        font-weight: bold;
        
        &:hover {
          color: $accent-color;
        }
      }
    }
  }
  
  .el-dialog__body {
    padding: 16px 20px;
    background: #fff;
    max-height: 72vh;
    overflow-y: auto;
  }
  
  .el-card {
    border: 1px solid $border-color;
    background: #fff;
    
    .el-card__header {
      background: #fff;
      border-bottom: 1px solid $border-color;
      padding: 20px;
      color: $text-primary;
    }
    
    .el-card__body {
      padding: 20px;
      background: #fff;
      color: $text-primary;
    }
  }
}
</style>

<style lang="scss">
/* el-tooltip 挂载在 body，与 scoped 分离 */
.device-dim-tooltip {
  max-width: 340px;
  line-height: 1.6;
  font-size: 12px;
}

.device-dim-tooltip .dim-tooltip-body {
  text-align: left;
}
</style>
