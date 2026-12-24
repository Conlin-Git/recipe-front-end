<script setup lang="ts">
import { ChevronDown, SlidersHorizontal } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getBands, getGuide, getOptions, type BandTable, type Options } from '../../api/gaokao'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import RankRuler from '../../components/gaokao/RankRuler.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSwitch from '../../components/ui/UiSwitch.vue'
import { toast } from '../../composables/useToast'
import { useAuthStore } from '../../stores/auth'
import { useFeatureResults } from '../../stores/featureResults'
import { useVolunteerStore } from '../../stores/volunteer'
import { fmt, rankAt } from '../../utils/gaokao'

const router = useRouter()
const reports = useFeatureResults()
const volunteer = useVolunteerStore()
const options = ref<Options | null>(null)
const bands = ref<BandTable | null>(null)
const loading = ref(false)
const failed = ref('')
const more = ref(false)
const metric = ref<'rank' | 'score'>('rank')
const blank = () => ({
  province: '四川', track: '', rank: undefined as number | undefined, score: undefined as number | undefined,
  regions: [] as string[], batch: '本科普通批', year: 2026, keywords: '', excludeSpecial: true,
})
const form = reactive(blank())

const tracks = computed(() => options.value?.province_tracks[form.province] ?? [])
const years = computed(() => Object.keys(options.value?.province_reference_batches[form.province] ?? {}).map(Number).sort((a, b) => b - a))
const batches = computed(() => options.value?.province_reference_batches[form.province]?.[String(form.year)] ?? [])
const canUseScore = computed(() => !!options.value?.province_score_band_years[form.province]?.length)
const latestBand = computed(() => bands.value?.years.find((y) => y.bands.length))
const rankFromScore = computed(() => {
  if (metric.value !== 'score' || !form.score || !latestBand.value) return null
  return rankAt(latestBand.value.bands, form.score)?.end ?? null
})
const liveRank = computed(() => (metric.value === 'rank' ? form.rank : rankFromScore.value))

const REGION_GROUPS = [
  ['华北', ['北京', '天津', '河北', '山西', '内蒙古']], ['东北', ['辽宁', '吉林', '黑龙江']], ['华东', ['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东']],
  ['华中', ['河南', '湖北', '湖南']], ['华南', ['广东', '广西', '海南']], ['西南', ['重庆', '四川', '贵州', '云南', '西藏']], ['西北', ['陕西', '甘肃', '青海', '宁夏', '新疆']],
] as const
function toggleRegion(name: string) {
  const at = form.regions.indexOf(name)
  if (at < 0) form.regions.push(name)
  else form.regions.splice(at, 1)
}
function toggleGroup(names: readonly string[]) {
  const all = names.every((n) => form.regions.includes(n))
  form.regions = all ? form.regions.filter((r) => !names.includes(r)) : [...new Set([...form.regions, ...names])]
}

/** 换省份后让科类、年份、批次落到该省真实存在的选项上。 */
function settle() {
  if (!tracks.value.includes(form.track)) form.track = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''
  if (!years.value.includes(form.year)) form.year = years.value[0] ?? 2026
  if (!batches.value.includes(form.batch)) {
    form.batch = batches.value.find((b) => b.includes('B段')) ?? batches.value.find((b) => b.includes('本科') && !b.includes('提前')) ?? batches.value[0] ?? '本科普通批'
  }
  if (!canUseScore.value) metric.value = 'rank'
}
watch(() => [form.province, form.year], settle)
watch(() => [form.province, form.track], async ([province, track]) => {
  bands.value = null
  if (!province || !track || !canUseScore.value) return
  try {
    const table = await getBands(province, track)
    if (form.province === province && form.track === track) bands.value = table
  } catch { /* 换算提示取不到不影响查询，服务端会再算一次 */ }
})

async function init() {
  failed.value = ''
  try {
    options.value = await getOptions()
    settle()
    void volunteer.load().catch(() => {})
  } catch (e) {
    failed.value = e instanceof Error ? e.message : '查询选项加载失败'
  }
}
onMounted(init)
// 页面会保留在内存里：退出登录后清掉填过的位次，不留给下一个登录的人
const auth = useAuthStore()
watch(() => auth.token, (token) => { if (!token) { Object.assign(form, blank()); metric.value = 'rank'; if (options.value) settle() } })

/** 当年 8 月起，新填表的就是下一届考生了 */
function nextExamYear(now = new Date()) { return now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear() }

let controller: AbortController | null = null
const cancel = () => { controller?.abort(); controller = null; loading.value = false }
onDeactivated(cancel)
onBeforeUnmount(cancel)

async function submit() {
  if (loading.value) return
  const value = metric.value === 'rank' ? form.rank : form.score
  if (!value || value < 1) return toast.error(metric.value === 'rank' ? '请填写省内位次' : '请填写高考分数')
  cancel()
  const own = (controller = new AbortController())
  loading.value = true
  try {
    reports.gaokao = await getGuide({
      candidate_province: form.province, school_provinces: form.regions, candidate_year: Math.max(nextExamYear(), form.year + 1), reference_year: form.year,
      track: form.track, rank: metric.value === 'rank' ? form.rank : undefined, score: metric.value === 'score' ? form.score : undefined,
      batch: form.batch, keywords: form.keywords.trim(), exclude_special: form.excludeSpecial, limit: 100, history_years: 5, sort_by: 'smart',
    }, own.signal)
    void router.push('/gaokao/result')
  } catch (e) {
    if (!own.signal.aborted) toast.error(e instanceof Error ? e.message : '查询失败，请稍后重试')
  } finally {
    if (controller === own) { loading.value = false; controller = null }
  }
}
</script>

<template>
  <div class="page">
    <GaokaoNav title="高考志愿工作台" lead="用往年同省、同科类的官方投档位次，看看哪些学校在你的射程里。" />
    <div v-if="failed" class="card failed" role="alert"><p>{{ failed }}</p><UiButton size="sm" @click="init">重新加载</UiButton></div>
    <form class="layout" @submit.prevent="submit">
      <section class="card main" aria-label="报考信息">
        <div class="two">
          <label><span class="field-label">高考所在省份</span>
            <select v-model="form.province" class="input"><option v-for="p in options?.provinces ?? [form.province]" :key="p">{{ p }}</option></select></label>
          <label><span class="field-label">科类</span>
            <select v-model="form.track" class="input" :disabled="!options"><option v-for="t in tracks" :key="t">{{ t }}</option></select></label>
        </div>
        <div>
          <div class="metric"><span class="field-label" id="metric-label">我的成绩</span>
            <SegmentedControl v-model="metric" small label="按位次或分数" :options="[{ value: 'rank', label: '省内位次' }, { value: 'score', label: '高考分数', disabled: !canUseScore }]" /></div>
          <input v-if="metric === 'rank'" v-model.number="form.rank" class="input big num" type="number" inputmode="numeric" min="1" max="2000000" placeholder="例如 38000" aria-labelledby="metric-label" />
          <input v-else v-model.number="form.score" class="input big num" type="number" inputmode="numeric" min="1" max="900" placeholder="例如 590" aria-labelledby="metric-label" />
          <p class="tip">
            <template v-if="!canUseScore">{{ form.province }}暂未收录一分一段表，请填位次；投档表若只有分数，结果会按分数展示。</template>
            <template v-else-if="metric === 'rank'">位次比分数更准，成绩单或省考试院网站可以查到。</template>
            <template v-else-if="rankFromScore">按 {{ latestBand?.year }} 年一分一段表，约为第 {{ fmt(rankFromScore) }} 名。</template>
            <template v-else>会按最近一年的一分一段表换算成位次。</template>
          </p>
        </div>
        <RankRuler :rank="liveRank" />
        <UiSwitch v-model="form.excludeSpecial" label="排除中外合作、预科与专项计划" description="它们的门槛偏低，混进来会把学校的档位拉歪" />
        <button class="more" type="button" :aria-expanded="more" @click="more = !more"><SlidersHorizontal :size="16" />批次、参考年份、关键词<ChevronDown :size="16" :class="{ flip: more }" /></button>
        <div v-if="more" class="two extra">
          <label><span class="field-label">批次</span><select v-model="form.batch" class="input"><option v-for="b in batches" :key="b">{{ b }}</option></select></label>
          <label><span class="field-label">参考哪一年的投档线</span><select v-model.number="form.year" class="input"><option v-for="y in years" :key="y" :value="y">{{ y }} 年</option></select></label>
          <label class="wide"><span class="field-label">院校或专业关键词</span><input v-model="form.keywords" class="input" maxlength="40" placeholder="例如 师范、计算机" /></label>
        </div>
      </section>
      <aside class="card side" aria-label="目标地区">
        <div class="side-head"><h2>想去哪里读</h2><button v-if="form.regions.length" type="button" @click="form.regions = []">清空</button></div>
        <p>{{ form.regions.length ? `已选 ${form.regions.length} 个地区` : '不选就是全国' }}</p>
        <div v-for="[group, names] in REGION_GROUPS" :key="group" class="region">
          <button type="button" class="group" @click="toggleGroup(names)">{{ group }}</button>
          <div><button v-for="n in names" :key="n" type="button" class="chip" :aria-pressed="form.regions.includes(n)" @click="toggleRegion(n)">{{ n }}</button></div>
        </div>
      </aside>
      <div class="submit"><UiButton type="submit" variant="primary" size="lg" block :loading="loading" :disabled="!options">看看能上哪些学校</UiButton></div>
    </form>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.main { display: grid; gap: 18px; padding: 20px; }
.side { padding: 20px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 13px; }
.wide { grid-column: 1 / -1; }
.metric { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.metric .field-label { margin: 0; }
.big { min-height: 60px; font-size: 26px; font-weight: 650; letter-spacing: -.01em; }
.big::placeholder { font-weight: 400; font-size: 20px; }
.tip { margin-top: 11px; font-size: 13px; }
.more { display: flex; align-items: center; gap: 8px; min-height: 44px; border: 0; background: none; color: var(--text-h); font-size: 15px; }
.more svg:last-child { margin-left: auto; transition: transform .3s var(--ease-out); }
.flip { transform: rotate(180deg); }
.extra { margin-top: -8px; }
.side-head { display: flex; align-items: center; justify-content: space-between; }
.side-head h2 { font-size: 15.5px; font-weight: 800; }
.side-head button { min-height: 36px; border: 0; background: none; color: var(--accent); font-size: 14px; }
.side > p { margin: 3px 0 18px; font-size: 14px; }
.region { display: grid; grid-template-columns: 52px 1fr; align-items: start; gap: 8px; padding: 10px 0; }
.region > div { display: flex; flex-wrap: wrap; gap: 9px; }
.group { min-height: 36px; padding: 0; border: 0; background: none; color: var(--text); font-size: 13px; text-align: left; }
.region .chip { min-height: 36px; padding: 0 15px; } @media (pointer: coarse) { .region .chip { min-height: 40px; } }
.submit { grid-column: 1; }
.failed { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; padding: 14px 18px; color: var(--danger); }
@media (max-width: 860px) { .layout { grid-template-columns: minmax(0, 1fr); } .main, .side { padding: 15px; } }
/* 窄屏提交栏贴底通栏。滚动容器已经让出了底栏的高度，这里再加一遍就会悬在半空；负边距抵消页面内边距，滚到页尾也不留缝 */
@media (max-width: 860px) {
  .submit { --x: 20px; --end: 44px; position: sticky; z-index: 5; bottom: calc(-1 * var(--safe-b)); margin: 0 calc(-1 * max(var(--x), env(safe-area-inset-right))) calc(-1 * (var(--end) + var(--safe-b))) calc(-1 * max(var(--x), env(safe-area-inset-left))); padding: 10px max(var(--x), env(safe-area-inset-right)) calc(10px + var(--safe-b)) max(var(--x), env(safe-area-inset-left)); border-top: 1px solid var(--border); background: var(--glass); backdrop-filter: blur(14px) saturate(1.25); }
}
/* 有底部标签栏时，安全区由标签栏让开，提交栏紧贴在它上面 */
@media (max-width: 767px) { .submit { --x: 15px; --end: 26px; bottom: 0; margin-bottom: calc(-1 * var(--end)); padding-bottom: 10px; } }
</style>
