<script setup lang="ts">
import { ArrowLeftRight, Calculator } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { getBands, getOptions, type BandTable, type Options } from '../../api/gaokao'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import WoodSlider from '../../components/gaokao/WoodSlider.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiSelect from '../../components/ui/UiSelect.vue'
import { toast } from '../../composables/useToast'
import { fmt, rankAt, scoreAt } from '../../utils/gaokao'

const options = ref<Options | null>(null)
const table = ref<BandTable | null>(null)
const error = ref('')
const province = ref('四川')
const track = ref('')
const year = ref(0)
const score = ref(560)
const provinces = computed(() => (options.value?.provinces ?? []).filter((p) => options.value?.province_score_band_years[p]?.length))
const missing = computed(() => (options.value?.provinces ?? []).filter((p) => !provinces.value.includes(p)))
const tracks = computed(() => options.value?.province_tracks[province.value] ?? [])
const years = computed(() => table.value?.years.filter((y) => y.bands.length) ?? [])
const base = computed(() => years.value.find((y) => y.year === year.value) ?? years.value[0])
const range = computed(() => ({ max: base.value?.bands[0]?.[0] ?? 750, min: base.value?.bands.at(-1)?.[0] ?? 100 }))
const place = computed(() => (base.value ? rankAt(base.value.bands, score.value) : null))
const same = computed(() => base.value?.bands.find((b) => b[0] === score.value)?.[1])
const lines = computed(() => (base.value?.cutoffs ?? []).map((c) => ({ ...c, gap: score.value - c.score })))
/** 直尺上的刻线：批次线、特控线，都来自当年公布的分数线 */
const rulerMarks = computed(() => (base.value?.cutoffs ?? []).map((c) => ({ value: c.score, name: c.label })))
const equal = computed(() => years.value.map((y) => {
  const s = place.value ? scoreAt(y.bands, place.value.end) : null
  const special = y.cutoffs.find((c) => c.type === 'special')
  return { year: y.year, track: y.track, score: s, gap: s !== null && special ? s - special.score : null }
}))
/** 分布曲线：每分人数，标出当前分数的位置。 */
const curve = computed(() => {
  const bands = base.value?.bands
  if (!bands || bands.length < 2) return null // 只有一档时画不出曲线
  const body = bands.slice(1), { max, min } = range.value
  const peak = Math.max(...body.map((b) => b[1]), 1)
  const x = (s: number) => ((s - min) / (max - min || 1)) * 100
  const pts = [...body].reverse().map((b) => `${x(b[0]).toFixed(2)},${(58 - (b[1] / peak) * 54).toFixed(2)}`)
  return { line: `M${pts.join('L')}`, area: `M${x(body.at(-1)![0])},60L${pts.join('L')}L${x(body[0]![0])},60Z`, x: x(Math.min(max, Math.max(min, score.value))) }
})

/** 手机上下半页一次只看一样：距控制线，或换到其他年份。电脑上两块都摆着 */
const view = ref<'lines' | 'years'>('lines')

/** 快速切换省份、科类时只认最后一次请求 */
let request = 0
async function load() {
  const own = ++request
  error.value = ''
  try {
    const next = await getBands(province.value, track.value)
    if (own !== request) return
    table.value = next
    year.value = years.value[0]?.year ?? 0
    const special = base.value?.cutoffs.find((c) => c.type === 'special')?.score
    score.value = Math.min(range.value.max, Math.max(range.value.min, special ? special + 40 : score.value))
  } catch (e) { if (own === request) error.value = e instanceof Error ? e.message : '换算表加载失败' }
}
async function init() {
  error.value = ''
  try {
    options.value = await getOptions()
    if (!provinces.value.includes(province.value)) province.value = provinces.value[0] ?? province.value
    track.value = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''
  } catch (e) { error.value = e instanceof Error ? e.message : '换算表加载失败' }
}
watch([province, track], ([p, t], [oldP]) => {
  if (p !== oldP && !tracks.value.includes(t)) { track.value = tracks.value.includes('物理类') ? '物理类' : tracks.value[0] ?? ''; return }
  if (t) void load()
})
onMounted(init)
function onRank(event: Event) {
  const input = event.target as HTMLInputElement, value = Number(input.value), last = base.value?.bands.at(-1)?.[2]
  const s = base.value && value > 0 ? scoreAt(base.value.bands, value) : null
  if (s !== null) { score.value = s; return }
  if (last && value > last) toast.error(`${base.value!.year} 年的一分一段表只到第 ${fmt(last)} 名，填小一点的位次`)
  input.value = String(place.value?.end ?? '')
}
</script>

<template>
  <div class="page fit-page">
    <GaokaoNav fit title="分数位次换算" lead="拖动滑块，看这个分数排第几、超线多少、放在别的年份等于多少分。" />
    <EmptyState v-if="error" :icon="Calculator" title="加载失败" :description="error"><UiButton variant="primary" @click="options ? load() : init()">重试</UiButton></EmptyState>
    <div v-else class="layout">
      <section class="card main">
        <div class="picks">
          <UiSelect v-model="province" label="省份" :options="provinces.map((value) => ({ value, label: value }))" />
          <UiSelect v-model="track" label="科类" :options="tracks.map((value) => ({ value, label: value }))" />
          <UiSelect v-model="year" label="年份" :options="years.map((y) => ({ value: y.year, label: `${y.year} 年` }))" />
        </div>
        <div class="pair">
          <label><span class="field-label">分数</span><input v-model.number="score" class="input big num" type="number" inputmode="numeric" :min="range.min" :max="range.max" /></label>
          <ArrowLeftRight class="eq" :size="20" aria-hidden="true" />
          <label><span class="field-label">位次<span class="aside">（全省第几名）</span></span><input class="input big num" type="number" inputmode="numeric" min="1" :value="place?.end" @change="onRank" /></label>
        </div>
        <div class="dist">
          <svg v-if="curve" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path :d="curve.area" class="area" /><path :d="curve.line" class="line" /></svg>
          <i v-if="curve" :style="{ left: `${curve.x}%` }" />
          <WoodSlider v-model="score" :min="range.min" :max="range.max" :label="`分数 ${score}`" :marks="rulerMarks" />
          <div class="ends num"><span>{{ range.min }}</span><span>每分人数分布</span><span>{{ range.max }}</span></div>
        </div>
        <p v-if="place" class="say"><span class="aside">{{ base?.year }} 年{{ province }}{{ base?.track }} <b class="num">{{ score }}</b> 分，</span>排在第 <b class="num"><RollingNumber :value="place.start" :format="fmt" /><template v-if="place.start !== place.end"> – <RollingNumber :value="place.end" :format="fmt" /></template></b> 名<template v-if="same">，同分 {{ fmt(same) }} 人</template>。</p>
      </section>
      <SegmentedControl v-model="view" class="switcher" block label="下面看什么" :options="[{ value: 'lines', label: '距控制线' }, { value: 'years', label: '换到其他年份' }]" />
      <div class="more">
        <section class="card" :class="{ off: view !== 'lines' }">
          <h2>距各条控制线</h2>
          <ul v-if="lines.length" class="cuts"><li v-for="c in lines" :key="c.label"><span>{{ c.label }}<small class="num">{{ c.score }} 分</small></span><b class="num" :class="c.gap >= 0 ? 'up' : 'down'">{{ c.gap >= 0 ? `超 ${c.gap}` : `差 ${-c.gap}` }}</b></li></ul>
          <p v-else class="none">暂未收录 {{ base?.year }} 年控制线</p>
        </section>
        <section class="card" :class="{ off: view !== 'years' }">
          <h2>换到其他年份</h2>
          <ul class="cuts"><li v-for="e in equal" :key="e.year" :class="{ now: e.year === base?.year }"><span>{{ e.year }} 年<small>{{ e.track }}</small></span><b class="num">{{ e.score ?? '—' }}<small v-if="e.gap !== null">{{ e.gap >= 0 ? `超特控线 +${e.gap}` : `差特控线 ${-e.gap}` }}</small></b></li></ul>
          <p class="none">按同一位次换算。目前收录 {{ years.length }} 年数据，年份越多参考价值越高。</p>
        </section>
        <p v-if="missing.length" class="lack">{{ missing.join('、') }}暂未收录官方一分一段表，补齐后会自动出现在这里。</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.card { padding: 20px; }
.more { display: contents; } .switcher { display: none; }
.main { grid-row: span 2; display: grid; gap: 20px; }
.picks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 13px; }
.pair { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 18px; }
.big { min-height: 58px; font-size: 27px; font-weight: 800; letter-spacing: -.02em; }
.eq { margin-bottom: 22px; color: var(--text-faint); }
.dist { position: relative; }
.dist svg { width: 100%; height: 120px; overflow: visible; }
.area { fill: color-mix(in srgb, var(--hue-gaokao) 16%, transparent); }
.line { fill: none; stroke: var(--hue-gaokao); stroke-width: 2; vector-effect: non-scaling-stroke; }
.dist > i { position: absolute; top: 0; width: 2px; height: 120px; border-radius: 2px; background: var(--text-h); }
.ends { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-faint); }
.say { font-size: 14.5px; line-height: 1.7; }
.say b { color: var(--text-h); font-size: 20px; }
h2 { margin-bottom: 8px; font-size: 15px; font-weight: 800; }
.cuts { margin: 0; padding: 0; list-style: none; }
.cuts li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 11px 0; border-bottom: 1px dashed var(--border-strong); font-size: 14px; color: var(--text-h); }
.cuts li:last-child { border: 0; }
.cuts small { margin-left: 8px; font-size: 13px; font-weight: 400; color: var(--text); }
.cuts b { font-size: 18px; }
.up { color: var(--success); }
.down { color: var(--danger); }
.now span { font-weight: 650; }
.none, .lack { font-size: 13px; }
.lack { grid-column: 1 / -1; color: var(--text-faint); }
@media (max-width: 860px) { .layout { grid-template-columns: minmax(0, 1fr); } .card { padding: 15px; } .big { font-size: 24px; min-height: 56px; } .pair { gap: 8px; } }
/* 手机：下半页两块用标签切换，标签就是它们的标题 */
@media (max-width: 767px) {
  /* 切换条的按钮本来是 38px，手机上补到 40px */
  .fit-page :deep(.segmented button) { min-height: 40px; }
  .layout { gap: 11px; } .layout > .switcher { display: flex; } .more { display: grid; grid-template-columns: minmax(0, 1fr); gap: 11px; } .more h2, .more > .off { display: none; }
  .picks { gap: 8px; } .picks :deep(.field) { gap: 4px; padding-inline: 10px 7px; font-size: 15px; } .picks :deep(.caret) { width: 17px; height: 17px; }
}
/* 手机一屏：换算和尺子定在上面，下面的列表自己滚。名字写进输入框里，控制线的牌子压在曲线脚上，省下的高度给列表 */
@media (max-width: 767px) and (min-height: 600px) {
  .layout { --curve: clamp(46px, calc(100dvh - 706px), 120px); flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: stretch; gap: 10px; } .layout > * { flex: none; }
  .card { padding: 11px 13px; } .main { gap: 9px; } .aside { display: none; }
  .pair { align-items: center; } .pair label { position: relative; } .pair .field-label { position: absolute; left: 12px; top: 50%; margin: 0; font-size: 12.5px; line-height: 1; transform: translateY(-50%); }
  .big { min-height: 48px; padding: 6px 8px 6px 46px; font-size: 22px; } .eq { margin: 0; }
  .dist svg, .dist > i { height: var(--curve); } .dist :deep(.ruler) { margin: 7px 0 12px; } .ends { margin-top: -10px; font-size: 11px; line-height: 1.4; } .ends span:nth-child(2) { position: absolute; left: 0; top: 0; }
  .say { font-size: 13px; line-height: 1.5; } .say b { font-size: 16px; }
  .layout > .more { flex: 1; min-height: 0; display: flex; flex-direction: column; margin: 0 calc(-1 * var(--side)) -12px; padding: 0 var(--side) 12px; overflow-y: auto; overscroll-behavior: contain; --side: 15px; } .more > * { flex: none; } .more .card { padding-block: 4px; }
  .cuts li { min-height: 37px; padding: 5px 0; font-size: 13.5px; } .cuts small { font-size: 12px; } .cuts b { font-size: 16px; }
}
@media (max-width: 375px) and (min-height: 600px) { .layout > .more { --side: 12px; } }
</style>
