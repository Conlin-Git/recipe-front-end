<script setup lang="ts">
/** 书房：左边桌灵助手，右边高考志愿台。宽屏两栏并排，手机用拨片在一屏里切换。 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatView from '../chat/ChatView.vue'
import HandIcon from '../../components/ui/HandIcon.vue'
import '../../components/ui/handIconsMore'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import { useAuthStore } from '../../stores/auth'
import { useVolunteerStore } from '../../stores/volunteer'
import { checkup, fmt } from '../../utils/gaokao'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const volunteer = useVolunteerStore()
const tab = computed<'chat' | 'gaokao'>({ get: () => (route.query.tab === 'gaokao' ? 'gaokao' : 'chat'), set: (v) => void router.replace({ query: { ...route.query, tab: v } }) })
// 登录过期时没取到的，他登回来再取一次
const missed = ref(false)
async function fetchList() { try { await volunteer.load(); missed.value = false } catch { missed.value = true } }
watch(() => auth.token, (token) => { if (token) void fetchList() }, { immediate: true })

const TIERS = [{ tier: '冲', name: '冲刺院校' }, { tier: '稳', name: '稳妥院校' }, { tier: '保', name: '保底院校' }] as const
const count = (tier: string) => volunteer.items.filter((i) => i.tier === tier).length
const profile = computed(() => {
  const p = volunteer.current?.profile
  return p && [p.candidate_province, p.track, p.rank ? `位次 ${fmt(p.rank)}` : ''].filter(Boolean).join(' · ') || '还没有填省份和位次'
})
const health = computed(() => {
  const list = volunteer.current
  if (!list && missed.value) return '志愿表没有取到，已经存过的都还在。'
  if (!list?.items.length) return '还是空的。先查志愿，看中的学校点「加入」就会出现在这里。'
  const { score, issues } = checkup(list.profile, list.items), first = issues[0]
  return `已收录 ${list.items.length} 个志愿，体检 ${score} 分。${first ? `${first.title}，建议看一眼。` : '梯度结构健康，没有发现滑档风险。'}`
})
const chat = ref<InstanceType<typeof ChatView> | null>(null)
/** 志愿台和对话联动：方糖能读到云端这张表，先存好再问 */
async function consult() {
  await volunteer.flush()
  if (volunteer.status === 'error') return // 没存上时已经提示过
  const list = volunteer.current
  tab.value = 'chat'
  chat.value?.ask(list?.items.length ? `请帮我分析志愿表 #${list.id}「${list.title}」：梯度是否合理、哪些专业组有调剂或退档风险？` : '填高考志愿时，冲、稳、保一般怎么分配？')
}
</script>

<template>
  <div class="hub-page study">
    <h1 class="sr-only">书房</h1>
    <SegmentedControl v-model="tab" class="seg" block label="书房" :options="[{ value: 'chat', label: '桌灵助手' }, { value: 'gaokao', label: '高考志愿台' }]" />
    <ChatView ref="chat" embedded class="pane" :class="{ off: tab !== 'chat' }" />
    <section class="card desk pane" :class="{ off: tab !== 'gaokao' }" aria-label="高考志愿台">
      <div class="intro">
        <span class="badge-num" style="--tile-color: var(--sky); --tile-soft: var(--sky-soft)">{{ profile }}</span>
        <h2>{{ volunteer.current?.title ?? '我的志愿草稿表' }}</h2>
        <p>{{ health }}<button v-if="missed && !volunteer.current" type="button" class="again" @click="fetchList">再取一次</button></p>
      </div>
      <div class="tiers"><RouterLink v-for="t in TIERS" :key="t.tier" to="/gaokao/volunteer" :class="`tier-${t.tier}`"><i class="clip" aria-hidden="true" /><small>{{ t.name }}</small><b class="num">{{ count(t.tier) }}</b></RouterLink></div>
      <div class="links">
        <RouterLink to="/gaokao/convert" class="side-cta"><HandIcon name="ruler" :size="18" />位次换算</RouterLink><RouterLink to="/gaokao/catalog" class="side-cta"><HandIcon name="school" :size="18" />院校总表</RouterLink>
        <RouterLink to="/gaokao/compare" class="side-cta"><HandIcon name="scales" :size="18" />院校对比</RouterLink><button type="button" class="side-cta" @click="consult"><HandIcon name="star" :size="18" />问问方糖</button>
      </div>
      <RouterLink to="/gaokao" class="play-cta" style="--cta: var(--sky-solid); --cta-dark: var(--sky-dark)">进入志愿工作台</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.seg { flex: none; } .pane { flex: 1; min-width: 0; min-height: 0; }
.desk { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; padding: 16px; overflow: auto; }
h2 { margin: 9px 0 4px; font-size: 17px; font-weight: 800; line-height: 1.3; } .intro p { font-size: 12.5px; line-height: 1.55; }
.again { padding: 4px 8px; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 700; }
.tiers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
.tiers a { position: relative; padding: 14px 8px 12px; border: 1.5px solid var(--border); border-radius: 13px; background: linear-gradient(180deg, var(--tier-soft), var(--surface-2)); text-align: center; text-decoration: none; box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .2s var(--ease-spring), box-shadow .14s; } .tiers a:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.tiers small { display: block; color: var(--tier); font-size: 11.5px; font-weight: 700; } .tiers b { display: block; margin-top: 4px; color: var(--text-h); font-size: 24px; font-weight: 800; line-height: 1.2; }
/* 右上角别着的回形针 */
.clip { position: absolute; right: 9px; top: -6px; width: 9px; height: 22px; border: 2px solid #a3978a; border-radius: 6px; transform: rotate(9deg); } .clip::after { content: ''; position: absolute; left: 1px; top: 4px; width: 3px; height: 11px; border: 1.5px solid #a3978a; border-top: 0; border-radius: 0 0 4px 4px; }
.links { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; } .links a, .play-cta { text-decoration: none; } .play-cta { flex: none; }
@media (max-width: 1023px) { .off { display: none; } }
@media (min-width: 1024px) { .study { display: grid; grid-template-columns: 1.2fr 1fr; } .seg { display: none; } .desk { justify-content: flex-start; gap: 18px; padding: 22px; } .links { margin-top: auto; } h2 { font-size: 19px; } .intro p { font-size: 13.5px; } .tiers a { padding: 22px 8px 20px; } .tiers b { font-size: 32px; } }
@media (max-height: 520px) { .study { height: 100%; min-height: 420px; } }
</style>
