<script setup lang="ts">
/** 入口：轮到我打就进场地，观战、复盘、已经收场后刷新进来的都看只读画面。 */
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import type { Action, State } from './engine'
import Play from './Play.vue'
import Watch from './Watch.vue'

const props = defineProps<{ session: GameSession<State, Action>; conn: RoomConnection | null }>()
// 只看进来那一刻：自己这局打完后仍留在场地上看最后局面。每一局外壳都会重新创建本组件
const { session } = props
const playing = session.mode !== 'replay' && session.mySeat !== null && !session.state.over && session.state.fate[session.mySeat] === 'play'
</script>

<template>
  <Play v-if="playing" :session="session" :conn="conn" />
  <Watch v-else :session="session" :conn="conn" />
</template>
