<script setup lang="ts">
/** 空状态：由桌灵方糖出面，告诉你怎么回事、接下来能做什么。mood 选表情，wear 是在某款游戏里客串的配件。 */
import type { Component } from 'vue'
import MascotFigure from '../mascot/MascotFigure.vue'
import type { Mood, Wear } from '../mascot/wear'
withDefaults(defineProps<{ /** 旧参数，保留给既有调用，不再显示图标 */ icon?: Component; title: string; description?: string; mood?: Mood; wear?: Wear }>(), { mood: 'puzzled' })
</script>

<template>
  <div class="empty">
    <span class="stage"><MascotFigure :size="78" :mood="mood" :wear="wear" look="pointer" /><i /><slot name="scene" /></span>
    <strong>{{ title }}</strong>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </div>
</template>

<style scoped>
.empty { display: grid; justify-items: center; padding: 40px 22px; text-align: center; }
.stage { position: relative; display: grid; justify-items: center; margin-bottom: 14px; } .stage > i { width: 62px; height: 9px; margin-top: 1px; border-radius: 50%; background: radial-gradient(closest-side, rgba(38, 28, 16, .24), transparent); }
strong { color: var(--text-h); font-size: 16px; font-weight: 800; line-height: 1.35; }
p { max-width: 40ch; margin-top: 7px; font-size: 13.5px; line-height: 1.6; }
.actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 20px; }
</style>
