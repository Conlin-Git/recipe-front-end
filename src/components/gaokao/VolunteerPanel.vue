<script setup lang="ts">
/** 志愿表面板：结果页右侧抽屉与志愿表页共用。拖拽排序用 motion-v Reorder，触屏长按手柄即可拖动。 */
import { ChevronDown, ChevronUp, CloudAlert, CloudCheck, GripVertical, LoaderCircle, Trash2 } from 'lucide-vue-next'
import { Reorder } from 'motion-v'
import { computed, ref } from 'vue'
import type { VolunteerItem } from '../../api/gaokao'
import { play } from '../../design-system/sound'
import { useVolunteerStore } from '../../stores/volunteer'
import { checkup, fmt } from '../../utils/gaokao'
import SchoolTags from './SchoolTags.vue'

defineProps<{ detailed?: boolean }>()
const store = useVolunteerStore()
const editing = ref<string | null>(null)
const values = computed({ get: () => store.items, set: (next: VolunteerItem[]) => store.reorder(next) })
const report = computed(() => checkup(store.current?.profile ?? {}, store.items))
const tone = computed(() => (report.value.score >= 80 ? 'var(--success)' : report.value.score >= 55 ? 'var(--warning)' : 'var(--danger)'))
const state = computed(() => ({ idle: '已保存', dirty: '待保存', saving: '保存中', error: '未保存' })[store.status])

function shift(index: number, step: number) {
  const next = [...store.items]
  const target = index + step
  if (target < 0 || target >= next.length) return
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  store.reorder(next)
  play('slide')
}
</script>

<template>
  <div class="panel">
    <div class="health">
      <svg viewBox="0 0 44 44" width="54" height="54" role="img" :aria-label="`健康度 ${report.score} 分`">
        <circle cx="22" cy="22" r="18" fill="none" stroke="var(--surface-3)" stroke-width="5" />
        <circle class="arc" cx="22" cy="22" r="18" fill="none" :stroke="tone" stroke-width="5" stroke-linecap="round" pathLength="100" :stroke-dasharray="`${report.score} 100`" transform="rotate(-90 22 22)" />
        <text x="22" y="27" text-anchor="middle" font-size="14" font-weight="700" fill="var(--text-h)">{{ store.items.length ? report.score : '–' }}</text>
      </svg>
      <div class="mix">
        <div class="bar"><i v-for="t in (['冲', '稳', '保'] as const)" :key="t" :class="`tier-${t}`" :style="{ flex: report.counts[t] || 0.001 }" /></div>
        <p class="num"><span v-for="t in (['冲', '稳', '保'] as const)" :key="t" :class="`tier-${t}`"><b>{{ t }}</b> {{ report.counts[t] }}</span></p>
      </div>
      <span class="save" :class="store.status" role="status"><LoaderCircle v-if="store.status === 'saving'" :size="14" class="spin" /><CloudAlert v-else-if="store.status === 'error'" :size="14" /><CloudCheck v-else :size="14" />{{ state }}</span>
    </div>

    <ul v-if="report.issues.length" class="issues">
      <li v-for="issue in detailed ? report.issues : report.issues.slice(0, 2)" :key="issue.title" :class="issue.level"><b>{{ issue.title }}</b><span>{{ issue.detail }}</span></li>
    </ul>

    <Reorder.Group v-if="store.items.length" v-model:values="values" axis="y" as="ol" class="rows">
      <Reorder.Item v-for="(item, index) in store.items" :key="item.id" :value="item" as="li" class="row" :class="`tier-${item.tier}`" :while-drag="{ scale: 1.02, zIndex: 5 }">
        <GripVertical class="grip" :size="17" aria-hidden="true" />
        <span class="no num">{{ index + 1 }}</span>
        <div class="info" @click="editing = editing === item.id ? null : item.id">
          <strong>{{ item.university_name }}<em>{{ item.tier }}</em></strong>
          <small>{{ item.major_name || item.group_name || '未标注专业组' }}<template v-if="item.min_rank"> · 位次 {{ fmt(item.min_rank) }}</template><template v-else-if="item.min_score"> · {{ item.min_score }} 分</template></small>
          <SchoolTags v-if="detailed && (item.tags.length || item.flags.length)" :tags="[...item.tags, ...item.flags]" />
          <div v-if="editing === item.id" class="edit" @click.stop>
            <label><input v-model="item.adjust" type="checkbox" @change="store.touch()" />服从专业调剂</label>
            <input v-model="item.note" class="input" maxlength="200" placeholder="备注，例如：学费、想读的专业" aria-label="备注" @input="store.touch()" />
          </div>
        </div>
        <div class="ops">
          <button type="button" aria-label="上移" :disabled="index === 0" @click="shift(index, -1)"><ChevronUp :size="16" /></button>
          <button type="button" aria-label="下移" :disabled="index === store.items.length - 1" @click="shift(index, 1)"><ChevronDown :size="16" /></button>
          <button type="button" class="del" :aria-label="`移除 ${item.university_name}`" @click="store.remove(item.id)"><Trash2 :size="15" /></button>
        </div>
      </Reorder.Item>
    </Reorder.Group>
    <p v-else class="blank">还没有志愿。在查询结果里点「加入」，会自动按门槛高低排好序。</p>
  </div>
</template>

<style scoped>
.panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.health { display: flex; align-items: center; gap: 14px; }
.arc { transition: stroke-dasharray .7s var(--ease-out), stroke .3s; }
.mix { flex: 1; min-width: 0; }
.bar { display: flex; gap: 3px; height: 8px; }
.bar i { border-radius: 6px; background: var(--tier); transition: flex .5s var(--ease-spring); }
.mix p { display: flex; gap: 14px; margin-top: 6px; font-size: 13px; color: var(--text-h); }
.mix b { color: var(--tier); }
.save { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; font-size: 12px; color: var(--text-faint); white-space: nowrap; }
.save.error { color: var(--danger); }
.spin { animation: spin .9s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
.issues { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.issues li { padding: 10px 14px; border-radius: 12px; background: var(--surface-2); font-size: 13px; line-height: 1.55; }
.issues b { display: block; color: var(--text-h); }
.issues .high { background: color-mix(in srgb, var(--danger) 10%, transparent); }
.issues .high b { color: var(--danger); }
.issues .medium { background: color-mix(in srgb, var(--warning) 10%, transparent); }
.rows { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 0; padding: 0; list-style: none; }
.row { position: relative; display: flex; align-items: center; gap: 8px; padding: 10px 6px 10px 8px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.grip { flex: none; color: var(--text-faint); cursor: grab; touch-action: none; }
.no { flex: none; width: 20px; text-align: center; font-size: 13px; color: var(--text-faint); }
.info { flex: 1; min-width: 0; cursor: pointer; }
.info strong { display: flex; align-items: center; gap: 7px; font-size: 14.5px; color: var(--text-h); }
.info em { padding: 0 6px; border-radius: 6px; background: var(--tier-soft); color: var(--tier); font-size: 12px; font-style: normal; line-height: 19px; }
.info small { display: block; overflow: hidden; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
.edit { display: grid; gap: 8px; margin-top: 10px; cursor: default; }
.edit label { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; color: var(--text-h); }
.edit input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--accent); }
.ops { display: flex; flex: none; }
.ops button { display: grid; place-items: center; width: 32px; height: 36px; border: 0; border-radius: 9px; background: none; color: var(--text-faint); }
.ops button:hover:enabled { background: var(--surface-3); color: var(--text-h); }
.ops button:disabled { opacity: .3; }
.ops .del:hover { color: var(--danger); }
.blank { padding: 22px 12px; border: 1px dashed var(--border-strong); border-radius: 14px; text-align: center; font-size: 14px; }
</style>
