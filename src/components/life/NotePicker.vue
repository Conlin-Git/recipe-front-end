<script lang="ts">
import type { Note } from '../../api/life'

/** 以下是批量选择的规则，都是纯函数，页面和单测共用 */
export interface Box { left: number; top: number; right: number; bottom: number }
/** 任意两个对角点围出的矩形，往哪个方向拖都行 */
export const boxOf = (ax: number, ay: number, bx: number, by: number): Box => ({ left: Math.min(ax, bx), top: Math.min(ay, by), right: Math.max(ax, bx), bottom: Math.max(ay, by) })
/** 与选框有重叠就算选中；倾斜的便条按外接矩形算 */
export const hitNotes = (area: Box, boxes: Array<Box & { id: number }>) => boxes
  .filter((b) => b.left < area.right && b.right > area.left && b.top < area.bottom && b.bottom > area.top).map((b) => b.id)

/** 全角半角、大小写都当成一样，「ＶＸ」能用 vx 找到 */
const plain = (text: string) => text.normalize('NFKC').toLowerCase()
export function matchNotes<T extends Pick<Note, 'text'>>(notes: T[], keyword: string): T[] {
  const word = plain(keyword).trim()
  return word ? notes.filter((n) => plain(n.text).includes(word)) : notes
}

export interface AuthorGroup { key: number | string; name: string; ids: number[] }
/** 按作者归类，张数多的在前。昵称可以重名，重名的在名字后面带上编号 */
export function groupByAuthor(notes: Array<Pick<Note, 'id' | 'author' | 'author_id'>>): AuthorGroup[] {
  const groups = new Map<number | string, AuthorGroup>()
  for (const n of notes) {
    const key = n.author_id ?? n.author
    const group = groups.get(key) ?? { key, name: n.author, ids: [] }
    group.ids.push(n.id)
    groups.set(key, group)
  }
  const list = [...groups.values()], used = new Map<string, number>()
  for (const g of list) used.set(g.name, (used.get(g.name) ?? 0) + 1)
  return list.map((g) => (used.get(g.name)! > 1 ? { ...g, name: `${g.name}（${g.key}）` } : g)).sort((a, b) => b.ids.length - a.ids.length)
}

export const hasAll = (picked: ReadonlySet<number>, ids: number[]) => ids.length > 0 && ids.every((id) => picked.has(id))
/** 没选全就补齐，已经选全就取消，范围以外的选择不动 */
export function toggleAll(picked: ReadonlySet<number>, ids: number[]) {
  const next = new Set(picked)
  const drop = hasAll(picked, ids)
  for (const id of ids) if (drop) next.delete(id); else next.add(id)
  return next
}
export function invertPick(picked: ReadonlySet<number>, ids: number[]) {
  const next = new Set(picked)
  for (const id of ids) if (!next.delete(id)) next.add(id)
  return next
}

/** 撤销后放回原来的层次：墙上按时间先后叠放。已经在墙上的不重复放 */
export function putBack<T extends Pick<Note, 'id' | 'created_at'>>(notes: T[], back: T[]): T[] {
  const here = new Set(notes.map((n) => n.id))
  return [...notes, ...back.filter((n) => !here.has(n.id))].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
}
</script>

<script setup lang="ts">
/** 批量管理的筛选区：关键词查找、按作者一键全选。 */
import { Search } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ notes: Note[]; matched: number[] }>()
const keyword = defineModel<string>('keyword', { required: true })
const picked = defineModel<Set<number>>('picked', { required: true })
const authors = computed(() => groupByAuthor(props.notes))
const root = ref<HTMLElement | null>(null)
// 进入管理后原来的按钮消失，把焦点接过来，键盘可以接着往下走
onMounted(() => root.value?.focus({ preventScroll: true }))
</script>

<template>
  <section ref="root" class="picker card" tabindex="-1" aria-label="批量管理">
    <div class="find">
      <div class="field"><Search :size="17" aria-hidden="true" /><input v-model="keyword" class="input" type="search" maxlength="40" placeholder="按关键词找便条" aria-label="按关键词找便条" enterkeyhint="search" /></div>
      <UiButton v-if="keyword.trim()" :disabled="!matched.length" @click="picked = toggleAll(picked, matched)">{{ !matched.length ? '没有匹配的便条' : hasAll(picked, matched) ? `取消这 ${matched.length} 张` : `选中匹配的 ${matched.length} 张` }}</UiButton>
    </div>
    <div class="authors" role="group" aria-label="按作者全选">
      <button v-for="a in authors" :key="a.key" class="chip" type="button" :aria-pressed="hasAll(picked, a.ids)" :aria-label="`${a.name} 的 ${a.ids.length} 张`" @click="picked = toggleAll(picked, a.ids)"><span class="who">{{ a.name }}</span><span class="num">{{ a.ids.length }}</span></button>
    </div>
    <p class="tips"><span>点便条勾选，点作者选中对方的全部便条。</span><span class="mouse">在空白处拖动可以框选，按住 Shift 追加；空格勾选，Esc 退出。</span></p>
  </section>
</template>

<style scoped>
.picker { display: grid; gap: 18px; margin-bottom: 24px; padding: 22px 24px; outline: none; }
.find { display: flex; flex-wrap: wrap; gap: 12px; }
.field { position: relative; flex: 1 1 240px; max-width: 420px; }
.field svg { position: absolute; left: 15px; top: 50%; margin-top: -8px; color: var(--text-faint); pointer-events: none; }
.field .input { padding-left: 42px; }
.authors { display: flex; flex-wrap: wrap; gap: 10px; }
.who { max-width: 12em; overflow: hidden; text-overflow: ellipsis; }
.chip .num { color: var(--text-faint); } .chip[aria-pressed='true'] .num { color: inherit; }
.tips { font-size: 13px; }
@media (pointer: coarse) { .mouse { display: none; } }
@media (max-width: 640px) {
  .picker { gap: 16px; padding: 18px; }
  .field { max-width: none; } .find > .ui-button { flex: 1; }
  /* 作者多时横向滑动，不把墙顶出屏幕 */
  .authors { flex-wrap: nowrap; margin-inline: -18px; padding: 3px 18px; overflow-x: auto; scrollbar-width: none; } .authors .chip { flex: none; }
}
</style>
