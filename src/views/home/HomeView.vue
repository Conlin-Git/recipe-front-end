<script setup lang="ts">
import { ArrowUp, ArrowUpRight } from 'lucide-vue-next'
import { motion } from 'motion-v'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getToday, type TodayInfo } from '../../api/life'
import FilingLinks from '../../components/common/FilingLinks.vue'
import BentoCard from '../../components/ui/BentoCard.vue'
import { spring } from '../../design-system/motion'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const today = ref<TodayInfo | null>(null)

const hello = computed(() => {
  const hour = new Date().getHours()
  const part = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  const name = auth.user?.nickname || auth.user?.username
  return name ? `${part}，${name}` : part
})
function submit() {
  if (!ui.draft.trim()) return
  if (auth.isLoggedIn) void router.push('/chat')
  else ui.requireLogin('/chat') // 草稿保留在 store，登录后自动发出
}
onMounted(async () => {
  if (!auth.isLoggedIn) return
  try { today.value = await getToday() } catch { /* 首页摘要取不到时显示静态文案 */ }
})
</script>

<template>
  <div class="page home">
    <section class="ask" aria-labelledby="ask-title">
      <h1 id="ask-title"><template v-if="auth.isLoggedIn">{{ hello }}</template><template v-else>我是阿福，<br class="only-mobile" />想问什么就说</template></h1>
      <p>{{ auth.isLoggedIn ? '今天想聊点什么？' : '会做菜、懂点编程、能陪你看志愿，也能凑一桌牌的个人小站。' }}</p>
      <form @submit.prevent="submit">
        <input v-model="ui.draft" aria-label="问阿福" placeholder="输入你的问题" maxlength="4000" enterkeyhint="send" />
        <motion.button type="submit" aria-label="发送" :disabled="!ui.draft.trim()" :while-press="{ scale: 0.86 }" :transition="spring"><ArrowUp :size="20" :stroke-width="2.4" /></motion.button>
      </form>
    </section>

    <div class="grid" :class="{ locked: !auth.isLoggedIn }">
      <BentoCard to="/games" hue="var(--hue-games)" class="games">
        <div class="copy"><h2>游戏大厅</h2><p>开个房间，把链接发给朋友就能玩。</p></div>
        <span v-if="today?.rooms" class="live num"><i />{{ today.rooms }} 个房间在玩</span>
        <!-- 棋子、骰子、六边形：大厅里真实的三种棋盘语言 -->
        <svg class="art" viewBox="0 0 320 170" aria-hidden="true">
          <g class="hexes">
            <path v-for="h in [[60,58,'#c98a3c'],[112,58,'#5f9e4a'],[86,103,'#8a8f98'],[138,103,'#d8b13c'],[34,103,'#b5543a']]" :key="`${h[0]}-${h[1]}`" :transform="`translate(${h[0]} ${h[1]})`" d="M0-29 25-14.5V14.5L0 29-25 14.5V-14.5Z" :fill="(h[2] as string)" />
          </g>
          <g class="stones"><path d="M178 40h120M178 74h120M178 108h120M198 22v104M232 22v104M266 22v104" stroke="var(--border-strong)" stroke-width="1.5" /><circle cx="198" cy="108" r="13" fill="#24262c" stroke="#5a5e69" /><circle cx="232" cy="74" r="13" fill="#24262c" stroke="#5a5e69" /><circle cx="266" cy="40" r="13" fill="#24262c" stroke="#5a5e69" /><circle cx="232" cy="108" r="13" fill="#f7f6f1" stroke="#b9b8b0" /><circle cx="266" cy="74" r="13" fill="#f7f6f1" stroke="#b9b8b0" /></g>
          <g class="die" transform="translate(150 132) rotate(-12)"><rect x="-21" y="-21" width="42" height="42" rx="10" fill="var(--hue-games)" /><g fill="var(--surface)"><circle cx="-9" cy="-9" r="4" /><circle cx="9" cy="-9" r="4" /><circle r="4" /><circle cx="-9" cy="9" r="4" /><circle cx="9" cy="9" r="4" /></g></g>
        </svg>
      </BentoCard>

      <BentoCard to="/gaokao" hue="var(--hue-gaokao)" class="gaokao">
        <div class="copy"><h2>高考志愿工作台</h2><p>用位次看冲稳保，拖一张自己的志愿表。</p></div>
        <svg class="art" viewBox="0 0 300 120" aria-hidden="true">
          <path d="M8 96C60 92 78 40 128 44s60 40 104 26 44-40 60-46" fill="none" stroke="var(--border-strong)" stroke-width="2" stroke-dasharray="3 5" />
          <g class="bars"><rect x="28" y="52" width="58" height="14" rx="7" fill="var(--hue-chat)" /><rect x="96" y="52" width="92" height="14" rx="7" fill="var(--hue-gaokao)" /><rect x="198" y="52" width="74" height="14" rx="7" fill="var(--hue-games)" /></g>
          <g class="pin"><path d="M142 22v66" stroke="var(--text-h)" stroke-width="2" /><circle cx="142" cy="20" r="7" fill="var(--text-h)" /></g>
        </svg>
      </BentoCard>

      <BentoCard to="/life/wordle" hue="var(--hue-life)" class="small">
        <h2>猜猜这道菜</h2>
        <p>{{ today?.wordle_done ? '今天已经猜过啦' : '每天一道，三样食材起步' }}</p>
        <div class="cells" aria-hidden="true"><i class="hit" /><i class="near" /><i /><i class="hit" /></div>
      </BentoCard>
      <BentoCard to="/life/fridge" hue="var(--hue-life)" class="small">
        <h2>今天吃什么</h2>
        <p>点几样冰箱里的菜，或者摇一把</p>
        <div class="slots" aria-hidden="true"><i>鱼</i><i>香</i><i>肉</i></div>
      </BentoCard>
      <BentoCard to="/life/wall" hue="var(--hue-party)" class="small">
        <h2>冰箱贴</h2>
        <p class="clip">{{ today?.note || '给家人朋友留张便条' }}</p>
        <div class="notes" aria-hidden="true"><i /><i /><i /></div>
      </BentoCard>
      <BentoCard to="/life" hue="var(--hue-toys)" class="small">
        <h2>解压小玩具 <ArrowUpRight :size="16" /></h2>
        <p>白噪音、节拍器、打字、像素画</p>
        <div class="wave" aria-hidden="true"><i v-for="n in 14" :key="n" :style="{ '--n': n }" /></div>
      </BentoCard>
    </div>

    <footer class="foot"><span>AI 回答仅供参考，请核实重要信息</span><FilingLinks /></footer>
  </div>
</template>

<style scoped>
.home { padding-top: clamp(28px, 7vh, 72px); }
.ask { max-width: 720px; margin: 0 auto clamp(28px, 5vh, 52px); text-align: center; }
h1 { font-size: clamp(30px, 5.4vw, 50px); letter-spacing: -.035em; line-height: 1.18; font-weight: 700; }
.ask p { margin-top: 10px; font-size: clamp(15px, 1.8vw, 17px); text-wrap: balance; }
form { display: flex; align-items: center; gap: 8px; margin-top: 24px; padding: 8px 8px 8px 22px; border: 1px solid var(--border); border-radius: 99px; background: var(--surface); box-shadow: var(--shadow-2); }
form:focus-within { border-color: var(--accent-border); box-shadow: var(--shadow-2), 0 0 0 4px var(--accent-bg); }
form input { flex: 1; min-width: 0; height: 44px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 17px; }
form input::placeholder { color: var(--text-faint); }
form button { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
form button:disabled { background: var(--surface-3); color: var(--text-faint); }
.grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; }
.games { grid-column: span 7; min-height: 250px; padding: 24px; }
.gaokao { grid-column: span 5; min-height: 250px; padding: 24px; }
.small { grid-column: span 3; min-height: 168px; }
h2 { display: flex; align-items: center; gap: 4px; font-size: 18px; }
.games h2, .gaokao h2 { font-size: 22px; letter-spacing: -.02em; }
.bento p { margin-top: 4px; font-size: 14px; }
.games .copy, .gaokao .copy { max-width: 260px; }
.clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.live { position: absolute; right: 20px; top: 22px; display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--hue-games); }
.live i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; animation: live 1.6s infinite; }
@keyframes live { 50% { opacity: .35; } }
.games .art { position: absolute; right: 6px; bottom: 2px; width: min(62%, 360px); }
.gaokao .art { position: absolute; left: 24px; right: 24px; bottom: 14px; width: calc(100% - 48px); }
.art g, .cells i, .slots i, .notes i, .die, .pin { transition: transform .6s var(--ease-spring); transform-box: fill-box; transform-origin: center; }
.cells, .slots { position: absolute; left: 20px; bottom: 20px; display: flex; gap: 6px; }
.cells i { width: 30px; height: 30px; border-radius: 9px; background: var(--surface-3); }
.cells .hit { background: var(--success); }
.cells .near { background: var(--hue-life); }
.slots i { display: grid; place-items: center; width: 38px; height: 42px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--hue-life); font-style: normal; font-weight: 700; font-size: 19px; }
.notes i { position: absolute; right: 20px; bottom: 16px; width: 46px; height: 46px; border-radius: 4px 4px 14px 4px; background: #ffd966; box-shadow: var(--shadow-1); }
.notes i:nth-child(1) { right: 74px; background: #f7a8c9; transform: rotate(-9deg); }
.notes i:nth-child(2) { right: 46px; bottom: 24px; background: #a8d8ea; transform: rotate(5deg); }
.notes i:nth-child(3) { transform: rotate(-3deg); }
.wave { position: absolute; left: 20px; right: 20px; bottom: 20px; display: flex; align-items: center; gap: 5px; height: 44px; }
.wave i { flex: 1; height: calc(20% + 70% * abs(sin(var(--n) * 0.9rad))); border-radius: 9px; background: var(--hue-toys); opacity: .75; transition: height .5s var(--ease-spring); }
@media (hover: hover) {
  .games:hover .die { transform: translate(150px, 128px) rotate(28deg); }
  .games:hover .hexes { transform: translateY(-4px); }
  .gaokao:hover .pin { transform: translateX(26px); }
  .bento:hover .cells i:nth-child(odd) { transform: translateY(-5px); }
  .bento:hover .slots i:nth-child(2) { transform: translateY(-6px); }
  .bento:hover .notes i:nth-child(1) { transform: rotate(-16deg) translateX(-4px); }
  .bento:hover .wave i { height: calc(20% + 70% * abs(cos(var(--n) * 0.9rad))); }
}
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 20px; margin-top: 36px; font-size: 12px; color: var(--text-faint); }
.only-mobile { display: none; }
@media (max-width: 900px) { .games, .gaokao { grid-column: span 6; } .games .art { width: 88%; } .small { grid-column: span 6; } }
@media (max-width: 640px) {
  .home { padding-top: 28px; }
  .only-mobile { display: inline; }
  .grid { gap: 10px; }
  .games, .gaokao { grid-column: span 12; min-height: 196px; padding: 18px; }
  .games .art { width: 66%; right: -4px; }
  .gaokao .art { bottom: 6px; }
  .games .copy, .gaokao .copy { max-width: none; }
  .small { min-height: 146px; padding: 14px; }
  .small h2 { font-size: 16px; }
  .small p { font-size: 13px; line-height: 1.45; }
  .cells, .slots, .wave { left: 14px; bottom: 14px; }
  .wave { right: 14px; height: 34px; }
  .cells i { width: 24px; height: 24px; border-radius: 7px; }
  .slots i { width: 32px; height: 34px; font-size: 16px; }
  .notes i { width: 36px; height: 36px; bottom: 12px; }
  .foot { justify-content: center; text-align: center; padding-bottom: 8px; }
}
</style>
