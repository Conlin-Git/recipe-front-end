<script setup lang="ts">
import { ChevronLeft, ChevronRight, School, SlidersHorizontal } from 'lucide-vue-next'
import { computed, onActivated, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { getCatalog, getOptions, type CatalogItem, type Options } from '../../api/gaokao'
import BaseDialog from '../../components/common/BaseDialog.vue'
import CatalogPicks from '../../components/gaokao/CatalogPicks.vue'
import { tracksWithSchools } from '../../components/gaokao/tracks'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import SchoolTags from '../../components/gaokao/SchoolTags.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { fmt, tagsOf } from '../../utils/gaokao'

const SIZE = 20
const router = useRouter()
const options = ref<Options | null>(null)
const items = ref<CatalogItem[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(true)
const error = ref('')
const form = reactive({ province: '四川', track: '', year: 0, batch: '', region: '', keywords: '' })
const tracks = computed(() => tracksWithSchools(options.value, form.province))
const years = computed(() => Object.keys(options.value?.province_reference_batches[form.province] ?? {}).map(Number).sort((a, b) => b - a))
const batches = computed(() => [...new Set(Object.values(options.value?.province_reference_batches[form.province] ?? {}).flat())])
const pages = computed(() => Math.max(1, Math.ceil(total.value / SIZE)))
const picks = computed(() => ({ form, provinces: options.value?.provinces ?? [form.province], tracks: tracks.value, years: years.value, batches: batches.value, regions: options.value?.school_provinces ?? [] }))

// ---- 手机：下拉收进抽屉，列表在自己的区域里滚 ----
const sifting = ref(false)
/** 省份、科类写在按钮上，另外三样选了几个用数字提示 */
const extra = computed(() => [form.year, form.batch, form.region].filter(Boolean).length)
const roll = ref<HTMLElement | null>(null)
/** 路由只记得整页滚到哪，列表自己的位置要自己记：后退回到同一条历史时放回原处，重新点进来从头看 */
const entry = () => Number(history.state?.position ?? 0)
let here = entry(), left = { at: -1, top: 0 }
onBeforeRouteLeave(() => { left = { at: here, top: roll.value?.scrollTop ?? 0 } })
onActivated(() => { here = entry(); if (roll.value) roll.value.scrollTop = here === left.at ? left.top : 0 })
// 抽屉挂在 body 上，页面留在内存里时不会跟着走
onDeactivated(() => { sifting.value = false })

let controller: AbortController | null = null
async function load() {
  controller?.abort()
  const own = (controller = new AbortController())
  loading.value = true
  error.value = ''
  if (roll.value) roll.value.scrollTop = 0 // 换了条件或翻了页，从头看
  try {
    const data = await getCatalog({
      admission_province: form.province, school_provinces: form.region ? [form.region] : [], year: form.year || undefined, track: form.track || undefined,
      batch: form.batch || undefined, keywords: form.keywords.trim(), page: page.value, page_size: SIZE,
    }, own.signal)
    items.value = data.items
    total.value = data.total
  } catch (e) {
    if (!own.signal.aborted) error.value = e instanceof Error ? e.message : '院校库加载失败'
  } finally {
    if (controller === own) loading.value = false
  }
}
function search() { if (page.value === 1) void load(); else page.value = 1 }
watch(page, load)
watch(() => form.province, () => {
  if (!tracks.value.includes(form.track)) form.track = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''
  form.year = 0
  form.batch = ''
})
watch(() => [form.province, form.track, form.year, form.batch, form.region], search)
let typing: ReturnType<typeof setTimeout> | undefined
watch(() => form.keywords, () => { clearTimeout(typing); typing = setTimeout(search, 350) })
async function init() {
  error.value = ''
  try {
    options.value = await getOptions()
    form.track = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''
    if (!form.track) await load()
  } catch (e) {
    loading.value = false
    error.value = e instanceof Error ? e.message : '院校库加载失败'
  }
}
onMounted(init)
const open = (s: CatalogItem) => s.school_code && router.push(`/gaokao/school/${s.school_code}?province=${form.province}&track=${form.track}`)
</script>

<template>
  <div class="page fit-page">
    <GaokaoNav fit title="院校库" lead="已收录的官方投档记录，按学校汇总。" />
    <div class="filters">
      <div class="picks"><CatalogPicks v-bind="picks" /></div>
      <input v-model="form.keywords" class="input key" type="search" maxlength="40" placeholder="搜院校或专业组" aria-label="搜院校或专业组" />
      <button class="sift" type="button" aria-haspopup="dialog" @click="sifting = true"><SlidersHorizontal :size="16" /><span>{{ form.province }} · {{ form.track || '科类' }}</span><b v-if="extra" class="num" :aria-label="`另选了 ${extra} 项`">{{ extra }}</b></button>
    </div>
    <div ref="roll" class="roll">
      <EmptyState v-if="error" :icon="School" title="加载失败" :description="error"><UiButton variant="primary" @click="options ? load() : init()">重试</UiButton></EmptyState>
      <div v-else-if="loading && !items.length" class="list"><div v-for="i in 8" :key="i" class="skeleton" style="height: 66px" /></div>
      <EmptyState v-else-if="!items.length" :icon="School" title="没有找到学校" description="换个关键词，或放宽省份、年份、批次。" />
      <ul v-else class="list" :class="{ stale: loading }">
        <li v-for="s in items" :key="s.school_code ?? s.university_code + s.university_name">
          <button type="button" class="card row press" :disabled="!s.school_code" @click="open(s)">
            <span class="who"><span class="title"><strong>{{ s.university_name }}</strong><SchoolTags :tags="tagsOf(s)" /></span><small>{{ [s.city || s.school_province || '所在地未标注', s.category, `${s.years.join('、')} 年`].filter(Boolean).join(' · ') }}</small></span>
            <span class="stat num"><b>{{ s.min_score ?? '—' }}<template v-if="s.top_score && s.top_score !== s.min_score"> – {{ s.top_score }}</template></b><small>投档分</small></span>
            <span class="stat num"><b>{{ fmt(s.min_rank) }}</b><small>最低位次</small></span>
            <span class="stat num"><b>{{ s.record_count }}</b><small>条记录</small></span>
          </button>
        </li>
      </ul>
      <nav v-if="total > SIZE" class="pager" aria-label="分页">
        <button class="icon-button" type="button" aria-label="上一页" :disabled="page <= 1" @click="page--"><ChevronLeft :size="20" /></button>
        <span class="num">{{ page }} / {{ pages }}，共 {{ total }} 所</span>
        <button class="icon-button" type="button" aria-label="下一页" :disabled="page >= pages" @click="page++"><ChevronRight :size="20" /></button>
      </nav>
      <p class="note">只包含已收录的记录，不代表对应省份的全部本科院校。数据仅供参考，请以省教育考试院和招生院校发布为准。</p>
    </div>

    <BaseDialog :open="sifting" title="筛选院校" @close="sifting = false">
      <div class="sheet"><CatalogPicks v-bind="picks" labelled /></div>
      <template #footer><UiButton variant="primary" block @click="sifting = false">{{ total && !loading ? `看这 ${total} 所` : '选好了' }}</UiButton></template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.picks { display: contents; } .sift { display: none; }
.sheet { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px 12px; }
.filters { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) minmax(0, 1.6fr); gap: 10px; margin-bottom: 16px; }
.list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin: 0; padding: 0 0 3px; list-style: none; transition: opacity .15s; }
.stale { opacity: .55; }
.row { display: grid; grid-template-columns: minmax(0, 1fr) 130px 110px 80px; align-items: center; gap: 16px; width: 100%; padding: 13px 18px; border-radius: 14px; text-align: left; }
.row:hover:enabled { border-color: var(--border-strong); }
.title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 11px; }
strong { font-size: 15px; font-weight: 800; color: var(--text-h); }
small { display: block; margin-top: 4px; font-size: 12.5px; color: var(--text); }
.stat { text-align: right; }
.stat b { font-size: 15px; color: var(--text-h); font-weight: 700; }
.pager { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 18px; font-size: 14px; }
.pager button:disabled { opacity: .3; }
.note { margin-top: 20px; font-size: 12.5px; color: var(--text-faint); }
@media (max-width: 900px) { .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } .key { grid-column: 1 / -1; } }
@media (max-width: 640px) { .row { grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 13px 15px; } .who { grid-column: 1 / -1; } .stat { text-align: left; } }
/* 手机：筛选收成一行，下拉都在抽屉里 */
@media (max-width: 767px) {
  .picks { display: none; } .filters { grid-template-columns: minmax(0, 1fr) auto; gap: 9px; margin-bottom: 11px; } .key { grid-column: auto; padding-inline: 13px 8px; }
  .sift { display: flex; align-items: center; gap: 6px; max-width: 190px; min-height: 46px; padding: 0 12px; border: 1.5px solid var(--border-strong); border-radius: var(--radius-ctl); background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 700; white-space: nowrap; box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .sift:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
  .sift span { overflow: hidden; text-overflow: ellipsis; } .sift b { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; line-height: 18px; text-align: center; }
}
/* 手机一屏：只有列表自己滚，翻页条贴在它的下沿 */
@media (max-width: 767px) and (min-height: 600px) {
  .filters { flex: none; } .roll { --side: 15px; flex: 1; min-height: 0; margin: 0 calc(-1 * var(--side)) -12px; padding: 0 var(--side); overflow-y: auto; overscroll-behavior: contain; }
  .pager { position: sticky; z-index: 2; bottom: 0; margin: 10px calc(-1 * var(--side)) 0; padding: 3px 0; border-top: 1px solid var(--border); background: var(--canvas); } .pager .icon-button { width: 44px; height: 42px; }
  .note { margin: 12px 0 14px; line-height: 1.6; }
}
@media (max-width: 375px) and (min-height: 600px) { .roll { --side: 12px; } }
</style>
