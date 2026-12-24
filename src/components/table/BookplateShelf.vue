<script setup lang="ts">
/** 抽屉里的印谱：盖过的朱砂印都收着，还能自己刻几个字盖一张藏书票。都只存在这台设备上。 */
import { X } from 'lucide-vue-next'
import { nextTick, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { dropStamp, keepStamp, sealText, stampHistory, type Scene, type Stamped } from '../../utils/cinnabar'
import CinnabarStamp from '../desk/CinnabarStamp.vue'
import SealMark from '../desk/SealMark.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

const all = ref(stampHistory())
const text = ref('方桌雅集')
const style = ref<'red' | 'white'>('red')
const pad = ref<InstanceType<typeof CinnabarStamp> | null>(null)
const fresh = ref(false)
const WHERE: Record<Scene, string> = { volunteer: '志愿表定稿', checkin: '美食打卡', win: '赢下的一局', bookplate: '藏书票' }
const where = (s: Stamped) => WHERE[s.scene] ?? '盖章'
function stamped() { all.value = stampHistory(); fresh.value = true }
// 换了样式就是一张新纸，印文也能接着改
watch(style, () => { fresh.value = false })
/** 点完就消失的按钮，焦点要有去处，不然抽屉收不到 Esc */
const root = ref<HTMLElement | null>(null)
async function again() { pad.value?.clear(); fresh.value = false; await nextTick(); pad.value?.focus() }
function toss(s: Stamped) {
  root.value?.focus({ preventScroll: true })
  dropStamp(s.id)
  all.value = stampHistory()
  toast.success(`揭掉了「${s.text}」`, { duration: 5000, action: { label: '贴回来', run: () => { keepStamp(s); all.value = stampHistory() } } })
}
</script>

<template>
  <div ref="root" class="plates" tabindex="-1">
    <section class="make" aria-label="盖一张藏书票">
      <div class="tools"><input v-model="text" class="input" maxlength="4" aria-label="印文，两到四个字" placeholder="2–4 个字" :disabled="fresh" /><SegmentedControl v-model="style" small label="印章样式" :options="[{ value: 'red', label: '朱文' }, { value: 'white', label: '白文' }]" /><button v-if="fresh" type="button" class="mini-btn" @click="again">换张新纸</button></div>
      <CinnabarStamp ref="pad" :key="`${sealText(text)}${style}`" :text="text" scene="bookplate" :on="'藏书票'" :white="style === 'white'" :height="172" :size="104" @stamped="stamped"><span class="plate"><b>藏书票</b><i>EX LIBRIS</i></span></CinnabarStamp>
    </section>
    <ul v-if="all.length"><li v-for="s in all" :key="s.id"><SealMark :seal="s" :size="62" /><span><b>{{ s.on || where(s) }}</b><small v-if="s.on && s.on !== where(s)">{{ where(s) }}</small><small>{{ s.day }}</small></span><button type="button" :aria-label="`揭掉「${s.text}」印`" @click="toss(s)"><X :size="15" /></button></li></ul>
  </div>
</template>

<style scoped>
.plates { display: grid; gap: 15px; outline: none; } .make { display: grid; gap: 11px; padding: 13px; border: 1.5px solid #211b162e; border-radius: 14px; background: var(--surface); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; } .plates .tools .input { flex: 1 1 120px; width: auto; min-height: 40px; padding: 6px 13px; }
.plate { position: absolute; left: 18px; top: 16px; display: grid; gap: 3px; color: var(--text); } .plate b { font: 800 17px/1.2 var(--serif); letter-spacing: .1em; } .plate i { font: 600 10.5px/1 var(--mono); font-style: normal; letter-spacing: .14em; opacity: .7; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 11px; margin: 0; padding: 0; list-style: none; }
li { position: relative; display: flex; align-items: center; gap: 13px; min-width: 0; padding: 10px 38px 10px 12px; border: 1.5px solid #211b162e; border-radius: 12px; background: #fffaf0; color: #211b16; box-shadow: 0 2.5px 0 var(--lip-edge, #7d532a); } [data-theme='dark'] li { background: #ddd2bd; } [data-theme='dark'] li :deep(.seal-mark) { filter: none; }
li span { min-width: 0; } li b { display: block; overflow: hidden; font-size: 13.5px; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; } li small { display: block; color: #5d4f40; font-size: 11.5px; line-height: 1.5; }
li button { position: absolute; right: 2px; top: 2px; display: grid; place-items: center; width: 36px; height: 36px; border: 0; background: none; color: #7a6a58; }
</style>
