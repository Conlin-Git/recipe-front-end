<script setup lang="ts">
/**
 * 出任务牌。好人坏人看到的界面完全一样：两张牌的左右位置、花纹每次随机，配色相同；
 * 选中后两张都会盖上，旁边的人瞄到也看不出选了哪张。确认之后才真正交出去。
 */
import { onBeforeUnmount, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { play } from '../../design-system/sound'

const props = defineProps<{ canFail: boolean; busy: boolean }>()
const emit = defineEmits<{ submit: [ok: boolean, el: Element | null]; blocked: [] }>()
// 只影响自己屏幕上的摆法，与对局结果无关
const flip = Math.random() < 0.5, swap = Math.random() < 0.5
const cards = (flip ? [true, false] : [false, true]).map((ok, i) => ({ ok, pattern: (i === 0) === swap ? 'waves' : 'weave' }))
const picked = ref<number | null>(null)
const covered = ref(false)
const root = ref<HTMLElement | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))
function pick(i: number) {
  if (props.busy) return
  clearTimeout(timer)
  if (picked.value !== null) { picked.value = null; covered.value = false; play('tick'); return }
  if (!cards[i]!.ok && !props.canFail) { play('error'); emit('blocked'); return }
  picked.value = i
  play('tick')
  timer = setTimeout(() => { covered.value = true }, 380)
}
function send() {
  if (picked.value === null || props.busy) return
  emit('submit', cards[picked.value]!.ok, root.value?.querySelectorAll('.option')[picked.value] ?? null)
}
</script>

<template>
  <div ref="root" class="quest-hand">
    <button v-for="(c, i) in cards" :key="i" type="button" class="option" :class="{ picked: picked === i, covered }" :data-quest="c.ok ? 'ok' : 'fail'" :aria-pressed="picked === i" :aria-label="picked !== null ? (picked === i ? '已选中这张，点一下重选' : '重新选择') : c.ok ? '成功' : '失败'" @click="pick(i)">
      <span class="body"><span class="front" :class="c.pattern"><b>{{ c.ok ? '成功' : '失败' }}</b></span><span class="rear" /></span>
    </button>
    <div class="next"><UiButton variant="primary" :disabled="picked === null || busy" data-act="card" @click="send">交出这张</UiButton><small>{{ picked === null ? '点一张牌' : '点牌可以重选' }}</small></div>
  </div>
</template>

<style scoped>
.quest-hand { display: flex; align-items: center; justify-content: center; gap: 10px; }
.option { flex: none; width: var(--opt, 56px); aspect-ratio: 5 / 7; padding: 0; border: 0; border-radius: 9px; background: none; perspective: 500px; cursor: pointer; transition: transform .28s var(--ease-spring); }
.option.picked { transform: translateY(-7px); } .option.picked .body { box-shadow: 0 0 0 3px var(--accent), 0 8px 16px -6px #0007; }
.body { position: relative; display: block; width: 100%; height: 100%; border-radius: 9px; box-shadow: 0 2px 7px #0005; transform-style: preserve-3d; transition: transform .4s var(--ease-out), box-shadow .2s; } .covered .body { transform: rotateY(180deg); }
.front, .rear { position: absolute; inset: 0; display: grid; place-items: center; border: 2px solid #b99a5b; border-radius: 9px; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.front { background-color: #f6edd6; color: #6d5a34; } .front b { padding: 2px 6px; border-radius: 6px; background: #f6edd6; font-size: 13.5px; font-weight: 650; }
.waves { background-image: repeating-radial-gradient(circle at 50% 120%, #e6d7b0 0 4px, transparent 4px 9px); } .weave { background-image: repeating-linear-gradient(45deg, #e6d7b0 0 2px, transparent 2px 8px), repeating-linear-gradient(-45deg, #e6d7b0 0 2px, transparent 2px 8px); }
.rear { transform: rotateY(180deg); background: repeating-linear-gradient(45deg, #1d2c4d 0 5px, #304470 5px 10px); border-color: #d9b866; }
.next { display: grid; justify-items: center; gap: 3px; } .next small { font-size: 11.5px; color: var(--text); } .next .ui-button { padding-inline: 14px; }
</style>
