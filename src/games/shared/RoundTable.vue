<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { ambient } from '../../design-system/lively'
import { roundMark } from './roundFeedback'
import BaseDialog from '../../components/common/BaseDialog.vue'
import type { GameModule } from '../core/registry'
import type { GameSession } from '../core/types'
import type { Move, Round } from './round'
import TableScene from './TableScene.vue'
const props = defineProps<{ session: GameSession<Round, Move>; title: string; hint: string; color: string; rules: GameModule['rules'] }>()
const reading = ref(false)
const stamp = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
const stop = props.session.onEvents((events, state, previous) => {
  clearTimeout(timer)
  stamp.value = ''
  if (!events.length || props.session.mode === 'replay' || document.hidden || !ambient() || reading.value) return
  stamp.value = roundMark(state, previous)
  if (stamp.value) timer = setTimeout(() => { stamp.value = '' }, 720)
})
onBeforeUnmount(() => { stop(); clearTimeout(timer) })
</script>
<template>
  <div class="round-table" :style="{ '--ink-wash': color }">
    <TableScene>
      <path d="M0 80Q540 285 1200 70V0H0ZM0 735Q650 485 1200 760V800H0Z" :fill="color" opacity=".12" />
      <path d="M60 38Q296 32 564 39T1146 38Q1176 39 1174 72Q1168 340 1176 726Q1177 762 1141 761Q783 757 572 763T60 761Q24 763 26 730Q31 407 24 74Q23 38 60 38Z"
        fill="none" :stroke="color" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="12 12" opacity=".21" />
    </TableScene>
    <div class="round-center">
      <div class="round-ticket">
        <button class="round-guide" type="button" aria-label="规则速查" title="规则速查" @click="reading = true">
          <!-- 各桌只填图案，线宽、画幅和圆头墨线共用。 -->
          <svg class="round-seal" width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="#211b16"
            stroke-linejoin="round" stroke-linecap="round" stroke-width="2" aria-hidden="true">
            <slot name="seal" />
          </svg>
          <b aria-hidden="true">?</b>
          <span v-if="stamp" :key="session.state.step" class="round-stamp" aria-hidden="true">{{ stamp }}</span>
        </button>
        <div class="round-copy">
          <b>{{ title }}</b>
          <div :key="session.state.step" class="round-note">{{ session.state.news }}</div>
        </div>
      </div>
      <div class="round-board"><slot /></div>
      <div class="round-help">
        {{
          session.result
            ? session.result.reason
            : session.mode === 'replay'
              ? '正在复盘'
              : session.mySeat === null
                ? '观战中'
                : session.isMyTurn
                  ? hint
                  : '等待' +
                    session.active
                      .map((i) => session.players[i]?.name.slice(0, 5))
                      .slice(0, 3)
                      .join('、') +
                    '行动'
        }}
      </div>
      <div class="round-actions"><slot name="controls" /></div>
    </div>
    <BaseDialog :open="reading" title="规则速查" icon="book" @close="reading = false">
      <div class="round-rules">
        <div v-for="part in rules" :key="part.title">
          <strong>{{ part.title }}</strong>
          <p v-for="line in part.items" :key="line">{{ line }}</p>
        </div>
      </div>
    </BaseDialog>
  </div>
</template>
<style scoped>
.round-table {
  position: relative;
  isolation: isolate;
  container-type: size;
  height: 100%;
  width: 100%;
  overflow: auto;
  color: var(--text-h);
  display: flex;
  flex-direction: column;
  align-items: center;
}
.round-center {
  width: 100%;
  max-width: 560px;
  margin-inline: auto;
  margin-top: auto;
  margin-bottom: auto;
  padding: 10px 12px 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex-shrink: 0;
}
.round-ticket {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1.5px solid var(--border-strong);
  border-image: var(--nib-ctl);
  background: var(--surface);
  border-radius: 15px;
  box-shadow: 0 3px 0 var(--edge-3d);
}
.round-seal {
  width: 56px;
  height: 52px;
  flex-shrink: 0;
}
.round-guide {
  position: relative;
  flex: none;
  padding: 0;
  border: 0;
  background: transparent;
  border-radius: 10px;
  transition: transform 0.16s;
}
.round-guide b {
  position: absolute;
  bottom: 0;
  right: -4px;
  width: 18px;
  height: 18px;
  line-height: 17px;
  font-size: 14px;
  text-align: center;
  border-radius: 47% 53% 44% 56%;
  background: var(--accent-solid);
  box-shadow: 0 1.5px 0 var(--accent-dark);
  color: var(--on-accent);
  transform: rotate(9deg);
}
.round-stamp {
  position: absolute;
  top: 5px;
  left: 0;
  width: 100%;
  padding: 3px 0;
  background: var(--ivory);
  border: 2px solid #a63218;
  border-image: var(--pen-ctl-bad, none) 39 / 8px var(--pen-tile, stretch);
  border-radius: 8px 7px 9px 6px;
  font-family: var(--serif);
  transform: rotate(-9deg);
  color: #a63218;
  font-size: 16px;
  font-weight: 900;
  pointer-events: none;
  animation: press-seal 0.3s var(--ease-spring) both;
}
@keyframes press-seal {
  from { transform: scale(1.55) rotate(-18deg); opacity: 0.1; }
  to { transform: scale(1) rotate(-9deg); opacity: 1; }
}
.round-rules {
  display: flex;
  flex-direction: column;
  gap: 12px;
  line-height: 1.65;
  color: var(--text);
}
.round-rules strong {
  color: var(--text-h);
  font-family: var(--serif);
  border-bottom: 2px solid var(--wood-mid);
  border-radius: 0 0 42% 13%;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .round-guide:hover { transform: rotate(-6deg); }
  .round-table :deep(.piece:enabled:hover) { transform: translateY(-2px); }
}
.round-copy {
  flex: 1;
  min-width: 0;
  font-size: 17px;
}
.round-note {
  color: var(--text);
  font-size: 13px;
  line-height: 1.5;
  margin-top: 3px;
}
.round-board {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
}
.round-help {
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  line-height: 1.45;
}
.round-table :deep(.strip) {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  width: 100%;
  align-items: center;
  gap: 7px;
}
.round-table :deep(.label) {
  font-size: 13px;
  color: var(--text);
  text-align: center;
}
.round-table :deep(.piece) {
  padding: 7px 10px;
  min-width: 41px;
  min-height: 43px;
  font-size: 15px;
  font-weight: 800;
  color: var(--ink);
  background: var(--ivory);
  border: 2px solid var(--paint-brown);
  border-image: var(--nib-sm);
  border-radius: 11px;
  box-shadow: 0 2.5px 0 var(--ivory-edge);
  line-height: 1.3;
  transition: transform 0.15s;
}
.round-table :deep(button:enabled) {
  cursor: pointer;
}
.round-table :deep(button:enabled:active) {
  transform: translateY(2px);
  box-shadow: none;
}
.round-table :deep(.commit) {
  flex: 1;
  background: var(--ink-wash);
  color: var(--ivory);
  border-color: var(--ink);
  border-image: var(--nib-on);
  border-image-width: 11px;
  box-shadow: 0 2.5px 0 var(--paint-brown);
}
.round-table :deep(.marked) {
  background: #ffdc79;
  transform: translateY(-3px);
  border-color: #a63218;
  border-image-source: none;
  box-shadow: 0 3px 0 var(--wood-dark);
}
.round-table :deep(.commit:disabled) {
  opacity: 0.55;
}
@media (prefers-reduced-motion: no-preference) {
  .round-note {
    animation: news-fall 0.22s ease-out;
  }
}
@keyframes news-fall {
  from {
    opacity: 0.25;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@container (max-height:610px) {
  .round-center {
    gap: 8px;
    padding: 5px 8px 10px;
  }
  .round-ticket {
    padding: 4px 8px;
  }
  .round-seal {
    width: 42px;
    height: 40px;
  }
  .round-board {
    gap: 7px;
  }
}

/* 窄屏按阅读顺序，横屏和桌面把操作区固定在棋盘右手边。 */
@container (min-width:500px) and (min-aspect-ratio:1/1) {
  .round-center {
    max-width: 1050px;
    display: grid;
    grid-template-columns: 1.55fr 1fr;
    grid-template-rows: auto auto auto;
    align-items: center;
    align-content: center;
    gap: 14px 22px;
    padding: 12px;
  }
  .round-board {
    grid-column: 1;
    grid-row: 1 / 4;
    min-width: 0;
  }
  .round-ticket {
    grid-column: 2;
    grid-row: 1;
    align-self: end;
  }
  .round-help {
    grid-column: 2;
    grid-row: 2;
  }
  .round-actions {
    grid-column: 2;
    grid-row: 3;
    align-self: start;
    min-width: 0;
  }
  .round-actions :deep(button) {
    min-height: 48px;
  }
}
/* 平板竖屏：照手机的顺序从上往下排，只是放宽 */
@container (min-width:500px) and (max-aspect-ratio:1/1) {
  .round-center { max-width: 660px; gap: 18px; }
}
@container (min-width:880px) and (min-height:480px) {
  .round-center {
    padding: 24px;
    gap: 22px 36px;
  }
  .round-board {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-image: var(--nib-sheet);
    border-radius: 24px;
    padding: 22px;
  }
  .round-copy {
    font-size: 21px;
  }
  .round-ticket {
    padding: 15px;
  }
  .round-seal {
    width: 72px;
    height: 72px;
  }
  .round-note,
  .round-help,
  .round-table :deep(.label) {
    font-size: 15px;
  }
  .round-actions :deep(.strip) {
    gap: 12px;
  }
  .round-actions :deep(.piece) {
    font-size: 16px;
    min-height: 54px;
  }
}
@container (min-width:500px) and (max-height:400px) {
  .round-center {
    gap: 7px 12px;
    padding: 3px 9px;
  }
  .round-ticket { gap: 7px; padding: 4px 6px; }
  .round-copy { font-size: 14px; }
  .round-note { font-size: 12px; line-height: 1.3; }
  .round-help { font-size: 13px; }
  .round-actions :deep(.piece) {
    font-size: 14px;
    padding: 4px 7px;
    min-height: 41px;
  }
  .round-board :deep(.label) {
    font-size: 12px;
  }
  .round-board :deep(.strip) {
    gap: 5px;
  }
}
@container (max-width:499px) and (max-height:570px) {
  .round-board :deep(.piece) {
    padding: 5px 8px;
  }
  .round-copy {
    font-size: 15px;
  }
  .round-note {
    font-size: 12px;
    line-height: 1.3;
    margin-top: 2px;
  }
  .round-center {
    gap: 6px;
    padding: 4px 8px 6px;
  }
  .round-board :deep(.label) {
    font-size: 12px;
  }
  .round-help {
    font-size: 13px;
  }
  .round-actions :deep(.piece) {
    padding: 4px 6px;
  }
}
/* 极矮竖屏保留操作和局势，缩短标题与控件间空隙。 */
@container (max-width:499px) and (max-height:465px) {
  .round-center { gap: 4px; padding: 3px 7px 6px; }
  .round-ticket { padding: 2px 6px; }
  .round-copy { font-size: 14px; }
  .round-note { margin-top: 0; line-height: 1.2; }
  .round-help { line-height: 1.25; }
  .round-table :deep(.strip) { gap: 4px; }
  .round-table :deep(.piece) { min-height: 38px; font-size: 14px; }
  .round-board :deep(.label) { line-height: 1.25; }
}
@container (max-width:499px) and (orientation:landscape) {
  .round-center {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    grid-template-rows: auto auto auto;
    align-items: center;
    gap: 1vmin 2vmin;
  }
  .round-board { grid-area: 1 / 1 / 4 / 2; min-width: 0; }
  .round-ticket, .round-actions, .round-help { grid-column: 2; min-width: 0; }
  .round-seal { display: none; }
  .round-actions :deep(.piece) { min-height: 32px; padding: 3px 5px; }
}
.round-table .round-actions :deep(.piece) { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
