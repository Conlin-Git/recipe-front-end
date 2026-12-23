<script setup lang="ts">
/** 五星评分：不给 readonly 时可点可用方向键。 */
import { Star } from 'lucide-vue-next'

withDefaults(defineProps<{ readonly?: boolean; size?: number }>(), { size: 16 })
const model = defineModel<number>({ required: true })
const WORDS = ['', '翻车了', '还能吃', '不错', '很好吃', '绝了']
</script>

<template>
  <span v-if="readonly" class="stars" role="img" :aria-label="`${model} 星`"><Star v-for="n in 5" :key="n" :size="size" :class="{ on: n <= Math.round(model) }" /></span>
  <div v-else class="stars pick" role="radiogroup" aria-label="评分"><button v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="model === n" :aria-label="`${n} 星，${WORDS[n]}`" :tabindex="model === n || (!model && n === 1) ? 0 : -1" @click="model = n" @keydown.right.prevent="model = Math.min(5, model + 1)" @keydown.left.prevent="model = Math.max(1, model - 1)"><Star :size="size" :class="{ on: n <= model }" /></button><em>{{ WORDS[model] }}</em></div>
</template>

<style scoped>
.stars { display: inline-flex; align-items: center; gap: 2px; color: var(--border-strong); }
.on { color: #f5a524; fill: #f5a524; }
.pick { gap: 0; } .pick button { display: grid; place-items: center; width: 42px; height: 42px; border: 0; background: none; color: inherit; transition: transform .28s var(--ease-spring); } .pick button:active { transform: scale(.85); }
em { margin-left: 10px; color: var(--text); font-size: 14px; font-style: normal; }
</style>
