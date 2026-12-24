<script setup lang="ts">
/**
 * 折纸角：放进任何一张定位过的卡片里，右上角就能折。折下来收藏，再点抚平；鼠标移到卡片上纸角先翘一翘。
 * 两层：底下露出桌面的缺口，上面是折过来的纸背。只有三角形那一块能点，不挡卡片上别的按钮。
 */
import { computed } from 'vue'
import { toast } from '../../composables/useToast'
import { comicPop, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import { earsKept, foldEar, isFolded, type EarKind } from '../../utils/dogEars'

/** behind 是卡片后面的颜色，露在缺口里；what 是读屏念的收藏说法 */
const props = withDefaults(defineProps<{ kind: EarKind; id: string | number; name: string; size?: number; behind?: string; what?: string }>(), { size: 34, behind: 'var(--canvas)', what: '折角收藏' })
const folded = computed(() => isFolded(props.kind, props.id))
function fold(e: Event) {
  const on = foldEar(props.kind, props.id, props.name)
  play('fold')
  if (!earsKept.value) toast.error('这台设备不让存东西，折角关掉页面就没了')
  vibrate(6)
  if (on) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); comicPop({ x: r.left + r.width / 2, y: r.bottom + 8 }, '折好啦', TINTS.pine) }
}
</script>

<template>
  <button type="button" class="dog-ear" :class="{ folded }" data-silent :style="{ '--full': `${size}px`, '--behind': behind }" :aria-pressed="folded" :aria-label="`${what}：${name}`" :title="folded ? '抚平纸角' : what" @click.stop="fold" @pointerdown.stop><i class="gap" /><i class="flap" /></button>
</template>

<style scoped>
.dog-ear { --fold: 0px; position: absolute; z-index: 3; right: -1.5px; top: -1.5px; width: max(var(--full), 40px); height: max(var(--full), 40px); padding: 0; border: 0; border-radius: 0; background: none; clip-path: polygon(-30% -30%, 100% -30%, 100% 100%); }
.dog-ear i { position: absolute; right: 0; top: 0; width: var(--fold); height: var(--fold); transition: width .3s var(--ease-spring), height .3s var(--ease-spring); }
/* 缺口：把卡片的圆角和描边一起盖掉，露出后面的颜色 */
.gap { background: linear-gradient(225deg, transparent 38%, rgba(38, 28, 16, .2) 50%), var(--behind); clip-path: polygon(0 0, 100% 0, 100% 100%); }
.flap { background: linear-gradient(225deg, transparent 49.5%, var(--edge-3d) 50%, var(--surface-3) 57%, var(--surface-2) 74%, var(--surface) 100%); border-bottom-left-radius: 6px; filter: drop-shadow(-2px 2px 2px rgba(38, 28, 16, .26)); }
.folded { --fold: var(--full); }
/* 没折的时候先露一点点角，让人知道这里能折 */
.dog-ear:not(.folded) { --fold: 9px; } .dog-ear:not(.folded):focus-visible { --fold: 16px; outline: none; }
@media (hover: hover) { :hover > .dog-ear:not(.folded) { --fold: 15px; } .dog-ear:not(.folded):hover { --fold: 20px; } }
</style>
