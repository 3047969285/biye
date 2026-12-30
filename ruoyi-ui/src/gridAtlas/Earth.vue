<template>
  <button class="earth" aria-label="跳过地球开场" @click="close">
    <span><canvas ref="sky" /><Orbit /></span>
    <strong>智能电网</strong>
    <i class="el-icon-d-arrow-right" />
  </button>
</template>
<script>
import Orbit from './Orbit'
export default {
  components: { Orbit },
  mounted() {
    this.deadline = setTimeout(this.close, 4200)
    window.addEventListener('keydown', this.close)
    import('./planet').then(({ orbit }) => {
      if (!this.dead) this.dispose = orbit(this.$refs.sky, this.close, () => this.$emit('approach'))
    }).catch(this.close)
  },
  beforeDestroy() {
    this.dead = true
    clearTimeout(this.deadline)
    window.removeEventListener('keydown', this.close)
    this.dispose?.()
  },
  methods: { close() { this.$emit('finish') } }
}
</script>
<style scoped>
.earth {
  position:fixed; inset:0; width:100%; height:100%; z-index:90; overflow:hidden;
  border:0; cursor:pointer; color:#c6f8ff;
  background:radial-gradient(ellipse at 50% 40%,#09558e,#00122a 48%,#000712);
}
button.earth:before {
  content:""; position:absolute; inset:0;
  background:radial-gradient(1px 1px at 34% 24%,#aeedff,transparent) 0 0/97px 143px,
    radial-gradient(1.3px 1.3px at 27% 20%,#84c1ff,transparent) 0 0/171px 109px,
    radial-gradient(1px 1px at 60% 66%,#3ebdff,transparent) 0 0/83px 71px;
}
span { position:absolute; width:min(94vw,94svh); aspect-ratio:1; left:50%; top:46%; transform:translate(-50%,-50%); }
canvas,.orbit { position:absolute; inset:0; width:100%; height:100%; }
.orbit { transform:rotate(-19deg) scale(1.36,.34); opacity:.73; }
strong { position:absolute; bottom:6%; left:0; width:100%; font-size:clamp(26px,4.5vh,64px); letter-spacing:.45em; text-indent:.45em; text-shadow:0 0 24px #20caff; }
i { position:absolute; bottom:6%; right:5%; font-size:26px; }
</style>
