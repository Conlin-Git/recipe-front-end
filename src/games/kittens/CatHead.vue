<script setup lang="ts">
/** 猫头部件：以 (0,0) 为中心、约 220 宽，画在外层 <svg> 里。毛色、眼神、嘴型可换，花纹与配饰走插槽。 */
withDefaults(defineProps<{
  fur: string
  /** 耳朵与阴影的深色 */
  shade: string
  inner?: string
  eyes?: 'round' | 'sleepy' | 'angry' | 'plead' | 'wide' | 'smug' | 'shut' | 'glow'
  mouth?: 'cat' | 'open' | 'flat' | 'grin' | 'tiny'
  iris?: string
  line?: string
  blush?: string | null
}>(), { inner: '#f4a6b4', eyes: 'round', mouth: 'cat', iris: '#211b16', line: '#211b16', blush: '#f08a9c66' })
</script>

<template>
  <g stroke-linecap="round" stroke-linejoin="round">
    <g :fill="fur" :stroke="line" stroke-width="7"><path d="M-94-22-86-112q3-13 15-6l54 38z" /><path d="M94-22 86-112q-3-13-15-6L17-80z" /></g>
    <g :fill="inner"><path d="M-79-48-75-94l33 23z" /><path d="M79-48 75-94 42-71z" /></g>
    <path d="M0-88C62-88 108-52 108 4c0 54-46 84-108 84S-108 58-108 4C-108-52-62-88 0-88Z" :fill="fur" :stroke="line" stroke-width="7" />
    <path d="M-100 22C-88 62-48 81 0 81s88-19 100-59c-4 38-42 62-100 62s-96-24-100-62Z" :fill="shade" opacity=".5" />
    <slot />
    <g v-if="blush" :fill="blush"><ellipse cx="-68" cy="34" rx="17" ry="10" /><ellipse cx="68" cy="34" rx="17" ry="10" /></g>
    <g v-if="eyes === 'round'"><g :fill="iris"><ellipse cx="-42" cy="4" rx="14" ry="18" /><ellipse cx="42" cy="4" rx="14" ry="18" /></g><g fill="#fffdf7"><circle cx="-37" cy="-3" r="5.500" /><circle cx="47" cy="-3" r="5.500" /><circle cx="-46" cy="11" r="2.600" /><circle cx="38" cy="11" r="2.600" /></g></g>
    <g v-else-if="eyes === 'plead'"><g :fill="iris"><ellipse cx="-44" cy="4" rx="24" ry="27" /><ellipse cx="44" cy="4" rx="24" ry="27" /></g><g fill="#fffdf7"><circle cx="-36" cy="-7" r="9" /><circle cx="52" cy="-7" r="9" /><circle cx="-53" cy="13" r="5" /><circle cx="35" cy="13" r="5" /></g><path d="M-74-34q18-14 38-8M74-34q-18-14-38-8" fill="none" :stroke="line" stroke-width="6" /></g>
    <g v-else-if="eyes === 'wide'"><g fill="#fffdf7" :stroke="line" stroke-width="5"><circle cx="-42" cy="0" r="25" /><circle cx="42" cy="0" r="25" /></g><g :fill="iris"><circle cx="-38" cy="2" r="10" /><circle cx="38" cy="2" r="10" /></g></g>
    <g v-else-if="eyes === 'glow'"><g :fill="iris" :stroke="line" stroke-width="5"><path d="M-74-6q30-34 56 6-28 30-56-6Z" /><path d="M74-6Q44-40 18 0q28 30 56-6Z" /></g><g :fill="line"><ellipse cx="-44" cy="-4" rx="5" ry="15" /><ellipse cx="44" cy="-4" rx="5" ry="15" /></g></g>
    <g v-else-if="eyes === 'angry'"><g fill="#fffdf7" :stroke="line" stroke-width="5"><path d="M-72-14-20 6q-4 20-26 20-26 0-26-40Z" /><path d="M72-14 20 6q4 20 26 20 26 0 26-40Z" /></g><g :fill="iris"><circle cx="-42" cy="8" r="9" /><circle cx="42" cy="8" r="9" /></g><path d="M-80-30-20-6M80-30 20-6" fill="none" :stroke="line" stroke-width="10" /></g>
    <g v-else-if="eyes === 'smug'" fill="none" :stroke="line" stroke-width="8"><path d="M-64-2h42M22-2h42" /><g :fill="iris" stroke="none"><path d="M-54 0h22q-1 15-11 15T-54 0ZM32 0h22q-1 15-11 15T32 0Z" /></g></g>
    <path v-else-if="eyes === 'sleepy'" d="M-64 0q21 17 42 0M22 0q21 17 42 0" fill="none" :stroke="line" stroke-width="8" />
    <path v-else d="M-62 12q20-26 40 0M22 12q20-26 40 0" fill="none" :stroke="line" stroke-width="8" />
    <path d="M-9 27q9-6 18 0-3 10-9 11-6-1-9-11Z" fill="#e0687f" :stroke="line" stroke-width="3.500" />
    <path v-if="mouth === 'cat'" d="M-20 47q10 11 20-7 10 18 20 7" fill="none" :stroke="line" stroke-width="6" />
    <path v-else-if="mouth === 'tiny'" d="M-9 50q9-8 18 0" fill="none" :stroke="line" stroke-width="6" />
    <path v-else-if="mouth === 'flat'" d="M-20 53h40" fill="none" :stroke="line" stroke-width="7" />
    <g v-else-if="mouth === 'open'"><path d="M-22 44q22 8 44 0-2 32-22 32t-22-32Z" fill="#8f2f2a" :stroke="line" stroke-width="6" /><path d="M-11 66q11-9 22 0-4 8-11 8t-11-8Z" fill="#f08a9c" /></g>
    <g v-else><path d="M-52 40q52 20 104 0-6 40-52 40T-52 40Z" fill="#fffdf7" :stroke="line" stroke-width="6" /><path d="M-32 48l2 24M-11 51v28M11 51v28M32 48l-2 24M-46 58q46 16 92 0" fill="none" :stroke="line" stroke-width="3.500" /></g>
    <path d="M-84 24-126 16M-84 38l-40 8M84 24l42-8M84 38l40 8" fill="none" :stroke="line" stroke-width="4" opacity=".75" />
  </g>
</template>
