<template>
  <section class="diagnosis" aria-label="设备诊断" aria-live="polite">
    <div v-if="loading"><i class="el-icon-loading" /> 正在核对设备记录</div>
    <div v-else-if="result.error">{{ result.error }}</div>
    <template v-else>
      <div class="summary">
        <strong>设备诊断 · {{ result.name }}（{{ deviceId }}）</strong>
        <el-button type="primary" plain size="small" :disabled="!!blocked || !draft"
                   @click="$emit('draft', draft)">生成诊断草稿</el-button>
      </div>
      <div class="sources">
        <details v-for="group in result.groups" :key="group.label">
          <summary :class="{ available: group.records.length }">
            <b>{{ group.label }}</b>　{{ group.note }}
          </summary>
          <div v-for="row in group.records" :key="row.ref" class="record">
            <b>{{ row.ref }} · {{ row.fact }}</b>
            <div>#{{ row.id }}　{{ row.time || '时间未提供' }}</div>
          </div>
        </details>
      </div>
      <div class="hint">
        {{ draft ? blocked : '缺少可核实的记录，暂不能生成草稿。' }}
        展开可核对各列表前 5 条。草稿仅含统计、记录代号、等级或类型和状态，编辑后手动发送。AI 分析仅供参考。
      </div>
    </template>
  </section>
</template>

<script>
import { getDevice } from '@/api/equipment/device'
import { listAlertRecord } from '@/api/equipment/alertRecord'
import { listFaultRecord } from '@/api/equipment/faultRecord'
import { listMaintenanceRecord } from '@/api/equipment/maintenanceRecord'
import { checkPermi } from '@/utils/permission'
import { loadDiagnosis, makeDraft } from './diagnosis'

const api = {
  getDevice,
  alertRecord: listAlertRecord,
  faultRecord: listFaultRecord,
  maintenanceRecord: listMaintenanceRecord
}

export default {
  name: 'DeviceDiagnosis',
  props: {
    deviceId: { required: true },
    blocked: String
  },
  data() {
    return { loading: true, result: {}, revision: 0 }
  },
  computed: {
    draft() {
      return makeDraft(this.result.groups || [])
    }
  },
  async mounted() {
    const revision = ++this.revision
    const current = () => revision === this.revision
    const result = await loadDiagnosis(this.deviceId, api, key => checkPermi([key]), current)
    if (!current()) return
    this.result = result
    this.loading = false
  },
  beforeDestroy() {
    this.revision++
  }
}
</script>

<style scoped>
.diagnosis {
  margin-bottom: 16px;
  padding: 16px 20px;
  border: 1px solid #ccdfe9;
  border-radius: 8px;
  color: #23435b;
  background: #fff;
  overflow-wrap: anywhere;
}
.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sources {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  margin: 12px 0;
  gap: 8px;
}
details {
  background: #f3f7fa;
  padding: 10px;
  border-radius: 4px;
}
summary { cursor: pointer; }
.available { color: #046762; }
.record { border-top: 1px solid #dbe6ed; margin-top: 8px; padding-top: 8px; }
.hint, .record { color: #466078; font-size: 13px; line-height: 1.6; }
</style>
