<script setup lang="ts">
/** 一道菜的做法：图、简介、食材、步骤和小贴士。做法弹窗和分享出去的只读页共用。actions 放在简介下面。 */
import type { RecipeDetail } from '../../api/life'

defineProps<{ recipe: RecipeDetail }>()
</script>

<template>
  <div class="top">
    <img v-if="recipe.thumb" :src="recipe.thumb" :alt="recipe.title" loading="lazy" @error="($event.target as HTMLElement).hidden = true" />
    <div><p class="meta"><span v-for="m in [recipe.category, recipe.costtime, recipe.difficulty].filter(Boolean)" :key="m">{{ m }}</span></p><p v-if="recipe.description" class="desc">{{ recipe.description }}</p><div v-if="$slots.actions" class="actions"><slot name="actions" /></div></div>
  </div>
  <h3>食材</h3>
  <ul class="items"><li v-for="i in recipe.ingredients" :key="i.name" :class="{ staple: i.staple }"><span>{{ i.name }}</span><em>{{ i.amount }}</em></li></ul>
  <h3>做法</h3>
  <ol><li v-for="(s, i) in recipe.steps" :key="i">{{ s.text }}</li></ol>
  <p v-if="recipe.tip" class="tip">{{ recipe.tip }}</p>
</template>

<style scoped>
.top { display: flex; gap: 18px; align-items: flex-start; }
.top img { width: 180px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 16px; background: var(--surface-3); }
.top > div { flex: 1; min-width: 0; }
.meta { display: flex; flex-wrap: wrap; gap: 6px; } .meta span { padding: 2px 10px; border-radius: 99px; background: var(--surface-3); font-size: 13px; color: var(--text-h); }
.desc { margin-top: 8px; font-size: 14px; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.actions { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 11px; }
h3 { margin: 28px 0 12px; font-size: 16px; }
.items { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0 24px; margin: 0; padding: 0; list-style: none; }
.items li { display: flex; justify-content: space-between; gap: 12px; padding: 11px 0; border-bottom: 1px solid var(--border); font-size: 14.5px; }
.items span { color: var(--text-h); } .items em { font-style: normal; } .staple span { color: var(--text); }
ol { display: grid; gap: 16px; margin: 0; padding: 0; list-style: none; counter-reset: step; }
ol li { position: relative; padding-left: 40px; color: var(--text-h); font-size: 15px; line-height: 1.8; counter-increment: step; }
ol li::before { content: counter(step); position: absolute; left: 0; top: 1px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: var(--accent-bg); color: var(--accent); font-size: 13px; font-weight: 700; }
.tip { margin-top: 16px; padding: 16px 20px; border-radius: 14px; background: var(--surface-2); font-size: 14px; line-height: 1.8; white-space: pre-line; }
@media (max-width: 640px) { .top { flex-direction: column; } .top img { width: 100%; } }
</style>
