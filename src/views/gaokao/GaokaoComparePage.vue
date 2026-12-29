<script setup lang="ts">
import { ArrowLeftRight, Plus, Search, X } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getOptions, getSchool, searchSchools, type Options, type SchoolDetail, type UniversityProfile } from '../../api/gaokao'
import BaseDialog from '../../components/common/BaseDialog.vue'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import SchoolTags from '../../components/gaokao/SchoolTags.vue'
import { tracksWithSchools } from '../../components/gaokao/tracks'
import TrendChart from '../../components/gaokao/TrendChart.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
import { toast } from '../../composables/useToast'
import { useFeatureResults } from '../../stores/featureResults'
import { fmt, tagsOf } from '../../utils/gaokao'

const route = useRoute()
const router = useRouter()
const reports = useFeatureResults()
const options = ref<Options | null>(null)
const schools = ref<SchoolDetail[]>([])
const loading = ref(false)
const picking = ref(false)
const keyword = ref('')
const found = ref<UniversityProfile[]>([])
const province = computed(() => String(route.query.province || '四川'))
const track = computed(() => String(route.query.track || '物理类'))
const codes = computed(() => String(route.query.codes || '').split(',').filter((c) => /^\d{10}$/.test(c)).slice(0, 3))
const tracks = computed(() => { const list = tracksWithSchools(options.value, province.value); return list.length ? list : [track.value] })
/** 换了省份，原来的科类那边可能没有（综合和物理、历史之间）：一起换成有的，不然各校会各给各的科类 */
function trackIn(name: string) { const list = tracksWithSchools(options.value, name); return !list.length || list.includes(track.value) ? track.value : list.includes('物理类') ? '物理类' : list[0]! }
const update = (patch: Record<string, string | undefined>) => router.replace({ query: { province: province.value, track: track.value, codes: codes.value.join(',') || undefined, ...patch } })

/** 选过的记在内存里，院校详情页「加入对比」时接着往后加。以地址为准，这边去掉哪所，那边也跟着去掉 */
function remember() {
  if (route.name !== 'gaokao-compare') return
  reports.picked = codes.value.map((code) => ({ code, name: (schools.value.find((s) => s.profile.code === code)?.profile ?? reports.picked.find((s) => s.code === code))?.name ?? '' }))
}
if (codes.value.length) remember()
else if (reports.picked.length) void update({ codes: reports.picked.map((s) => s.code).join(',') }) // 从别处进来、地址里没写学校
watch([codes, schools], remember)

let version = 0
const failed = ref('')
/** 表里这批数字是按哪个科类要的 */
const shownTrack = ref(track.value)
async function load() {
  if (route.name !== 'gaokao-compare') return
  const own = ++version, asked = track.value
  loading.value = true
  failed.value = ''
  try {
    const list = await Promise.all(codes.value.map((c) => getSchool(c, province.value, asked)))
    if (own === version) { schools.value = list; shownTrack.value = asked }
  } catch (e) {
    if (own !== version) return
    failed.value = e instanceof Error ? e.message : '院校信息加载失败'
    if (schools.value.length) toast.error(failed.value)
  } finally { if (own === version) loading.value = false }
}
watch(() => [codes.value.join(), province.value, track.value], load, { immediate: true })
onMounted(async () => {
  try { options.value = await getOptions() } catch { return /* 下拉项缺失时仍可用当前省份 */ }
  if (route.name === 'gaokao-compare' && trackIn(province.value) !== track.value) void update({ track: trackIn(province.value) })
})

let timer: ReturnType<typeof setTimeout> | undefined
watch(keyword, (word) => {
  clearTimeout(timer)
  if (!word.trim()) { found.value = []; return }
  timer = setTimeout(async () => { try { const list = await searchSchools(word.trim()); if (keyword.value === word) found.value = list } catch { found.value = [] } }, 250)
})
function pick(u: UniversityProfile) { picking.value = false; keyword.value = ''; void update({ codes: [...new Set([...codes.value, u.code])].slice(0, 3).join(',') }) }
/** 没有所选科类的学校，服务端给的是它另一个科类的数字。两个科类的位次不能比，当作没收录 */
const trendOf = (s: SchoolDetail) => (s.track === shownTrack.value ? s.trend : [])
const latest = (s: SchoolDetail) => trendOf(s).at(-1)
const normal = (s: SchoolDetail) => s.groups.filter((g) => g.year === latest(s)?.year && !g.flags?.length)
const rows: Array<{ label: string; value: (s: SchoolDetail) => string; best?: (s: SchoolDetail) => number | null | undefined }> = [
  { label: '所在城市', value: (s) => s.profile.city },
  { label: '类型', value: (s) => `${s.profile.category} · ${s.profile.ownership}` },
  { label: '数据年份', value: (s) => (trendOf(s).map((t) => t.year).join('、') || '未收录') },
  { label: '最低投档分', value: (s) => `${latest(s)?.min_score ?? '—'}`, best: (s) => latest(s)?.min_score },
  { label: '最高专业组分数', value: (s) => `${latest(s)?.max_score ?? '—'}`, best: (s) => latest(s)?.max_score },
  { label: '最低位次', value: (s) => fmt(latest(s)?.min_rank), best: (s) => (latest(s)?.min_rank ? -latest(s)!.min_rank! : null) },
  { label: '普通专业组数', value: (s) => `${normal(s).length || '—'}` },
  { label: '计划人数', value: (s) => fmt(latest(s)?.plan), best: (s) => latest(s)?.plan },
]
function isBest(row: (typeof rows)[number], s: SchoolDetail) {
  if (!row.best || schools.value.length < 2) return false
  const values = schools.value.map(row.best).filter((v): v is number => typeof v === 'number')
  const mine = row.best(s)
  return values.length > 1 && typeof mine === 'number' && mine === Math.max(...values) && new Set(values).size > 1
}
</script>

<template>
  <div class="page">
    <GaokaoNav title="院校对比" lead="选 2–3 所学校，把投档线、位次和计划数放在一起看。" />
    <div class="picks">
      <UiSelect :model-value="province" label="考生省份" :options="(options?.provinces ?? [province]).map((value) => ({ value, label: value }))" @update:model-value="update({ province: $event, track: trackIn($event) })" />
      <UiSelect :model-value="track" label="科类" :options="tracks.map((value) => ({ value, label: value }))" @update:model-value="update({ track: $event })" />
      <button v-if="codes.length && codes.length < 3" type="button" class="chip add-mobile" @click="picking = true"><Plus :size="15" />加一所</button>
    </div>
    <EmptyState v-if="!codes.length" :icon="ArrowLeftRight" title="先选第一所学校" description="也可以从院校详情页直接加入对比。"><UiButton variant="primary" @click="picking = true"><Plus :size="16" />选择学校</UiButton></EmptyState>
    <EmptyState v-else-if="failed && !schools.length" :icon="ArrowLeftRight" title="没有取到" :description="failed"><UiButton variant="primary" @click="load">重试</UiButton></EmptyState>
    <template v-else>
      <div class="card table" :class="{ stale: loading }">
        <table>
          <thead><tr><th scope="col"><span class="sr">项目</span></th>
            <th v-for="s in schools" :key="s.profile.code" scope="col"><div class="school"><button type="button" class="x" :aria-label="`移除 ${s.profile.name}`" @click="update({ codes: codes.filter((c) => c !== s.profile.code).join(',') || undefined })"><X :size="15" /></button><RouterLink :to="`/gaokao/school/${s.profile.code}?province=${province}&track=${track}`">{{ s.profile.name }}</RouterLink><SchoolTags :tags="tagsOf(s.profile)" /></div></th>
            <th v-if="codes.length < 3" scope="col" class="more"><button type="button" class="chip" @click="picking = true"><Plus :size="15" />加一所</button></th></tr></thead>
          <tbody><tr v-for="row in rows" :key="row.label"><th scope="row">{{ row.label }}</th><td v-for="s in schools" :key="s.profile.code" class="num" :class="{ best: isBest(row, s) }">{{ row.value(s) }}</td><td v-if="codes.length < 3" /></tr></tbody>
        </table>
      </div>
      <section v-if="schools.some((s) => trendOf(s).length)" class="card chart"><h2>位次走势与招生计划</h2><TrendChart :series="schools.filter((s) => trendOf(s).length).map((s) => ({ name: s.profile.name, trend: s.trend }))" /></section>
    </template>
    <BaseDialog :open="picking" title="选择学校" @close="picking = false">
      <label class="find"><Search :size="17" /><input v-model="keyword" autofocus placeholder="输入校名，例如 四川大学" aria-label="校名" /></label>
      <ul class="found"><li v-for="u in found" :key="u.code"><button type="button" :disabled="codes.includes(u.code)" @click="pick(u)"><span>{{ u.name }}<small>{{ u.city }} · {{ u.level }}</small></span><SchoolTags :tags="tagsOf(u)" /></button></li><li v-if="keyword && !found.length" class="none">没有匹配的学校</li></ul>
    </BaseDialog>
  </div>
</template>

<style scoped>
.picks { display: flex; gap: 13px; margin-bottom: 14px; }
.picks .ui-select { min-width: 104px; }
.add-mobile { display: none; align-self: center; margin-left: auto; }
/* 类名和 Tailwind 的 .table 重名，不写 display 会变成表格盒，横向滚动就失效了 */
.table { display: block; overflow-x: auto; }
.stale { opacity: .6; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 13px 18px; border-bottom: 1px dashed var(--border-strong); text-align: left; font-size: 14px; }
tr:last-child > * { border-bottom: 0; }
tbody th { width: 128px; font-weight: 400; font-size: 14px; color: var(--text); white-space: nowrap; }
td { color: var(--text-h); min-width: 128px; }
.best { color: var(--pine); font-weight: 800; }
.school { position: relative; display: grid; gap: 6px; justify-items: start; padding-right: 26px; }
.school a { color: var(--text-h); font-size: 17px; text-decoration: none; }
.school a:hover { color: var(--accent); }
.x { position: absolute; top: -4px; right: -10px; display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 9px; background: none; color: var(--text-faint); }
.x:hover { background: var(--surface-3); color: var(--text-h); }
.sr { position: absolute; clip-path: inset(50%); }
.chart { margin-top: 14px; padding: 18px 20px; }
h2 { margin-bottom: 8px; font-size: 15.5px; font-weight: 800; }
.find { display: flex; align-items: center; gap: 10px; padding: 0 14px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); }
.find input { flex: 1; min-width: 0; height: 46px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; }
.found { min-height: 180px; margin: 10px 0 0; padding: 0; list-style: none; }
.found button { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 50px; padding: 6px 10px; border: 0; border-radius: 11px; background: none; text-align: left; color: var(--text-h); }
.found button:hover:enabled { background: var(--surface-3); }
.found button:disabled { opacity: .4; }
.found small { display: block; font-size: 12.5px; color: var(--text); }
.none { padding: 24px; text-align: center; }
@media (max-width: 640px) { th, td { padding: 14px 13px; font-size: 14px; } tbody th { width: 84px; min-width: 84px; white-space: normal; } .more, tbody td:last-child:empty { display: none; } .add-mobile { display: flex; } td { min-width: 104px; } .school a { font-size: 15px; } }
</style>
