<template>
  <div class="orbit" aria-hidden="true">
    <svg viewBox="0 0 800 800" fill="none" stroke="currentColor">
      <circle cx="400" cy="400" r="387" opacity=".32" />
      <circle cx="400" cy="400" r="379" stroke-dasharray="1 5" stroke-width="6" opacity=".62" />
      <circle cx="400" cy="400" r="360" opacity=".45" />
      <circle cx="400" cy="400" r="328" stroke-dasharray="4 12" opacity=".48" />
      <circle cx="400" cy="400" r="306" opacity=".29" />
      <g class="drift">
        <path d="M30 400a370 370 0 0 1 370-370" stroke="#36eaff" stroke-width="9" opacity=".15"/>
        <path d="M30 400a370 370 0 0 1 370-370" stroke="#64faff" stroke-width="2.5" />
        <circle cx="400" cy="30" r="7" fill="#e0ffff" />
        <circle cx="400" cy="30" r="16" fill="#27f5ff" opacity=".31" />
        <circle cx="400" cy="400" r="369" stroke-dasharray="138 42 12 15 12 942" stroke-width="3" />
        <circle cx="400" cy="400" r="354" stroke-dasharray="410 146 51 506" stroke-width="8" opacity=".34" />
        <circle cx="400" cy="400" r="349" stroke-dasharray="75 820 200 400" stroke-width="2" stroke="#adffff" />
      </g>
      <g class="reverse">
        <circle cx="400" cy="400" r="389" stroke-dasharray="8 648 37 534" stroke-width="4" />
        <circle cx="400" cy="400" r="315" stroke-dasharray="130 36 148 676" opacity=".68" />
      </g>
      <path v-for="i in 24" :key="i" :transform="'rotate('+ i*15 +' 400 400)'"
            d="M400 9v22m0 12v8" opacity=".95" stroke-width="2" />
      <path d="M10 400h42m696 0h42M400 0v40m0 720v40" stroke="#b3ffff" stroke-width="3"/>
    </svg>
  </div>
</template>
<style scoped>
.orbit {
  position:absolute; pointer-events:none; color:#45dfff;
  background:radial-gradient(circle,transparent 49%,#1196ff13 54%,#009fff25 62%,transparent 69%);
  border-radius:50%;
}
svg { display:block; width:100%; height:100%; }
.drift, .reverse { transform-origin:center; }
@media(prefers-reduced-motion:no-preference) {
  .drift { animation: orbit 70s linear infinite; }
  .reverse { animation: orbit 90s linear infinite reverse; }
}
@keyframes orbit { to { transform:rotate(360deg); } }
</style>
