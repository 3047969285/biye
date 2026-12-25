<template>
  <div class="circuit">
    <button v-for="[key, name] in route" :key="key" @click="$emit('visit', key)">{{ name }}</button>
  </div>
</template>
<script>
export default {
  data: () => ({
    route: [
      ['tower', '进线'],
      ['disconnect', '隔离开关'],
      ['breaker', '断路器'],
      ['transformer', '主变'],
      ['cabinet', '配电']
    ]
  })
}
</script>
<style scoped>
.circuit {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px 25px;
}
button {
  position: relative;
  background: #0f3659;
  border: 1px solid #398393;
  padding: 7px 10px;
  color: #b6fbed;
  border-radius: 6px;
  cursor: pointer;
}
button:not(:last-child):after {
  content: '→';
  position: absolute;
  left: 100%;
  width: 25px;
  animation: flow 1.6s infinite;
  color: #56ffda;
}
@keyframes flow {
  from {
    transform: translateX(-3px);
    opacity: 0.4;
  }
  to {
    transform: translateX(3px);
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  button:after {
    animation: none !important;
  }
}
</style>
