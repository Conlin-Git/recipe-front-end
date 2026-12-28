<script setup lang="ts">
import { ArrowLeftRight, ExternalLink, School, Sparkles } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getOptions, getSchool, type Options, type SchoolDetail } from '../../api/gaokao'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import SchoolTags from '../../components/gaokao/SchoolTags.vue'
import TrendChart from '../../components/gaokao/TrendChart.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
import { toast } from '../../composables/useToast'
import { useFeatureResults } from '../../stores/featureResults'
import { useUiStore } from '../../stores/ui'
import { fmt, tagsOf } from '../../utils/gaokao'
import { safeUrl } from '../../utils/url'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const reports = useFeatureResults()
const options = ref<Options | null>(null)
const detail = ref<SchoolDetail | null>(null)
const error = ref('')
const loading = ref(true)
const year = ref(0)
const province = computed(() => String(route.query.province || '四川'))
const track = computed(() => String(route.query.track || '物理类'))
const years = computed(() => [...new Set(detail.value?.groups.map((g) => g.year) ?? [])])
const groups = computed(() => detail.value?.groups.filter((g) => g.year === year.value) ?? [])
const rank = computed(() => {
  const p = reports.gaokao?.profile
  return p && p.candidate_province === province.value && p.track === detail.value?.track ? p.rank ?? p.resolved_rank : null
})
let version = 0
async function load() {
  const own = ++version
  loading.value = true
  error.value = ''
  try {
    options.value ??= await getOptions()
    const data = await getSchool(String(route.params.code), province.value, track.value)
    if (own !== version) return
    detail.value = data
    year.value = data.groups[0]?.year ?? 0
    document.title = `${data.profile.name} · 方桌`
  } catch (e) { if (own === version) error.value = e instanceof Error ? e.message : '院校信息加载失败' } finally { if (own === version) loading.value = false }
}
watch(() => [route.params.code, province.value, track.value], () => { if (route.name === 'gaokao-school') void load() }, { immediate: true })
onBeforeUnmount(() => { version++ }) // 走了以后才回来的，不改别的页面的标题
const change = (patch: Record<string, string>) => router.replace({ query: { ...route.query, ...patch } })
/** 之前选的留着，一起去比；满 3 所就换下最早选的，说一声 */
function compare() {
  const { code, name } = detail.value!.profile
  const list = [...reports.picked.filter((s) => s.code !== code), { code, name }], out = list.length > 3 ? list.shift() : null
  if (out) toast.success(`最多比 3 所，换下了最早选的${out.name || '那所'}`, { duration: 4000 })
  reports.picked = list
  void router.push(`/gaokao/compare?codes=${list.map((s) => s.code).join(',')}&province=${province.value}&track=${detail.value!.track}`)
}
function ask() {
  ui.draft = `我是${province.value}${years.value[0] ?? 2026}年${detail.value!.track}考生${rank.value ? `，位次 ${rank.value}` : ''}，想报考${detail.value!.profile.name}，介绍一下它在本省的投档情况和报考风险。`
  void router.push('/chat')
}
</script>

<template>
  <div class="page">
    <GaokaoNav :title="detail?.profile.name ?? '院校详情'" />
    <EmptyState v-if="error" :icon="School" title="加载失败" :description="error"><UiButton variant="primary" @click="load">重试</UiButton></EmptyState>
    <div v-else-if="!detail" class="skeleton" style="height: 360px" />
    <template v-else>
      <section class="card info">
        <div class="facts">
          <SchoolTags :tags="tagsOf(detail.profile)" />
          <p>{{ [detail.profile.province === detail.profile.city.replace('市', '') ? detail.profile.city : `${detail.profile.province} ${detail.profile.city}`, detail.profile.category, detail.profile.ownership, detail.profile.level].join(' · ') }}</p>
          <small>主管部门：{{ detail.profile.department || '未标注' }}</small>
        </div>
        <div class="acts">
          <UiButton size="sm" @click="ask"><Sparkles :size="14" />问方糖</UiButton>
          <UiButton size="sm" @click="compare"><ArrowLeftRight :size="14" />加入对比</UiButton>
          <a class="chip" :href="safeUrl(detail.official_url)" target="_blank" rel="noopener noreferrer">阳光高考官方页<ExternalLink :size="14" /></a>
        </div>
      </section>
      <div class="picks">
        <UiSelect :model-value="province" label="考生省份" :options="(options?.provinces ?? [province]).map((value) => ({ value, label: value }))" @update:model-value="change({ province: $event })" />
        <SegmentedControl v-if="detail.tracks.length > 1" :model-value="detail.track" label="科类" :options="detail.tracks.map((t) => ({ value: t, label: t }))" @update:model-value="change({ track: $event })" />
      </div>
      <EmptyState v-if="!detail.groups.length" :icon="School" title="本省暂未收录这所学校" description="换个省份看看，或到阳光高考查询官方信息。" />
      <template v-else>
        <section class="card block"><h2>{{ province }}投档走势</h2><p>只统计普通专业组；线越往上越难考。</p><TrendChart :series="[{ name: detail.profile.name, trend: detail.trend }]" :rank="rank" /><small v-if="detail.trend.length < 3">目前只收录 {{ detail.trend.length }} 年数据，走势仅供参考。</small></section>
        <section class="card block">
          <div class="bar"><h2>专业组投档线</h2><SegmentedControl v-if="years.length > 1" v-model="year" small label="年份" :options="years.map((y) => ({ value: y, label: `${y}` }))" /></div>
          <ul class="groups" :class="{ stale: loading }">
            <li v-for="(g, i) in groups" :key="i">
              <div><b>{{ g.major_name || g.group_name || '院校投档线' }}</b><small>{{ [g.batch, g.subject_requirements, g.flags?.join('、'), g.tie_breaker].filter(Boolean).join(' · ') }}</small></div>
              <span class="num"><b>{{ g.min_score ?? '—' }}{{ g.open_ended ? '+' : '' }}</b><small>最低分</small></span>
              <span class="num"><b>{{ fmt(g.min_rank) }}</b><small>{{ g.data_quality === '换算位次' ? '换算位次' : '最低位次' }}</small></span>
              <span class="num"><b>{{ g.plan_count ?? '—' }}</b><small>计划</small></span>
            </li>
          </ul>
        </section>
      </template>
      <p class="note">{{ detail.disclaimer }}</p>
    </template>
  </div>
</template>

<style scoped>
.info { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; padding: 18px 20px; }
.facts p { margin-top: 11px; color: var(--text-h); font-size: 15px; }
.acts { display: flex; flex-wrap: wrap; gap: 11px; }
.acts .chip { text-decoration: none; border-radius: 10px; border-image-width: 10px; font-weight: 550; }
.picks { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; }
.picks .ui-select { min-width: 120px; }
.block { margin-bottom: 14px; padding: 18px 20px; }
.block > p { margin: 5px 0 16px; font-size: 14px; }
h2 { font-size: 15.5px; font-weight: 800; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.groups { margin: 0; padding: 0; list-style: none; }
.stale { opacity: .5; }
.groups li { display: grid; grid-template-columns: minmax(0, 1fr) 80px 100px 60px; align-items: center; gap: 14px; padding: 13px 0; border-top: 1px dashed var(--border-strong); }
.groups b { display: block; color: var(--text-h); font-size: 15px; font-weight: 600; }
.groups span { text-align: right; }
small { font-size: 12.5px; color: var(--text); }
.note { margin-top: 8px; font-size: 12.5px; color: var(--text-faint); }
@media (max-width: 640px) { .block { padding: 15px; } .groups li { grid-template-columns: repeat(3, 1fr); } .groups li > div { grid-column: 1 / -1; } .groups span { text-align: left; } }
</style>
