<script setup lang="ts">
/** 一条打卡。compact：菜谱弹窗里的横排小样式。 */
import { Flag, Heart, Scissors, Trash2 } from 'lucide-vue-next'
import { ref } from 'vue'
import { likeCheckin, type Checkin } from '../../api/life'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import UserAvatar from '../common/UserAvatar.vue'
import StarRating from './StarRating.vue'

const props = defineProps<{ item: Checkin; compact?: boolean; removable?: boolean }>()
const emit = defineEmits<{ remove: []; report: []; clip: []; recipe: [id: number]; liked: [value: { liked: boolean; likes: number }] }>()
const busy = ref(false)
async function like() {
  if (busy.value) return
  busy.value = true
  const before = { liked: props.item.liked, likes: props.item.likes }, liked = !before.liked
  emit('liked', { liked, likes: before.likes + (liked ? 1 : -1) })
  play(liked ? 'pop' : 'slide')
  try { emit('liked', await likeCheckin(props.item.id)) } catch (e) { emit('liked', before); toast.error(e instanceof Error ? e.message : '没有点上') } finally { busy.value = false }
}
const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
</script>

<template>
  <article class="checkin" :class="{ compact, card: !compact }">
    <img v-if="item.photo" class="photo" :src="item.photo" :alt="`${item.author}做的${item.recipe_name}`" :width="item.photo_w || undefined" :height="item.photo_h || undefined" loading="lazy" />
    <div class="body">
      <header v-if="!compact"><button v-if="item.recipe_id" type="button" class="dish" @click="emit('recipe', item.recipe_id)">{{ item.recipe_name }}</button><b v-else>{{ item.recipe_name }}</b></header>
      <StarRating :model-value="item.rating" readonly :size="compact ? 14 : 16" />
      <p v-if="item.note">{{ item.note }}</p>
      <footer><UserAvatar role="user" :avatar-url="item.avatar" :size="26" /><small>{{ item.author }}<i>{{ when(item.created_at) }}</i></small>
        <button v-if="!compact" type="button" class="act" aria-label="剪报" title="剪下来存图" @click="emit('clip')"><Scissors :size="15" /></button>
        <button v-if="removable" type="button" class="act" aria-label="删除打卡" @click="emit('remove')"><Trash2 :size="15" /></button>
        <button v-else-if="!compact" type="button" class="act" aria-label="举报" @click="emit('report')"><Flag :size="14" /></button>
        <button type="button" class="act heart" :class="{ on: item.liked }" :aria-pressed="item.liked" :aria-label="`赞，${item.likes}`" data-silent @click="like"><Heart :size="16" :fill="item.liked ? 'currentColor' : 'none'" /><span v-if="item.likes" class="num">{{ item.likes }}</span></button></footer>
    </div>
  </article>
</template>

<style scoped>
.checkin { overflow: hidden; }
.photo { width: 100%; height: auto; background: var(--surface-3); }
.body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 18px 20px 12px; }
.dish, header b { padding: 0; border: 0; background: none; color: var(--text-h); font-size: 16px; font-weight: 650; line-height: 1.45; text-align: left; } .dish:hover { color: var(--accent); }
p { color: var(--text-h); font-size: 14px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere; }
footer { display: flex; align-items: center; gap: 9px; min-height: 40px; }
small { flex: 1; min-width: 0; overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; } small i { margin-left: 8px; color: var(--text-faint); font-style: normal; }
.act { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 40px; height: 40px; padding: 0 8px; border: 0; border-radius: 10px; background: none; color: var(--text-faint); font-size: 13px; } .act:hover { background: var(--surface-3); }
.heart.on { color: var(--rose); }
.compact { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 14px; padding: 14px 0; } .compact + .compact { border-top: 1px solid var(--border); }
.compact .photo { width: 84px; height: 84px; border-radius: 12px; object-fit: cover; } .compact .body { grid-column: 2; gap: 5px; padding: 0; } .compact:not(:has(.photo)) .body { grid-column: 1 / -1; } .compact footer { min-height: 34px; } .compact .act { height: 34px; }
</style>
