<script setup lang="ts">
/** 离开前先问清楚：是暂时离开（座位、语音都留着），还是不玩了。点离开、按返回、去别的页面走的都是这一个。 */
import { ChefHat, Coffee, DoorOpen, GlassWater, LogOut, Phone } from 'lucide-vue-next'
import { ref, watch, type Component } from 'vue'
import type { AwayWhy } from '../../games/core/away'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'

/** stay：能不能先放着。entangled：想去的是另一桌，两桌不能都留着 */
const props = defineProps<{ open: boolean; online: boolean; alone: boolean; talking: boolean; seated: boolean; host: boolean; stay: boolean; entangled: boolean; /** 不玩了会怎样 */ cost: string; /** 想去的页面叫什么 */ to: string; why?: AwayWhy }>()
const emit = defineEmits<{ close: []; away: [why: AwayWhy, quiet: boolean]; quit: []; dissolve: [] }>()
const WHY: Array<{ id: Exclude<AwayWhy, ''>; icon: Component; text: string }> = [{ id: 'water', icon: GlassWater, text: '倒杯水' }, { id: 'phone', icon: Phone, text: '接电话' }, { id: 'recipe', icon: ChefHat, text: '看菜谱' }, { id: 'soon', icon: DoorOpen, text: '马上回来' }]
const why = ref<AwayWhy>(''), quiet = ref(false)
watch(() => props.open, (open) => { if (open) { why.value = props.why ?? ''; quiet.value = false } })
</script>

<template>
  <BaseDialog :open="open" :title="stay ? '暂时离开，还是不玩了？' : '离开这局？'" @close="emit('close')">
    <div class="leave">
      <button v-if="stay" type="button" class="choice stay" @click="emit('away', why, quiet)"><Coffee :size="22" /><span><b>暂时离开{{ to && `，去${to}` }}</b><small>{{ !online ? '整桌停住等你，进度也存在这台设备上，关掉再来都能接着打。' : `${seated ? '座位留着' : '接着看这一桌'}${talking ? '，语音不断' : ''}。${!seated ? '' : alone ? '桌上没有别人在等，多久回来都行。' : '轮到你会喊你，60 秒没回来 AI 先替你打。'}` }}</small></span></button>
      <div v-if="stay && online && !alone" class="whys" role="group" aria-label="告诉大家你去干嘛，可以不选"><button v-for="w in WHY" :key="w.id" type="button" :aria-pressed="why === w.id" @click="why = why === w.id ? '' : w.id"><component :is="w.icon" :size="15" />{{ w.text }}</button></div>
      <p v-if="entangled" class="note">同一时间只能留一桌，去别的桌就要先离开这里。</p>
      <button type="button" class="choice bye" @click="emit('quit')"><LogOut :size="22" /><span><b>不玩了，离开这局</b><small>{{ cost }}</small></span></button>
      <div class="foot"><label v-if="stay"><input v-model="quiet" type="checkbox" />这桌别再问，直接算暂时离开</label><UiButton v-if="host" size="sm" variant="ghost" @click="emit('dissolve')">解散房间</UiButton><UiButton size="sm" @click="emit('close')">继续玩</UiButton></div>
    </div>
  </BaseDialog>
</template>

<style scoped>
.leave { display: grid; gap: 12px; }
.choice { display: flex; align-items: flex-start; gap: 13px; width: 100%; padding: 13px 15px 14px; border: 1.5px solid var(--border-strong); border-radius: 15px; background: var(--surface); color: var(--text-h); text-align: left; box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; }
.choice:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.choice svg { margin-top: 1px; } .choice span { flex: 1; min-width: 0; } .choice b { display: block; font-size: 15.5px; font-weight: 800; line-height: 1.4; } .choice small { display: block; margin-top: 2px; color: var(--text); font-size: 12.5px; line-height: 1.6; }
.stay { border-color: var(--pine); background: linear-gradient(var(--pine-soft), var(--pine-soft)), var(--surface); } .stay svg { color: var(--pine); } .bye svg { color: var(--danger); }
.whys { display: flex; flex-wrap: wrap; gap: 8px; }
.whys button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 13px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 650; } .whys [aria-pressed='true'] { border-color: var(--pine); background: linear-gradient(var(--pine-soft), var(--pine-soft)), var(--surface); color: var(--pine); }
.note { font-size: 13px; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; } .foot label { display: inline-flex; align-items: center; gap: 9px; min-height: 40px; margin-right: auto; font-size: 12.5px; } .foot input { width: 18px; height: 18px; accent-color: var(--pine); }
@media (max-height: 500px) and (orientation: landscape) { .leave { gap: 9px; } .choice { padding: 9px 13px 10px; } .whys button { min-height: 36px; padding: 0 11px; } :global(.dialog:has(.leave)) { max-width: 560px; max-height: 96dvh; } }
</style>
