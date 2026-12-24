<script setup lang="ts">
/** 抽屉里的战利品架：每款游戏第一次赢，层板上多一件小东西。没拿到的只有剪影，点一下说怎么拿，再点就去开那一桌。 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getStats } from '../../api/rooms'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { GAMES, type GameMeta, type RoomKind } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { GOALS, mergeWins, trophies, TROPHIES } from '../../utils/trophies'
import { TROPHY_ART } from './trophyArt'

/** 要去开桌了：抽屉先合上，合好再走 */
const emit = defineEmits<{ leave: [go: () => void] }>()
const auth = useAuthStore()
const router = useRouter()

const shelf = ref(trophies())
// 有架子以前赢过的补上来；问不到就只摆这台设备上记着的。问的工夫换了人，就不算
const token = auth.token
if (token) getStats().then((stats) => { if (auth.token === token) shelf.value = mergeWins(stats) }).catch(() => {})
const has = (id: RoomKind) => shelf.value[id] !== undefined
const count = computed(() => GAMES.filter((g) => has(g.id)).length)
const full = computed(() => count.value === GAMES.length)

/** 不是「赢一局」的几款：没拿到时怎么说，拿到了怎么说 */
const HOW: Partial<Record<RoomKind, [todo: string, done: string]>> = {
  jump: [`《跳一跳》一局跳到 ${GOALS.jump} 分就有`, `在《跳一跳》里跳到了 ${GOALS.jump} 分`],
  tetris: [`《俄罗斯方块》一局消满 ${GOALS.tetris} 行就有，对战赢一局也行`, '赢下《俄罗斯方块》'],
  nes: ['打开一次《小霸王全能掌机》就有', '第一次打开《小霸王全能掌机》'],
  watch: ['打开一次《同步放映室》就有', '第一次打开《同步放映室》'],
  wheel: ['打开一次《聚餐决断器》就有', '第一次打开《聚餐决断器》'],
}
/** 刚点过的那一格 */
const picked = ref<RoomKind | null>(null)
const day = (at: number) => new Date(at).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
const talk = computed(() => {
  const game = GAMES.find((g) => g.id === picked.value)
  if (!game) return full.value ? '一件不差，都在这儿了' : '每款游戏第一次赢，这里就多一件'
  const at = shelf.value[game.id], how = HOW[game.id]
  if (at === undefined) return `${how?.[0] ?? `赢一局《${game.name}》就有`}。再点一下去开桌`
  const done = how?.[1] ?? `赢下《${game.name}》`
  return `${TROPHIES[game.id]}，${at ? `${day(at)}${done}` : `早就${done}，哪天没记下来`}`
})
const armed = (id: RoomKind) => picked.value === id && !has(id)
const label = (g: GameMeta) => (has(g.id) ? `${TROPHIES[g.id]}，《${g.name}》的纪念品` : armed(g.id) ? `去开桌，《${g.name}》` : `${g.name}的纪念品，还没拿到`)
function tap(g: GameMeta, e: MouseEvent) {
  if (armed(g.id)) { play('whoosh'); emit('leave', () => void router.push(`/games/${g.id}`)); return }
  picked.value = g.id
  play(has(g.id) ? 'pop' : 'wood')
  vibrate(8)
  if (!has(g.id) || reducedMotion()) return
  ;(e.currentTarget as HTMLElement).querySelector('svg')?.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-5deg)', offset: 0.4 }, { transform: 'scale(1.06, .92)', offset: 0.78 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
}
</script>

<template>
  <div class="trophies">
    <div class="sign"><p class="tally"><b class="num">{{ count }}</b><span class="num"> / {{ GAMES.length }}</span></p><p class="talk" role="status">{{ talk }}</p></div>
    <!-- 集齐了才挂上的小彩旗 -->
    <svg v-if="full" class="bunting" height="27" aria-hidden="true"><defs><pattern id="fz-bunting" width="112" height="27" patternUnits="userSpaceOnUse"><g stroke="#211b16" stroke-width="1.6" stroke-linejoin="round"><path d="m6 4 18 3-7 15Z" fill="#d94a2b" /><path d="m33 8 19 1-9 15Z" fill="#f6d365" /><path d="m60 9 19-1-10 16Z" fill="#52b386" /><path d="m88 7 18-3-11 18Z" fill="#6ea5d8" /><path d="M0 2q56 15 112 0" fill="none" stroke-width="2" /></g></pattern></defs><rect width="100%" height="27" fill="url(#fz-bunting)" /></svg>
    <ul :aria-label="`战利品架，${count} / ${GAMES.length}`">
      <li v-for="g in GAMES" :key="g.id"><button type="button" class="slot" :class="{ got: has(g.id), armed: armed(g.id) }" data-silent :data-trophy="g.id" :aria-label="label(g)" @click="tap(g, $event)">
        <!-- 画是写死在代码里的，不含外来内容 -->
        <svg viewBox="0 0 48 48" fill="none" stroke="#211b16" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="TROPHY_ART[g.id]" />
        <span class="slip-name">{{ has(g.id) ? TROPHIES[g.id] : armed(g.id) ? '去开桌' : g.name }}</span>
      </button></li>
    </ul>
  </div>
</template>

<style scoped>
.trophies { --row: 98px; padding-top: 14px; }
/* 挂在架子顶上的纸牌：架子往下滚，它留在原处，点了哪件都看得到说什么 */
.sign { position: sticky; z-index: 2; top: 0; display: flex; align-items: center; gap: 13px; min-height: 54px; margin-bottom: 12px; padding: 7px 14px; border: 1.5px solid #211b16; border-radius: 10px; background: #fffaf0; color: #211b16; box-shadow: 0 2.5px 0 var(--lip-edge, #7d532a); } [data-theme='dark'] .sign { background: #ddd2bd; }
.tally { flex: none; color: #5d4f40; font-size: 13px; line-height: 1.2; white-space: nowrap; } .tally b { color: #a63218; font-size: 23px; font-weight: 800; } .talk { min-width: 0; color: #211b16; font-size: 12.5px; line-height: 1.5; }
.bunting { display: block; width: 100%; margin: -4px 0 2px; animation: hang .5s var(--ease-out); } @keyframes hang { from { opacity: 0; transform: translateY(-12px); } }
/* 层板画在整个架子上，最后一排没摆满也是完整的一条 */
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); grid-auto-rows: var(--row); margin: 0 -13px; padding: 0 13px; list-style: none; background: linear-gradient(transparent 61px, #211b16 61px 62.5px, var(--lip, #c08a4c) 62.5px 86px, #211b16 86px 87.5px, #2c18085c 87.5px, transparent 97px) 0 0 / 100% var(--row); }
li { min-width: 0; }
.slot { display: flex; flex-direction: column; align-items: center; width: 100%; height: 100%; padding: 12px 1px 0; border: 0; border-radius: 8px; background: none; color: #211b16; } .slot:focus-visible { outline: 2.5px solid #fffaf0; outline-offset: -3px; }
.slot svg { flex: none; width: 52px; height: 52px; transform-origin: 50% 94%; } [data-theme='dark'] .got svg { filter: brightness(.9); }
/* 还没拿到的：整件涂黑再放淡，只剩个影子 */
.slot:not(.got) svg { opacity: .17; filter: brightness(0); } [data-theme='dark'] .slot:not(.got) svg { opacity: .3; }
.slip-name { max-width: 100%; margin-top: 1px; padding: 0 3px; overflow: hidden; border: 1.2px solid #211b16; border-radius: 4px; background: #fffaf0; color: #a63218; font-size: 10.5px; font-weight: 800; line-height: 17px; text-overflow: ellipsis; white-space: nowrap; transition: transform .18s var(--ease-spring); } [data-theme='dark'] .slip-name { background: #ddd2bd; }
.slot:not(.got):not(.armed) .slip-name { border-color: #211b1680; background: #f3e2c4; color: #5d4630; font-weight: 700; } [data-theme='dark'] .slot:not(.got):not(.armed) .slip-name { background: #b9a585; color: #33261a; } .armed .slip-name { border-color: #211b16; background: #c94a28; color: #fffdf7; } .slot:active .slip-name { transform: translateY(1.5px); }
@media (min-width: 768px) { .trophies { --row: 106px; padding-top: 18px; } ul { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); margin: 0 -18px; padding: 0 18px; background-image: linear-gradient(transparent 69px, #211b16 69px 70.5px, var(--lip, #c08a4c) 70.5px 94px, #211b16 94px 95.5px, #2c18085c 95.5px, transparent 105px); } .slot svg { width: 60px; height: 60px; } .slip-name { font-size: 11.5px; } .talk { font-size: 13.5px; } }
@media (prefers-reduced-motion: reduce) { .bunting { animation: none; } .slip-name { transition: none; } }
</style>
