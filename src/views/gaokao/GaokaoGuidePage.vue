<script setup lang="ts">
import { ChevronDown, MapPin, SlidersHorizontal } from 'lucide-vue-next'
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getBands, getGuide, getOptions, type BandTable, type Options } from '../../api/gaokao'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { tracksWithSchools } from '../../components/gaokao/tracks'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import GuideExtras from '../../components/gaokao/GuideExtras.vue'
import RankRuler from '../../components/gaokao/RankRuler.vue'
import RegionPicker from '../../components/gaokao/RegionPicker.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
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

/** 字面就是值的选项 */
const asIs = (list: string[]) => list.map((value) => ({ value, label: value }))
const tracks = computed(() => tracksWithSchools(options.value, form.province))
const years = computed(() => Object.keys(options.value?.province_reference_batches[form.province] ?? {}).map(Number).sort((a, b) => b - a))
const batches = computed(() => options.value?.province_reference_batches[form.province]?.[String(form.year)] ?? [])
const canUseScore = computed(() => !!options.value?.province_score_band_years[form.province]?.length)
const latestBand = computed(() => bands.value?.years.find((y) => y.bands.length))
const rankFromScore = computed(() => {
  if (metric.value !== 'score' || !form.score || !latestBand.value) return null
  return rankAt(latestBand.value.bands, form.score)?.end ?? null
})
const liveRank = computed(() => (metric.value === 'rank' ? form.rank : rankFromScore.value))

/** 系统替考生定下的年份和批次：和它不一样的才算自己选过 */
const usual = reactive({ year: blank().year, batch: blank().batch })
/** 换省份后让科类、年份、批次落到该省真实存在的选项上。 */
function settle() {
  if (!tracks.value.includes(form.track)) form.track = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''
  if (!years.value.includes(form.year)) form.year = usual.year = years.value[0] ?? 2026
  if (!batches.value.includes(form.batch)) {
    form.batch = usual.batch = batches.value.find((b) => b.includes('B段')) ?? batches.value.find((b) => b.includes('本科') && !b.includes('提前')) ?? batches.value[0] ?? '本科普通批'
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
    void prefill()
  } catch (e) {
    failed.value = e instanceof Error ? e.message : '查询选项加载失败'
  }
}
onMounted(init)
// ---- 云端志愿表里记着上次查询用的省份、科类、位次：先替他填上。自己动过任何一样就不再插手 ----
let touched = false
const touch = () => { touched = true }
async function prefill() {
  const who = auth.who
  try { await volunteer.load() } catch { return /* 取不到就自己填 */ }
  const p = volunteer.current?.profile, province = p?.candidate_province
  if (touched || who !== auth.who || !p || !province || !options.value?.provinces.includes(province)) return
  touched = true
  form.province = province
  if (p.track && tracks.value.includes(p.track)) form.track = p.track
  settle()
  form.rank = p.rank || undefined
  form.score = p.score || undefined
  if (!p.rank && p.score && canUseScore.value) metric.value = 'score'
}
// 页面留在内存里：换了人登录、或者头一次没取到的，再进来时补上
onActivated(() => { if (options.value) void prefill() })
// 页面会保留在内存里：退出、换人后清掉填过的位次，不留给下一个登录的人
const auth = useAuthStore()
watch(() => auth.who, () => { touched = false; Object.assign(form, blank()); Object.assign(usual, { year: form.year, batch: form.batch }); metric.value = 'rank'; if (options.value) settle() })

// ---- 手机上的抽屉：地区和其余条件不占正页，入口上写明选了几项、现在是什么 ----
const drawer = ref<'region' | 'extras' | ''>('')
const gates = computed(() => [
  { id: 'region' as const, icon: MapPin, name: '想去哪里读', count: form.regions.length, now: form.regions.join('、') || '不选就是全国' },
  {
    id: 'extras' as const, icon: SlidersHorizontal, name: '更多条件',
    count: [form.year !== usual.year, form.batch !== usual.batch, !!form.keywords.trim(), !form.excludeSpecial].filter(Boolean).length,
    now: [form.keywords.trim(), form.excludeSpecial ? '' : '含专项', form.batch, `${form.year} 年`].filter(Boolean).join(' · '),
  },
])
const grade = ref<HTMLInputElement | null>(null)
/** 成绩没填好时抽屉可能正盖在上面：先收起来，把人带到出错的那一格 */
async function reveal() {
  if (!drawer.value) return
  drawer.value = ''
  await nextTick()
  grade.value?.focus()
  grade.value?.reportValidity()
}
// 抽屉挂在 body 上，页面留在内存里时不会跟着走
onDeactivated(() => { drawer.value = '' })

/** 当年 8 月起，新填表的就是下一届考生了 */
function nextExamYear(now = new Date()) { return now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear() }

let controller: AbortController | null = null
const cancel = () => { controller?.abort(); controller = null; loading.value = false }
onDeactivated(cancel)
onBeforeUnmount(cancel)

async function submit() {
  if (loading.value) return
  const value = metric.value === 'rank' ? form.rank : form.score
  if (!value || value < 1) { void reveal(); return toast.error(metric.value === 'rank' ? '请填写省内位次' : '请填写高考分数') }
  cancel()
  const own = (controller = new AbortController())
  loading.value = true
  try {
    reports.gaokao = await getGuide({
      candidate_province: form.province, school_provinces: form.regions, candidate_year: Math.max(nextExamYear(), form.year + 1), reference_year: form.year,
      track: form.track, rank: metric.value === 'rank' ? form.rank : undefined, score: metric.value === 'score' ? form.score : undefined,
      batch: form.batch, keywords: form.keywords.trim(), exclude_special: form.excludeSpecial, limit: 100, history_years: 1, sort_by: 'smart',
    }, own.signal)
    drawer.value = ''
    void router.push('/gaokao/result')
  } catch (e) {
    if (!own.signal.aborted) toast.error(e instanceof Error ? e.message : '查询失败，请稍后重试')
  } finally {
    if (controller === own) { loading.value = false; controller = null }
  }
}
</script>

<template>
  <div class="page fit-page">
    <GaokaoNav fit title="高考志愿工作台" lead="用往年同省、同科类的官方投档位次，看看哪些学校在你的射程里。" />
    <div v-if="failed" class="card failed" role="alert"><p>{{ failed }}</p><UiButton size="sm" @click="init">重新加载</UiButton></div>
    <form id="gaokao-guide" class="layout" @submit.prevent="submit" @invalid.capture="reveal" @input.capture="touch">
      <section class="card main" aria-label="报考信息">
        <div class="two base">
          <div><span class="field-label" aria-hidden="true">高考所在省份</span>
            <UiSelect v-model="form.province" label="高考所在省份" :options="asIs(options?.provinces ?? [form.province])" /></div>
          <div><span class="field-label" aria-hidden="true">科类</span>
            <UiSelect v-model="form.track" label="科类" :options="asIs(tracks)" :disabled="!options" /></div>
        </div>
        <div class="grade">
          <div class="metric"><span class="field-label" id="metric-label">我的成绩</span>
            <SegmentedControl :model-value="metric" small label="按位次或分数" :options="[{ value: 'rank', label: '省内位次' }, { value: 'score', label: '高考分数', disabled: !canUseScore }]" @update:model-value="metric = $event; touch()" /></div>
          <input v-if="metric === 'rank'" ref="grade" v-model.number="form.rank" class="input big num" type="number" inputmode="numeric" min="1" max="2000000" placeholder="例如 38000" aria-labelledby="metric-label" />
          <input v-else ref="grade" v-model.number="form.score" class="input big num" type="number" inputmode="numeric" min="1" max="900" placeholder="例如 590" aria-labelledby="metric-label" />
          <p class="tip">
            <template v-if="!canUseScore">{{ form.province }}暂未收录一分一段表，请填位次；投档表若只有分数，结果会按分数展示。</template>
            <template v-else-if="metric === 'rank'">位次比分数更准，成绩单或省考试院网站可以查到。</template>
            <template v-else-if="rankFromScore">按 {{ latestBand?.year }} 年一分一段表，约为第 {{ fmt(rankFromScore) }} 名。</template>
            <template v-else>会按最近一年的一分一段表换算成位次。</template>
          </p>
        </div>
        <RankRuler :rank="liveRank" />
        <UiSwitch v-model="form.excludeSpecial" class="onpage" label="排除中外合作、预科与专项计划" description="它们的门槛偏低，混进来会把学校的档位拉歪" />
        <button class="more onpage" type="button" :aria-expanded="more" @click="more = !more"><SlidersHorizontal :size="16" />批次、参考年份、关键词<ChevronDown :size="16" :class="{ flip: more }" /></button>
        <GuideExtras v-if="more" v-model:batch="form.batch" v-model:year="form.year" v-model:keywords="form.keywords" class="extra onpage" :batches="batches" :years="years" />
        <div class="gates">
          <button v-for="g in gates" :key="g.id" type="button" class="gate" aria-haspopup="dialog" @click="drawer = g.id"><component :is="g.icon" :size="17" /><b>{{ g.name }}<i v-if="g.count" class="num" :aria-label="`已选 ${g.count} 项`">{{ g.count }}</i></b><small>{{ g.now }}</small></button>
        </div>
      </section>
      <aside class="card side" aria-label="目标地区">
        <div class="side-head"><h2>想去哪里读</h2><button v-if="form.regions.length" type="button" @click="form.regions = []">清空</button></div>
        <p>{{ form.regions.length ? `已选 ${form.regions.length} 个地区` : '不选就是全国' }}</p>
        <RegionPicker v-model="form.regions" />
      </aside>
      <div class="submit"><UiButton type="submit" variant="primary" size="lg" block :loading="loading" :disabled="!options">看看能上哪些学校</UiButton></div>
    </form>

    <BaseDialog :open="!!drawer" :title="drawer === 'region' ? `想去哪里读，${form.regions.length ? `已选 ${form.regions.length} 个` : '不选就是全国'}` : '更多条件'" @close="drawer = ''">
      <RegionPicker v-if="drawer === 'region'" v-model="form.regions" />
      <div v-else class="sheet">
        <GuideExtras v-model:batch="form.batch" v-model:year="form.year" v-model:keywords="form.keywords" :batches="batches" :years="years" form="gaokao-guide" />
        <UiSwitch v-model="form.excludeSpecial" label="排除中外合作、预科与专项计划" description="它们的门槛偏低，混进来会把学校的档位拉歪" />
      </div>
      <template #footer><div class="foot"><UiButton v-if="drawer === 'region' && form.regions.length" variant="ghost" @click="form.regions = []">清空</UiButton><UiButton @click="drawer = ''">选好了</UiButton><UiButton type="submit" form="gaokao-guide" variant="primary" :loading="loading" :disabled="!options">看看能上哪些学校</UiButton></div></template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.main { display: grid; gap: 18px; padding: 20px; }
.side { padding: 20px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 13px; }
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
.submit { grid-column: 1; }
.failed { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; padding: 14px 18px; color: var(--danger); }
@media (max-width: 860px) { .layout { grid-template-columns: minmax(0, 1fr); } .main, .side { padding: 15px; } }
/* 窄屏提交栏贴底通栏。滚动容器已经让出了底栏的高度，这里再加一遍就会悬在半空；负边距抵消页面内边距，滚到页尾也不留缝 */
@media (max-width: 860px) {
  .submit { --x: 20px; --end: 44px; position: sticky; z-index: 5; bottom: calc(-1 * var(--safe-b)); margin: 0 calc(-1 * max(var(--x), env(safe-area-inset-right))) calc(-1 * (var(--end) + var(--safe-b))) calc(-1 * max(var(--x), env(safe-area-inset-left))); padding: 10px max(var(--x), env(safe-area-inset-right)) calc(10px + var(--safe-b)) max(var(--x), env(safe-area-inset-left)); border-top: 1px solid var(--border); background: var(--glass); backdrop-filter: blur(14px) saturate(1.25); }
}
/* 有底部标签栏时，安全区由标签栏让开，提交栏紧贴在它上面 */
@media (max-width: 767px) { .submit { --x: 15px; --end: 26px; bottom: 0; margin-bottom: calc(-1 * var(--end)); padding-bottom: 10px; } }
/* 手机：正页只留必填的，地区和其余条件进抽屉。版面只按宽度分，键盘弹起、高度骤减时不会换掉正在填的那一格 */
.gates { display: none; }
@media (max-width: 767px) {
  /* 切换条的按钮本来是 38px，手机上补到 40px */
  .fit-page :deep(.segmented button) { min-height: 40px; }
  .side, .main > .onpage { display: none; }
  .gates { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .gate { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 2px 7px; min-height: 56px; padding: 8px 11px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); text-align: left; box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .gate:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
  .gate b { display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 700; line-height: 1.35; white-space: nowrap; } .gate small { grid-column: 1 / -1; overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
  .gate i { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-solid); color: var(--on-accent); font-size: 11px; font-style: normal; line-height: 18px; text-align: center; }
}
.sheet { display: grid; gap: 16px; }
.foot { display: flex; gap: 10px; } .foot > * { padding-inline: 15px; } .foot > :last-child { flex: 1; min-width: 0; }
/* 手机一屏：成绩的两种填法和输入框并成一行，剩下的高度匀给各块之间；提交按钮不用再浮着，就在页尾 */
@media (max-width: 767px) and (min-height: 600px) {
  .failed { flex: none; margin-bottom: 10px; padding: 8px 13px; }
  .layout { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: stretch; gap: 11px; }
  .main { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 11px; padding: 12px 13px; overflow: hidden auto; } .main > * { flex: none; }
  .base .field-label { margin-bottom: 5px; } .tip { margin-top: 8px; font-size: 12.5px; line-height: 1.5; }
  .submit { flex: none; position: static; margin: 0; padding: 0; border: 0; background: none; backdrop-filter: none; }
  /* 尺子上已经写着冲稳保，下面只留同色的区间，三段才排得进一行 */
  .main :deep(.ruler:not(.blank)) { padding-top: 34px; } .main :deep(.track) { height: 38px; } .main :deep(.zone) { padding-bottom: 6px; }
  .main :deep(figcaption) { justify-content: space-between; gap: 4px 6px; margin-top: 12px; font-size: 12px; } .main :deep(figcaption > [class^='tier-']) { color: var(--tier); font-size: 11px; letter-spacing: -.03em; } .main :deep(figcaption b) { display: none; }
}
/* 宽裕时两个入口各占一行，选了什么看得更全 */
@media (max-width: 767px) and (min-height: 860px) { .gates { grid-template-columns: minmax(0, 1fr); } }
/* 紧张时成绩的两种填法和输入框并成一行 */
@media (max-width: 767px) and (min-height: 600px) and (max-height: 759px) {
  .main { gap: 9px; }
  .grade { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 7px 10px; } .metric { margin: 0; } .metric .field-label { display: none; }
  .big { min-height: 49px; padding: 6px 12px; font-size: 22px; } .big::placeholder { font-size: 16px; } .tip { grid-column: 1 / -1; margin: 0; font-size: 12px; }
}
</style>
