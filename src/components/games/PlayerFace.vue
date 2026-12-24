<script setup lang="ts">
/** 对局里的头像：AI 牌友画自己的样子和表情，真人照旧是头像。名单里没有的 AI（早先开的房间）退回默认小人。 */
import { computed } from 'vue'
import { palOf, type PalMood } from '../../games/pals'
import UserAvatar from '../common/UserAvatar.vue'
import { palSvg } from './palArt'

const props = withDefaults(defineProps<{ player: { kind?: string; /** 房间成员名单里用它标 AI */ ai?: boolean; name: string; avatar?: string | null } | null | undefined; size?: number; mood?: PalMood }>(), { size: 36, mood: 'calm' })
const art = computed(() => ((props.player?.kind === 'ai' || props.player?.ai) && palOf(props.player.name) ? palSvg(props.player.name, props.mood) : ''))
</script>

<template>
  <svg v-if="art" class="pal" viewBox="0 0 64 64" :width="size" :height="size" aria-hidden="true" v-html="art" />
  <UserAvatar v-else role="user" :avatar-url="player?.avatar" :size="size" />
</template>

<style scoped>
.pal { display: block; flex: none; overflow: visible; }
[data-theme='dark'] .pal { filter: brightness(.9); }
</style>
