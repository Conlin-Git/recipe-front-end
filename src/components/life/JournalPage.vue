<script setup lang="ts">
/** 手账本的一页纸：点阵纸面、页码小戳、张数。便条放在插槽里；翻页的纸片两面也用它。 */
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import { pageLabel } from './journalAssets'

defineProps<{ page: number; count: number; /** 这页有什么已经知道了，没知道之前不说「还空着」 */ ready: boolean; marked?: boolean; /** 没取到，可以重试 */ broken?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="j-page">
    <div class="j-head"><span class="j-stamp num">PAGE {{ pageLabel(page) }}<template v-if="marked"> · <HandIcon name="bookmark" :size="13" /></template></span><span v-if="ready" class="num">{{ count }} 张</span></div>
    <div v-if="!ready || !count" class="j-empty"><template v-if="ready"><HandIcon name="pencil" :size="28" /><p>第 {{ page }} 页还空着，随便往这儿贴</p></template><template v-else-if="broken"><p>这一页没有取到</p><button type="button" @pointerdown.stop @click="$emit('retry')">重试</button></template><p v-else>正在取这一页…</p></div>
    <slot />
  </div>
</template>

<style scoped>
/* 纸面由外层铺，这里是透的：贴在书脊边上的便条，圆印能探到对页去，不会被切掉一块 */
.j-page { position: relative; z-index: 1; isolation: isolate; container-type: size; min-width: 0; user-select: none; -webkit-user-select: none; }
/* 正拿着便条的那页抬高一层，便条才能从书脊上面过去 */
.j-page.has-drag { z-index: 24; }
/* 对页亮起淡朱砂虚框：松手就贴到这儿 */
.j-page::after { content: ''; position: absolute; inset: 7px; border: 2px dashed var(--accent); border-radius: 9px; opacity: 0; pointer-events: none; transition: opacity .18s; } .j-page.drop-target::after { opacity: .6; }
.j-head { position: absolute; top: 12px; left: 16px; right: 16px; display: flex; align-items: center; justify-content: space-between; color: var(--book-ink); font-size: 11px; pointer-events: none; }
.j-stamp { padding: 2px 8px; border: 1.2px dashed rgba(140, 98, 57, .45); border-radius: 5px; font-size: 10.5px; font-weight: 800; letter-spacing: .05em; }
.j-empty { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 6px; color: var(--book-ink); font-size: 13px; pointer-events: none; } .j-empty .hand-icon { opacity: .8; } .j-empty p { color: inherit; font-size: inherit; } .j-empty button { min-height: 40px; padding: 0 18px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 700; pointer-events: auto; }
</style>
