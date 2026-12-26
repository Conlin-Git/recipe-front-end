<script setup lang="ts">
import type { GameSession } from '../core/types'
import type { Move, Round } from './round'
import TableScene from './TableScene.vue'
defineProps<{ session: GameSession<Round, Move>; title: string; hint: string; color: string }>()
</script>
<template>
  <div class="round-table" :style="{ '--ink-wash': color }">
    <TableScene>
      <path d="M0 80Q540 285 1200 70V0H0ZM0 735Q650 485 1200 760V800H0Z" :fill="color" opacity=".12" />
      <path d="M25 38H1175V762H25Z" fill="none" :stroke="color" stroke-width="4" stroke-dasharray="12 12" opacity=".24" />
    </TableScene>
    <div class="round-center">
      <div class="round-ticket">
        <slot name="seal" />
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
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 15px;
  box-shadow: 0 3px 0 var(--border);
}
.round-ticket :deep(svg) {
  width: 56px;
  height: 52px;
  flex-shrink: 0;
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
  color: #30241b;
  background: #fff6df;
  border: 2px solid #49372a;
  border-radius: 11px;
  box-shadow: 0 3px 0 #715437;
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
  color: #fffdf7;
  border-color: #39291d;
}
.round-table :deep(.marked) {
  background: #ffdc79;
  transform: translateY(-3px);
  border-color: #a63218;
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
  .round-ticket :deep(svg) {
    width: 42px;
    height: 40px;
  }
  .round-board {
    gap: 7px;
  }
}

/* 窄屏按阅读顺序，横屏和桌面把操作区固定在棋盘右手边。 */
@container (min-width:600px) {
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
@container (min-width:880px) and (min-height:480px) {
  .round-center {
    padding: 24px;
    gap: 22px 36px;
  }
  .round-board {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 24px;
    padding: 22px;
  }
  .round-copy {
    font-size: 21px;
  }
  .round-ticket {
    padding: 15px;
  }
  .round-ticket :deep(svg) {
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
@container (min-width:600px) and (max-height:370px) {
  .round-center {
    gap: 7px 12px;
    padding: 3px 9px;
  }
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
@container (max-width:599px) and (max-height:570px) {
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
</style>
