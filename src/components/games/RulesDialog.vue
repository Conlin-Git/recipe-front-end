<script setup lang="ts">
/** 规则弹窗：先给目标、回合三步和图例，再列完整规则。局内当速查卡用。 */
import { ChevronRight, Footprints, Target } from 'lucide-vue-next'
import type { GameGuide, GameModule } from '../../games/core/registry'
import BaseDialog from '../common/BaseDialog.vue'
import MascotFigure from '../mascot/MascotFigure.vue'
import type { Wear } from '../mascot/wear'
import UiButton from '../ui/UiButton.vue'
defineProps<{ open: boolean; name: string; extensions?: string[]; /** 桌灵客串时的打扮 */ wear?: Wear; rules: GameModule['rules']; guide?: GameGuide; /** 已经在对局里，可以重播引导 */ tour?: boolean }>()
const emit = defineEmits<{ close: []; tour: [] }>()
</script>
<template>
  <BaseDialog :open="open" :title="`${name}怎么玩`" wide @close="emit('close')">
    <section v-if="extensions?.length"><h3>本局扩展</h3><ul><li v-for="line in extensions" :key="line">{{ line }}</li></ul></section>
    <div v-if="guide" class="guide">
      <p class="goal"><MascotFigure :size="54" :wear="wear" plain /><span><small><Target :size="13" />怎么赢</small><b>{{ guide.goal }}</b></span></p>
      <ol class="flow"><li v-for="(f, i) in guide.flow" :key="f.title"><span class="no num">{{ i + 1 }}</span><b>{{ f.title }}</b><small>{{ f.text }}</small><ChevronRight v-if="i < guide.flow.length - 1" class="next" :size="18" aria-hidden="true" /></li></ol>
      <div v-if="guide.legend" class="legend"><h3>{{ guide.legend.title }}</h3><ul><li v-for="l in guide.legend.items" :key="l.label"><i v-if="l.color" :style="{ background: l.color }" /><b>{{ l.label }}</b><span v-if="l.chips" class="chips"><em v-for="(c, i) in l.chips" :key="i" :style="{ background: c.color }">{{ c.text }}</em></span><span v-if="l.text">{{ l.text }}</span></li></ul></div>
      <UiButton v-if="tour" size="sm" class="replay" @click="emit('close'); emit('tour')"><Footprints :size="15" />重新播放引导</UiButton>
    </div>
    <section v-for="part in rules" :key="part.title"><h3>{{ part.title }}</h3><ul><li v-for="item in part.items" :key="item">{{ item }}</li></ul></section>
  </BaseDialog>
</template>
<style scoped>
section + section { margin-top: 26px; }
h3 { margin-bottom: 9px; font-size: 16px; }
section ul { margin: 0; padding-left: 1.2em; list-style: disc; }
section li { margin: 8px 0; font-size: 15px; line-height: 1.75; }
section li::marker { color: var(--text-faint); }
.guide { display: grid; gap: 16px; margin-bottom: 28px; }
.goal { display: flex; align-items: flex-start; align-items: center; gap: 13px; padding: 12px 16px; border: 1.5px solid var(--accent-border); border-radius: 14px; background: var(--accent-soft); } .goal > :first-child { flex: none; } .goal small { display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 700; color: var(--accent); } .goal b { color: var(--text-h); font-size: 15.5px; line-height: 1.6; }
.flow { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; margin: 0; padding: 0; list-style: none; }
.flow li { position: relative; display: grid; align-content: start; gap: 4px; padding: 14px 15px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); } .flow b { color: var(--text-h); font-size: 14.5px; } .flow small { font-size: 13px; line-height: 1.6; }
.no { display: grid; place-items: center; width: 24px; height: 24px; margin-bottom: 4px; border-radius: 50%; background: var(--accent-solid); color: #fff; font-size: 13px; font-weight: 700; }
.next { position: absolute; right: -20px; top: 50%; margin-top: -9px; color: var(--text-faint); }
.legend { padding: 15px 18px; border: 1px solid var(--border); border-radius: 14px; } .legend ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(255px, 1fr)); gap: 9px 22px; margin: 0; padding: 0; list-style: none; }
.legend li { display: flex; align-items: center; gap: 9px; min-width: 0; font-size: 13.5px; line-height: 1.55; } .legend li > i { flex: none; width: 13px; height: 13px; border-radius: 4px; box-shadow: inset 0 0 0 1px #0002; } .legend b { flex: none; color: var(--text-h); }
.chips { display: flex; flex-wrap: wrap; gap: 4px; } .chips em { padding: 0 7px; border-radius: 6px; color: #fff; font-size: 12px; font-style: normal; font-weight: 600; line-height: 20px; text-shadow: 0 1px 1px #0005; }
.replay { justify-self: start; }
@media (max-width: 640px) { .flow { grid-template-columns: minmax(0, 1fr); gap: 10px; } .flow li { grid-template-columns: auto minmax(0, 1fr); gap: 0 12px; } .no { grid-row: span 2; margin: 2px 0 0; } .next { display: none; } }
</style>
