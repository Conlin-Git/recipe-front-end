<script setup lang="ts">
import { ChevronLeft, ChevronRight, School } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getCatalog, getOptions, type CatalogItem, type Options } from '../../api/gaokao'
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
const tracks = computed(() => options.value?.province_tracks[form.province] ?? [])
const years = computed(() => Object.keys(options.value?.province_reference_batches[form.province] ?? {}).map(Number).sort((a, b) => b - a))
const batches = computed(() => [...new Set(Object.values(options.value?.province_reference_batches[form.province] ?? {}).flat())])
const pages = computed(() => Math.max(1, Math.ceil(total.value / SIZE)))

let controller: AbortController | null = null
async function load() {
  controller?.abort()
  const own = (controller = new AbortController())
  loading.value = true
  error.value = ''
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
  <div class="page">
    <GaokaoNav title="院校库" lead="已收录的官方投档记录，按学校汇总。" />
    <div class="filters">
      <select v-model="form.province" class="input" aria-label="考生省份"><option v-for="p in options?.provinces ?? [form.province]" :key="p">{{ p }}</option></select>
      <select v-model="form.track" class="input" aria-label="科类"><option v-for="t in tracks" :key="t">{{ t }}</option></select>
      <select v-model.number="form.year" class="input" aria-label="年份"><option :value="0">全部年份</option><option v-for="y in years" :key="y" :value="y">{{ y }} 年</option></select>
      <select v-model="form.batch" class="input" aria-label="批次"><option value="">全部批次</option><option v-for="b in batches" :key="b">{{ b }}</option></select>
      <select v-model="form.region" class="input" aria-label="院校所在地"><option value="">全国院校</option><option v-for="r in options?.school_provinces ?? []" :key="r">{{ r }}</option></select>
      <input v-model="form.keywords" class="input key" type="search" maxlength="40" placeholder="搜院校或专业组" aria-label="搜院校或专业组" />
    </div>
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
</template>

<style scoped>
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
</style>
