<script setup lang="ts">
/** 课桌底板的背面：粉笔写着这台设备上的冷统计，还能刻一句只有自己看得到的暗语。 */
import { computed, nextTick, ref } from 'vue'
import { inkIn, useInkTyping } from '../../composables/useInkTyping'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import { carve, clockOf, cups, NOTE_MAX, underDesk } from '../../utils/deskTally'

const desk = ref(underDesk())
const { saved, lost } = cups()
const facts = computed(() => [
  { text: '救下的杯子', n: `${saved} 只` }, { text: '摔碎的杯子', n: `${lost} 只` },
  { text: '拉过灯绳', n: `${desk.value.lamps} 次` }, { text: '敲过桌子', n: `${desk.value.knocks} 次` },
  { text: '盖过朱砂章', n: `${desk.value.stamps} 枚` }, { text: '撕过票根', n: `${desk.value.tears} 张` },
  { text: '最晚一次开桌', n: desk.value.latest === null ? '还没有' : clockOf(desk.value.latest) },
])
const words = ref('')
const ink = useInkTyping()
const line = ref<HTMLElement | null>(null)
async function write() {
  const text = words.value.trim()
  if (!text) return
  if (!carve(text)) { toast.error('这台设备不让存东西，刻不上去'); return }
  desk.value = underDesk()
  words.value = ''
  for (let i = 0; i < 5; i++) setTimeout(() => play('pencil', 0.7 + i * 0.06), i * 70)
  vibrate([6, 30, 6])
  await nextTick()
  inkIn(line.value)
}
</script>

<template>
  <div class="under">
    <p class="lead">你把抽屉拉过了头，翻到了底板背面……</p>
    <dl><div v-for="f in facts" :key="f.text"><dt>{{ f.text }}</dt><dd class="num">{{ f.n }}</dd></div></dl>
    <blockquote><small>桌底刻着一行字</small><p ref="line">{{ desk.note || '（还空着，等你刻第一句）' }}</p></blockquote>
    <form @submit.prevent="write"><input v-model="words" :maxlength="NOTE_MAX" :placeholder="desk.note ? '刮掉重刻一句…' : '刻一句只属于你的暗语…'" aria-label="桌底暗语" enterkeyhint="done" v-on="ink" /><button type="submit" data-silent :disabled="!words.trim()">刻上去</button></form>
    <p class="note">只留在这台设备上，别人看不到。</p>
  </div>
</template>

<style scoped>
/* 深胡桃木板加粉笔字：颜色不随主题变，桌底一直是暗的 */
.under { position: relative; padding: 18px 18px 16px; background: repeating-linear-gradient(1.2deg, transparent 0 17px, #0000002e 17px 18px), linear-gradient(100deg, #2e2017, #3a2a1e 46%, #281b13); color: #efe4cf; font-family: "Kaiti SC", "STKaiti", "KaiTi", var(--serif); overflow: auto; overscroll-behavior: contain; animation: flip-over .5s var(--ease-out); }
@keyframes flip-over { from { transform: perspective(900px) rotateX(-64deg); transform-origin: 50% 0; opacity: .2; } to { transform: perspective(900px) rotateX(0); transform-origin: 50% 0; } }
.lead { font-size: 15px; opacity: .82; } p { color: inherit; }
dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(164px, 1fr)); gap: 9px 14px; margin: 13px 0 16px; } dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding-bottom: 4px; border-bottom: 1.5px dashed #efe4cf3d; } dt { font-size: 15px; white-space: nowrap; } dd { margin: 0; color: #ffd88a; font-size: 17px; font-weight: 700; white-space: nowrap; }
blockquote { margin: 0 0 14px; padding: 12px 15px 13px; border-radius: 8px; background: #0003; box-shadow: inset 0 2px 5px #0006; } blockquote small { font-size: 12.5px; opacity: .7; } blockquote p { margin-top: 3px; color: #fffaf0; font-size: 19px; line-height: 1.5; overflow-wrap: anywhere; text-shadow: 0 0 1px #fffaf088, .6px .6px 0 #0008; }
form { display: flex; gap: 9px; } input { flex: 1; min-width: 0; min-height: 44px; padding: 8px 13px; border: 1.5px solid #efe4cf52; border-radius: 10px; outline: 0; background: #0003; color: #fffaf0; font: inherit; font-size: 16px; } input::placeholder { color: #efe4cf8c; } input:focus { border-color: #ffd88a; }
button { flex: none; min-height: 44px; padding: 0 16px; border: 1.5px solid #211b16; border-radius: 10px; background: #efe4cf; color: #2e2017; font: 800 13.5px/1 var(--sans); box-shadow: 0 2.5px 0 #1a110b; transition: transform .16s var(--ease-spring), box-shadow .14s; } button:active:enabled { transform: translateY(2.5px); box-shadow: 0 0 0 #1a110b; } button:disabled { opacity: .5; }
.note { margin-top: 9px; font: 11.5px/1.5 var(--sans); opacity: .62; }
</style>
