<script setup lang="ts">
import { Check, ChevronDown, FileSpreadsheet, ListOrdered, Pencil, Plus, Sparkles } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { MAIN_TIERS, type GroupLine, type MainTier, type SchoolRow, type VolunteerProfile } from '../../api/gaokao'
import BaseDialog from '../../components/common/BaseDialog.vue'
import GaokaoNav from '../../components/gaokao/GaokaoNav.vue'
import RankRuler from '../../components/gaokao/RankRuler.vue'
import SchoolTags from '../../components/gaokao/SchoolTags.vue'
import VolunteerPanel from '../../components/gaokao/VolunteerPanel.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { toast } from '../../composables/useToast'
import { useVolunteerActions } from '../../composables/useVolunteerActions'
import { play } from '../../design-system/sound'
import { useFeatureResults } from '../../stores/featureResults'
import { useUiStore } from '../../stores/ui'
import { useVolunteerStore } from '../../stores/volunteer'
import { fmt, tagsOf, tierRange, toVolunteer } from '../../utils/gaokao'
import { safeUrl } from '../../utils/url'

const PAGE = 20
const router = useRouter()
const reports = useFeatureResults()
const volunteer = useVolunteerStore()
const ui = useUiStore()
const { busy, done, run, askAi } = useVolunteerActions()
const result = computed(() => reports.gaokao)
const tier = ref<MainTier>('稳')
const shown = ref(PAGE)
const opened = ref(new Set<string>())
const drawer = ref(false)
const filters = reactive({ level: 'all', category: '', city: '', publicOnly: false, sort: 'fit' })
const hints: Record<MainTier, string> = { 冲: '门槛略高于你的位次，值得放几个在最前面', 稳: '与你的位次接近，是志愿表的主体', 保: '门槛明显低于你的位次，用来兜底' }

const rank = computed(() => result.value?.profile.rank ?? result.value?.profile.resolved_rank ?? null)
const counts = computed(() => result.value?.summary.tier_counts)
const scoreOnly = computed(() => !!result.value && !MAIN_TIERS.some((t) => counts.value?.[t]))
const key = (s: SchoolRow) => s.school_code ?? `${s.university_name}-${s.school_province}`

watch(result, () => {
  tier.value = (['稳', '保', '冲'] as const).find((t) => counts.value?.[t]) ?? '稳'
  opened.value = new Set()
  Object.assign(filters, { level: 'all', category: '', city: '', publicOnly: false, sort: 'fit' })
  void volunteer.load().catch(() => {})
}, { immediate: true })
watch([tier, filters], () => { shown.value = PAGE })

const inTier = computed(() => (result.value?.school_recommendations ?? []).filter((s) => s.tier === tier.value))
const unique = (pick: (s: SchoolRow) => string | undefined) => [...new Set(inTier.value.map(pick).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'zh'))
const categories = computed(() => unique((s) => s.category))
const regions = computed(() => unique((s) => s.school_province))
const filtered = computed(() => {
  const list = inTier.value.filter((s) =>
    (filters.level === 'all' || (filters.level === '985' && s.is_985) || (filters.level === '211' && s.is_211) || (filters.level === 'double' && s.is_double_first))
    && (!filters.category || s.category === filters.category) && (!filters.city || s.school_province === filters.city)
    && (!filters.publicOnly || s.ownership === '公办'))
  if (filters.sort === 'gap') return [...list].sort((a, b) => Math.abs(a.rank_gap ?? 1e9) - Math.abs(b.rank_gap ?? 1e9))
  if (filters.sort === 'rank') return [...list].sort((a, b) => (a.comparison_rank ?? 1e9) - (b.comparison_rank ?? 1e9))
  if (filters.sort === 'plan') return [...list].sort((a, b) => (b.plan_total ?? 0) - (a.plan_total ?? 0))
  return list
})
const visible = computed(() => filtered.value.slice(0, shown.value))
const marks = computed(() => filtered.value.filter((s) => s.comparison_rank).map((s) => ({ rank: s.comparison_rank!, label: s.university_name })))
const profile = computed(() => result.value?.profile)
/** 门槛高低：在自己可报范围里的位置，越满越难考。对数刻度，与上方标尺一致。 */
function height(s: SchoolRow) {
  if (!rank.value || !s.comparison_rank) return 0
  const { from, safe } = tierRange(rank.value)
  const lo = Math.log(from * 0.9), hi = Math.log(safe * 1.06)
  return Math.round(Math.min(100, Math.max(4, 100 - ((Math.log(s.comparison_rank) - lo) / (hi - lo)) * 100)))
}

function toggle(s: SchoolRow) {
  const next = new Set(opened.value)
  if (!next.delete(key(s))) next.add(key(s))
  opened.value = next
}
const gapText = (gap?: number) => (gap === undefined ? '' : gap > 0 ? `领先 ${fmt(gap)} 位` : gap < 0 ? `差 ${fmt(-gap)} 位` : '正好持平')
const groupTitle = (g?: GroupLine) => (g ? g.major_name || g.group_name || (g.group_code ? `专业组 ${g.group_code}` : '院校投档线') : '')
const has = (s: SchoolRow, g?: GroupLine) => volunteer.ids.has(toVolunteer(s, g).id)
function add(s: SchoolRow, g?: GroupLine) {
  const p = result.value!.profile
  const profile: VolunteerProfile = { candidate_province: p.candidate_province, track: p.track, batch: p.batch, reference_year: p.reference_year, candidate_year: p.candidate_year }
  if (rank.value) profile.rank = rank.value
  if (p.score) profile.score = p.score
  play(has(s, g) ? 'slide' : 'pop')
  volunteer.add(toVolunteer(s, g), profile).catch((e) => toast.error(e instanceof Error ? e.message : '加入失败，请重试'))
}
function askSchool(s: SchoolRow) {
  const p = result.value!.profile
  ui.draft = `我是${p.candidate_province}${p.reference_year}年${p.track}考生，位次 ${rank.value ?? '未知'}，想报考${s.university_name}，帮我分析各专业组的机会和风险。`
  void router.push('/chat')
}
</script>

<template>
  <div class="page">
    <GaokaoNav title="志愿参考结果" />
    <EmptyState v-if="!result" :icon="ListOrdered" title="先填一下报考信息" description="结果只保存在当前页面，刷新后需要重新查询。"><UiButton variant="primary" @click="router.push('/gaokao')">去填写</UiButton></EmptyState>
    <div v-else class="layout">
      <section class="results" aria-label="推荐院校">
        <div class="card top">
          <div class="cond"><span class="tag">{{ profile!.candidate_province }} · {{ profile!.track }}</span><span class="tag plain">{{ profile!.batch }}</span><span v-if="profile!.score" class="big num">{{ profile!.score }} 分</span><span v-if="rank" class="tag plain num">{{ profile!.rank ? '省内位次' : '约第' }} <b>{{ fmt(rank) }}</b>{{ profile!.rank ? '' : ' 名' }}</span><UiButton size="sm" variant="ghost" @click="router.push('/gaokao')"><Pencil :size="14" />修改</UiButton></div>
          <RankRuler v-if="!scoreOnly" :rank="rank" :marks="marks" />
        </div>
        <p v-for="w in result.warnings" :key="w" class="warn" role="note">{{ w }}</p>

        <template v-if="!scoreOnly">
          <SegmentedControl v-model="tier" block label="冲稳保档位" :options="MAIN_TIERS.map((t) => ({ value: t, label: t, count: counts?.[t] ?? 0 }))" />
          <p class="hint">{{ hints[tier] }}<template v-if="(counts?.[tier] ?? 0) > inTier.length">，先列出最值得看的 {{ inTier.length }} 所</template></p>
          <div class="filters">
            <select v-model="filters.level" class="chip" aria-label="院校层次"><option value="all">全部层次</option><option value="985">985</option><option value="211">211</option><option value="double">双一流</option></select>
            <select v-model="filters.category" class="chip" aria-label="院校类型"><option value="">全部类型</option><option v-for="c in categories" :key="c">{{ c }}</option></select>
            <select v-model="filters.city" class="chip" aria-label="所在地"><option value="">全部地区</option><option v-for="c in regions" :key="c">{{ c }}</option></select>
            <button type="button" class="chip" :aria-pressed="filters.publicOnly" @click="filters.publicOnly = !filters.publicOnly">只看公办</button>
            <select v-model="filters.sort" class="chip" aria-label="排序"><option value="fit">推荐顺序</option><option value="gap">最贴近我的位次</option><option value="rank">门槛从高到低</option><option value="plan">招生计划多的</option></select>
          </div>
          <EmptyState v-if="!filtered.length" title="这一档没有符合条件的学校" description="放宽筛选，或者换个档位看看。" />
          <TransitionGroup v-else name="list" tag="ul" class="schools">
            <li v-for="(s, i) in visible" :key="key(s)" class="card school" :class="[`tier-${s.tier}`, { open: opened.has(key(s)) }]" :style="{ '--i': i % PAGE }">
              <div class="line">
                <button type="button" class="name" :aria-expanded="opened.has(key(s))" @click="toggle(s)">
                  <span class="title"><strong>{{ s.university_name }}</strong><SchoolTags :tags="tagsOf(s)" /></span>
                  <small>{{ [s.city || s.school_province, s.category, groupTitle(s.match_group), s.plan_total ? `计划 ${s.plan_total} 人` : ''].filter(Boolean).join(' · ') }}<template v-if="s.data_quality === '换算位次'"> · 位次由分数换算</template></small>
                </button>
                <button type="button" class="join" :class="{ on: has(s) }" :aria-label="has(s) ? `从志愿表移除 ${s.university_name}` : `把 ${s.university_name} 加入志愿表`" @click="add(s)"><Check v-if="has(s)" :size="15" /><Plus v-else :size="15" /><span>{{ has(s) ? '已加入' : '加入志愿表' }}</span></button>
              </div>
              <div class="stats num"><span v-if="s.match_group?.min_score">最低分 <b>{{ s.match_group.min_score }}</b></span><span>最低位次 <b>{{ fmt(s.comparison_rank) }}</b></span><em>{{ s.match_group?.open_ended && s.match_group.min_score ? `${s.match_group.min_score} 分及以上` : gapText(s.rank_gap) }}</em><i class="meter" role="img" :aria-label="`门槛高低 ${height(s)}%`" title="门槛在你可报范围里的高低，越满越难考"><u :style="{ transform: `scaleX(${height(s) / 100})` }" /></i></div>
              <div v-if="opened.has(key(s))" class="detail">
                <div v-for="(g, i) in s.majors" :key="i" class="group" :class="`tier-${g.tier}`">
                  <em>{{ g.tier }}</em>
                  <div class="gname"><span>{{ groupTitle(g) }}</span><small>{{ [g.subject_requirements, g.plan_count ? `计划 ${g.plan_count} 人` : '', g.flags?.join('、'), g.tie_breaker].filter(Boolean).join(' · ') }}</small></div>
                  <span class="gline num">{{ g.min_score ?? '—' }} 分<small>位次 {{ fmt(g.min_rank) }}</small></span>
                  <button type="button" class="add small" :class="{ on: has(s, g) }" :aria-label="has(s, g) ? '移出志愿表' : '加入志愿表'" @click="add(s, g)"><Check v-if="has(s, g)" :size="15" /><Plus v-else :size="15" /></button>
                </div>
                <div class="foot">
                  <span v-if="s.major_count > s.majors.length">共 {{ s.major_count }} 个专业组，先列最贴近你位次的 {{ s.majors.length }} 个</span>
                  <UiButton v-if="s.school_code" size="sm" @click="router.push(`/gaokao/school/${s.school_code}?province=${result.profile.candidate_province}&track=${result.profile.track}`)">院校详情</UiButton>
                  <UiButton size="sm" @click="askSchool(s)"><Sparkles :size="14" />问方糖</UiButton>
                </div>
              </div>
            </li>
          </TransitionGroup>
          <UiButton v-if="filtered.length > shown" block @click="shown += PAGE"><ChevronDown :size="16" />再看 {{ Math.min(PAGE, filtered.length - shown) }} 所（还剩 {{ filtered.length - shown }} 所）</UiButton>
        </template>
        <EmptyState v-else title="没有可以按位次比较的学校" description="该省公布的投档表只有最低分。可以到院校库按分数浏览，或者换个批次、地区再试。"><UiButton @click="router.push('/gaokao/catalog')">去院校库</UiButton></EmptyState>

        <details class="notes"><summary>数据说明与免责声明</summary>
          <p>{{ result.rule_note }}</p>
          <p v-if="result.profile.tolerance">你的位次适用：冲不超过 {{ Math.round(result.profile.tolerance.rush * 100) }}%，稳在 {{ Math.round(result.profile.tolerance.steady * 100) }}% 以内，保不超过 {{ Math.round(result.profile.tolerance.safe * 100) }}%。另有 {{ counts?.['不可达'] ?? 0 }} 所明显够不着、{{ counts?.['偏低'] ?? 0 }} 所会浪费分数，未列出。</p>
          <p>学校档位取自最贴近你位次的专业组，展开可以看到各专业组各自的档位。</p>
          <p>{{ result.disclaimer }}</p>
          <p v-if="result.sources.length">数据来源：<template v-for="(src, i) in result.sources" :key="src.id"><a v-if="safeUrl(src.url)" :href="safeUrl(src.url)" target="_blank" rel="noopener noreferrer">{{ src.publisher }}（{{ src.year }}）</a><span v-else>{{ src.publisher }}（{{ src.year }}）</span><template v-if="i < result.sources.length - 1">、</template></template></p>
        </details>
      </section>

      <aside class="card dock" aria-label="志愿草稿表">
        <header><h2>{{ volunteer.current?.title ?? '我的志愿草稿表' }}</h2><span class="tag pill num">{{ volunteer.items.length }} 个</span></header>
        <VolunteerPanel />
        <div class="dock-acts"><UiButton size="sm" variant="primary" :disabled="!volunteer.items.length" @click="askAi"><Sparkles :size="14" />AI 深度诊断</UiButton><UiButton size="sm" :loading="busy === 'excel'" :done="done === 'excel'" :disabled="!volunteer.items.length" @click="run('excel')"><FileSpreadsheet v-if="!busy && !done" :size="14" />{{ done ? '已导出' : '导出 Excel' }}</UiButton></div>
        <RouterLink class="full" to="/gaokao/volunteer">完整编辑</RouterLink>
      </aside>
    </div>
    <button v-if="result && volunteer.items.length" class="fab press" type="button" @click="drawer = true"><ListOrdered :size="18" />志愿表<b class="num">{{ volunteer.items.length }}</b></button>
    <BaseDialog :open="drawer" :title="volunteer.current?.title ?? '志愿草稿表'" @close="drawer = false"><VolunteerPanel /><div class="go"><UiButton block @click="drawer = false; router.push('/gaokao/volunteer')">完整编辑与导出</UiButton></div></BaseDialog>
  </div>
</template>

<style scoped>
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 14px; align-items: start; }
.results { display: grid; grid-template-columns: minmax(0, 1fr); gap: 13px; min-width: 0; }
.top { padding: 16px 18px 18px; }
.cond { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 13px; } .cond .ui-button { margin-left: auto; }
.cond .tag { padding: 5px 13px; border-radius: 8px; font-weight: 600; } .cond .plain { border: 1.5px solid var(--border); background: var(--surface-2); color: var(--text); font-weight: 500; } .cond .plain b { color: var(--text-h); } .big { font-size: 19px; font-weight: 700; color: var(--text-h); }
.warn { padding: 14px 19px; border-radius: 14px; background: color-mix(in srgb, var(--warning) 12%, transparent); color: var(--text-h); font-size: 14px; }
.hint { font-size: 14px; }
.filters { display: flex; gap: 8px; padding-bottom: 3px; overflow-x: auto; scrollbar-width: none; }
.filters .chip { flex: none; font-size: 14px; }
select.chip { appearance: none; padding-right: 30px; background: var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m3 4.5 3 3 3-3'/%3E%3C/svg%3E") no-repeat right 12px center; }
.schools { display: grid; grid-template-columns: minmax(0, 1fr); gap: 11px; margin: 0; padding: 0 0 3px; list-style: none; }
.school { overflow: hidden; transition: border-color .25s; }
.school:hover { border-color: var(--border-strong); }
.line { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 14px 15px 0 17px; }
.name { flex: 1; min-width: 0; padding: 0; border: 0; background: none; text-align: left; }
.title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 11px; }
.title strong { font-size: 15.5px; font-weight: 650; color: var(--text-h); }
small { font-size: 12.5px; color: var(--text); } .name small { display: block; margin-top: 8px; line-height: 1.6; }
.join { flex: none; display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 16px; border: 1.5px solid var(--accent-border); border-radius: 11px; background: var(--accent-soft); color: var(--accent); font-size: 12.5px; font-weight: 700; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s, background-color .2s; } .join:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .join.on { border-color: color-mix(in srgb, var(--pine) 40%, transparent); background: var(--pine-soft); color: var(--pine); }
.stats { display: flex; align-items: center; gap: 16px; padding: 11px 17px 15px; font-size: 12.5px; } .stats b { margin-left: 3px; font-size: 14px; color: var(--text-h); } .stats em { padding: 3px 11px; border-radius: 7px; background: var(--tier-soft); color: var(--tier); font-style: normal; font-weight: 600; white-space: nowrap; }
.meter { flex: 1; height: 7px; overflow: hidden; border-radius: 99px; background: var(--surface-3); } .meter u { display: block; height: 100%; border-radius: 99px; background: var(--progress-grad); transform-origin: left; transition: transform .5s var(--ease-out); }
.add { display: grid; place-items: center; border: 1px solid var(--border); background: var(--surface); color: var(--text-h); transition: transform .28s var(--ease-spring), background-color .15s; }
.add:active { transform: scale(.82); }
.add.on { background: var(--emerald-bg); border-color: transparent; color: var(--emerald); }
.add.small { width: 34px; height: 34px; border-radius: 10px; } @media (pointer: coarse) { .add.small { width: 40px; height: 40px; } }
.detail { padding: 8px 17px 17px 23px; border-top: 1px solid var(--border); background: var(--surface-2); }
.group { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto 36px; align-items: center; gap: 14px; padding: 14px 0; }
.group + .group { border-top: 1px solid var(--border); }
.group em { padding: 0 6px; border-radius: 6px; background: var(--tier-soft); color: var(--tier); font-size: 12px; font-style: normal; line-height: 20px; text-align: center; white-space: nowrap; width: max-content; }
.gname span { display: block; color: var(--text-h); font-size: 14px; }
.gline { text-align: right; color: var(--text-h); font-size: 14px; }
.gline small { display: block; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 11px; padding-top: 15px; font-size: 13px; }
.foot span { margin-right: auto; }
.notes { font-size: 13px; line-height: 1.7; }
.notes summary { min-height: 40px; line-height: 40px; cursor: pointer; color: var(--text); }
.notes p { margin-bottom: 8px; }
.notes a { color: var(--accent); }
.dock { position: sticky; top: calc(var(--nav-h) + var(--safe-t) + 16px); max-height: calc(100dvh - var(--nav-h) - var(--safe-t) - 32px); overflow: auto; padding: 16px; }
.dock-acts { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; margin-top: 19px; } .dock .full { display: block; margin-top: 14px; text-align: center; }
.dock header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 18px; }
.dock h2 { font-size: 15px; }
.dock a { flex: none; font-size: 13px; color: var(--accent); text-decoration: none; }
.fab { display: none; }
.go { margin-top: 16px; }
.list-enter-active { transition: opacity .25s, transform .34s var(--ease-spring); }
.list-enter-from { opacity: 0; transform: translateY(12px); }
/* 换档位、翻下一批时前 8 张递进，其余与第 8 张同时出现 */
@media (prefers-reduced-motion: no-preference) { .list-enter-active { transition-delay: calc(min(var(--i, 0), 7) * 24ms); } }
.list-leave-active { display: none; }
@media (max-width: 1080px) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .dock { display: none; }
  .fab { position: fixed; z-index: 30; right: max(16px, env(safe-area-inset-right)); bottom: calc(var(--tabbar-h) + var(--safe-b) + 16px); display: inline-flex; align-items: center; gap: 8px; height: 46px; padding: 0 17px; border: 0; border-radius: 99px; background: var(--accent-solid); color: var(--on-accent); font-weight: 700; box-shadow: 0 3px 0 var(--accent-dark), var(--shadow-float); }
  .fab b { min-width: 20px; padding: 0 6px; border-radius: 10px; background: #ffffff33; color: #fff; font-size: 12px; line-height: 20px; }
}
@media (max-width: 640px) {
  .filters { margin-inline: -15px; padding: 0 15px 3px; }
  .line { padding: 18px 16px 0 18px; } .join { min-height: 40px; min-width: 44px; justify-content: center; } .join span { display: none; } .stats { flex-wrap: wrap; gap: 11px 17px; padding: 13px 18px 19px; } .meter { flex: 1 0 100%; }
  .detail { padding-inline: 18px; }
}
/* 触屏上输入控件小于 16px，iPhone 一点就会放大整页 */
@media (pointer: coarse) { .filters select.chip { font-size: 16px; } }
</style>
