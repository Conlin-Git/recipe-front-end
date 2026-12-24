<script setup lang="ts">
/** 客厅底边的抽屉把手，也负责把抽屉接到外壳上：⌘K 和「我的」打开的是同一只。把手浮在桌沿，不占首页的高度。 */
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import { useUiStore } from '../../stores/ui'

const route = useRoute()
const ui = useUiStore()
// 没下载成功时收回打开状态并说一声，不然点了一直没反应
const DeskDrawer = defineAsyncComponent({ loader: () => import('./DeskDrawer.vue'), onError: (_error, _retry, fail) => { ui.drawerOpen = false; toast.error('抽屉没有加载出来，刷新一下再试', { duration: 6000, action: { label: '刷新', run: () => location.reload() } }); fail() } })
const home = computed(() => route.path === '/')
function open() { play('wood'); vibrate(6); ui.drawerOpen = true }
// 往上一提也算拉开；点按由 click 处理
let from: number | null = null, dragged = false
function down(e: PointerEvent) { from = e.clientY; dragged = false; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
function up(e: PointerEvent) { if (from !== null && from - e.clientY > 14) { dragged = true; open() } from = null }
function click() { if (!dragged) open(); dragged = false }
</script>

<template>
  <button v-if="home" type="button" class="pull" data-silent aria-haspopup="dialog" aria-label="拉开桌子的抽屉" title="拉开桌子的抽屉" @pointerdown="down" @pointerup="up" @pointercancel="from = null" @click="click"><i aria-hidden="true" /></button>
  <DeskDrawer v-if="ui.drawerOpen" @close="ui.drawerOpen = false" />
</template>

<style scoped>
/* 手机上骑在底栏的上沿，电脑上贴着窗口底边：两处都在备案号下面、导航按钮上面的空隙里，谁也不挡 */
.pull { position: fixed; z-index: 41; left: 50%; bottom: calc(var(--tabbar-h) + var(--safe-b) - 7px); display: grid; place-items: center; width: 92px; height: 19px; margin-left: -46px; padding: 0; border: 0; background: none; touch-action: none; animation: pull-in .4s ease both; }
.pull i { width: 46px; height: 11px; border: 1.5px solid var(--ink); border-radius: 3px 3px 9px 9px; background: linear-gradient(#fce8a8, #d6941b 55%, #a86a0c); box-shadow: 0 1.5px 0 #0003; transition: transform .2s var(--ease-spring); }
.pull:active i { transform: translateY(-3px); } @media (hover: hover) { .pull:hover i { transform: translateY(-2px) scale(1.06); } }
@keyframes pull-in { from { opacity: 0; } }
@media (min-width: 768px) { .pull { bottom: 0; } }
@media (max-height: 520px) { .pull { display: none; } }
</style>
