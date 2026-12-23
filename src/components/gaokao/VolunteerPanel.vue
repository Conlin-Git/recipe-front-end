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
const TIERS = ['冲', '稳', '保'] as const
const verdict = computed(() => (report.value.score >= 80 ? { text: '结构均衡', color: 'var(--emerald)' } : report.value.score >= 55 ? { text: '可以再调', color: 'var(--amber)' } : { text: '风险偏高', color: 'var(--rose)' }))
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
      <div class="head"><span>梯度健康度</span><b v-if="store.items.length" class="num" :style="{ color: verdict.color }">{{ verdict.text }} · {{ report.score }} 分</b><b v-else class="empty">还没有志愿</b></div>
      <div class="bar" role="img" :aria-label="`冲 ${report.counts['冲']}，稳 ${report.counts['稳']}，保 ${report.counts['保']}`"><i v-for="t in TIERS" :key="t" :class="`tier-${t}`" :style="{ flex: report.counts[t] || 0.001 }" /></div>
      <div class="foot num"><span v-for="t in TIERS" :key="t" :class="`tier-${t}`"><b>{{ t }}</b> {{ report.counts[t] }}</span><span class="save" :class="store.status" role="status"><LoaderCircle v-if="store.status === 'saving'" :size="13" class="spin" /><CloudAlert v-else-if="store.status === 'error'" :size="13" /><CloudCheck v-else :size="13" />{{ state }}</span></div>
    </div>

    <ul v-if="report.issues.length" class="issues">
      <li v-for="issue in detailed ? report.issues : report.issues.slice(0, 2)" :key="issue.title" :class="issue.level"><b>{{ issue.title }}</b><span>{{ issue.detail }}</span></li>
    </ul>

    <Reorder.Group v-if="store.items.length" v-model:values="values" axis="y" as="ol" class="rows">
      <Reorder.Item v-for="(item, index) in store.items" :key="item.id" :value="item" as="li" class="row" :class="`tier-${item.tier}`" :while-drag="{ scale: 1.02, zIndex: 5 }">
        <GripVertical class="grip" :size="17" aria-hidden="true" />
        <span class="no num">{{ index + 1 }}</span>
        <div class="info" @click="editing = editing === item.id ? null : item.id">
          <strong><em>{{ item.tier }}</em><span>{{ item.university_name }}</span></strong>
          <small>{{ item.major_name || item.group_name || '未标注专业组' }}<template v-if="item.min_rank"> · 位次 {{ fmt(item.min_rank) }}</template><template v-else-if="item.min_score"> · {{ item.min_score }} 分</template></small>
          <SchoolTags v-if="detailed && (item.tags.length || item.flags.length)" :tags="[...item.tags, ...item.flags]" />
          <div v-if="editing === item.id" class="edit" @click.stop>
            <label><input v-model="item.adjust" type="checkbox" @change="store.touch()" />服从专业调剂</label>
            <input v-model="item.note" class="input" maxlength="200" placeholder="备注，例如：学费、想读的专业" aria-label="备注" @input="store.touch()" />
          </div>
        </div>
        <div class="ops">
          <button v-if="detailed" type="button" aria-label="上移" :disabled="index === 0" @click="shift(index, -1)"><ChevronUp :size="16" /></button>
          <button v-if="detailed" type="button" aria-label="下移" :disabled="index === store.items.length - 1" @click="shift(index, 1)"><ChevronDown :size="16" /></button>
          <button type="button" class="del" :aria-label="`移除 ${item.university_name}`" @click="store.remove(item.id)"><Trash2 :size="15" /></button>
        </div>
      </Reorder.Item>
    </Reorder.Group>
    <p v-else class="blank">还没有志愿。在查询结果里点「加入」，会自动按门槛高低排好序。</p>
  </div>
</template>

<style scoped>
.panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
.health { display: grid; gap: 13px; padding: 17px 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); }
.head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; } .head b { font-weight: 600; } .head .empty { font-weight: 400; color: var(--text-faint); }
.bar { display: flex; gap: 2px; height: 8px; overflow: hidden; border-radius: 99px; background: var(--surface-3); }
.bar i { background: var(--tier-solid); transition: flex .34s var(--ease-out); }
.foot { display: flex; align-items: center; gap: 18px; font-size: 12.5px; color: var(--text-h); } .foot b { color: var(--tier); font-weight: 600; }
.save { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; font-size: 12px; color: var(--text); white-space: nowrap; }
.save.error { color: var(--danger); }
.spin { animation: spin .9s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
.issues { display: grid; gap: 11px; margin: 0; padding: 0; list-style: none; }
.issues li { padding: 14px 17px; border-radius: 12px; background: var(--surface-2); font-size: 13px; line-height: 1.7; }
.issues b { display: block; margin-bottom: 2px; color: var(--text-h); }
.issues .high { background: color-mix(in srgb, var(--danger) 10%, transparent); }
.issues .high b { color: var(--danger); }
.issues .medium { background: color-mix(in srgb, var(--warning) 10%, transparent); }
.rows { display: grid; grid-template-columns: minmax(0, 1fr); gap: 11px; margin: 0; padding: 0; list-style: none; }
.row { position: relative; display: flex; align-items: center; gap: 11px; padding: 14px 8px 14px 11px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); transition: border-color .2s; }
.row:hover { border-color: var(--border-strong); }
.grip { flex: none; color: var(--text-faint); cursor: grab; touch-action: none; }
.no { flex: none; width: 20px; text-align: center; font-size: 13px; color: var(--text-faint); }
.info { flex: 1; min-width: 0; cursor: pointer; }
.info strong { display: flex; align-items: center; gap: 9px; font-size: 14px; font-weight: 600; color: var(--text-h); } .info strong span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.info em { flex: none; padding: 0 8px; border-radius: 6px; background: var(--tier-soft); color: var(--tier); font-size: 12px; font-style: normal; line-height: 20px; }
.info small { display: block; margin-top: 5px; overflow: hidden; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
.edit { display: grid; gap: 8px; margin-top: 10px; cursor: default; }
.edit label { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; color: var(--text-h); }
.edit input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--accent); }
.ops { display: flex; flex: none; }
.ops button { display: grid; place-items: center; width: 32px; height: 36px; border: 0; border-radius: 9px; background: none; color: var(--text-faint); }
.ops button:hover:enabled { background: var(--surface-3); color: var(--text-h); }
.ops button:disabled { opacity: .3; }
.ops .del:hover { color: var(--danger); }
.blank { padding: 30px 18px; border: 1px dashed var(--border-strong); border-radius: 14px; text-align: center; font-size: 14px; }
</style>
