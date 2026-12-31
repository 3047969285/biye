<template>
  <div class="guide">
    <button class="launch" aria-label="操作导览" aria-haspopup="dialog" @click="$refs.steps.showModal()">
      <i class="el-icon-video-play" /> 导览
    </button>
    <dialog ref="steps" aria-labelledby="guide-title" @click.self="$refs.steps.close()">
      <div class="routes">
        <header>
          <h2 id="guide-title">从哪里开始？</h2>
          <button aria-label="关闭导览" autofocus @click="$refs.steps.close()">×</button>
        </header>
        <button v-for="(item,i) in entries" :key="item.key" class="route" @click="choose(item.key)">
          <b>0{{ i+1 }}</b><span>{{ item.title }}</span><span>{{ item.steps }}</span><i class="el-icon-right" />
        </button>
      </div>
    </dialog>
  </div>
</template>
<script>
export default {
  props:{ monitor:Boolean, diagnose:Boolean },
  computed:{
    entries(){
      const routes=[
        {key:'map',title:'地图找站',steps:'选择省份 → 城市 → 变电站'},
        {key:'yard',title:'场站巡检',steps:'切换视角 → 巡检 → 点击设备'},
        {key:'model',title:'设备拆解',steps:'拆解整机 → 选择零件 → 逐件查看'},
        {key:'alerts',title:'告警处置',steps:this.diagnose?'选择告警 → AI 研判 → 核对工单':'选择告警 → 定位设备'},
        {key:'report',title:'运维报表',steps:'选择设备 → 切换周期 → 查看报告'}
      ]
      return routes.filter(item=>this.monitor || item.key!=='alerts')
    }
  },
  methods:{
    choose(key){
      this.$refs.steps.close()
      this.$emit('choose',key)
    }
  }
}
</script>
<style scoped>
button {cursor:pointer;background:none;border:0;font:inherit;color:inherit}
.launch {display:flex;align-items:center;gap:.42em;padding:.53em .8em;color:#81fff3;border:1px solid #4ce7ee80;background:#007c982e;border-radius:6px;white-space:nowrap}
.launch:hover,.route:hover,.route:focus-visible {background:#0c4566;color:white}
.launch i {font-size:1.26em}
dialog {padding:0;color:#f4fbff;background:linear-gradient(120deg,#0a2d49,#041425 70%);border:1px solid #55e8f690;border-radius:15px;width:min(800px,94vw);box-shadow:0 20px 100px #001020aa}
dialog::backdrop {background:#000913b8}
.routes {padding:clamp(16px,2.2vw,42px)}
header,.route {display:flex;align-items:center;gap:1em}
header {justify-content:space-between;margin-bottom:1em}
h2 {font-size:clamp(24px,2vw,36px);margin:0}
header button {font-size:32px;color:#9cdce5}
.route {width:100%;padding:1.05em .45em;border-top:1px solid #9dd5ff30;font-size:clamp(17px,1.35vw,24px);text-align:left}
.route b,.route i {color:#68ffea}
.route b {font:500 .83em monospace}
.route span+span {font-size:.85em;color:#bbd4ea;margin-left:auto}
@media(max-width:650px){
  .route {display:grid;grid-template-columns:auto 1fr auto;gap:6px 12px;padding:12px 0}
  .route span+span {grid-area:2/2/3/4;margin:0}
  .launch {font-size:15px;padding:6px}
}
</style>
