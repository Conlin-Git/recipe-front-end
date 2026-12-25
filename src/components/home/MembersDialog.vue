<script setup lang="ts">
/** 站里有哪些人：新加入的在前，一页一页往下翻。只有管理员点得开，名单也由后端把关。 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { getMembers, type Account } from '../../api/admin'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import EmptyState from '../ui/EmptyState.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const people = ref<Account[]>([])
const total = ref(0)
const next = ref<number | null>(null)
const loading = ref(false)
const failed = ref('')

/** 关掉再打开会从头取，上一次没回来的作废 */
let version = 0
async function load(more = false) {
  const own = more ? version : ++version
  loading.value = true
  failed.value = ''
  try {
    const page = await getMembers(more ? next.value ?? undefined : undefined)
    if (own !== version) return
    people.value = more ? [...people.value, ...page.items] : page.items
    total.value = page.total
    next.value = page.next
  } catch (e) { if (own === version) failed.value = e instanceof Error ? e.message : '没有取到' } finally { if (own === version) loading.value = false }
}
watch(() => props.open, (open) => { if (open) void load(); else { version++; people.value = []; next.value = null } }, { immediate: true })
onBeforeUnmount(() => { version++ })
const day = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <BaseDialog :open="open" :title="total ? `${total} 位亲友` : '亲友'" @close="emit('close')">
    <EmptyState v-if="failed && !people.length" mood="mend" title="没有取到" :description="failed"><UiButton @click="load()">重试</UiButton></EmptyState>
    <div v-else-if="!people.length" class="skeleton wait" />
    <template v-else>
      <ul>
        <li v-for="a in people" :key="a.id">
          <UserAvatar role="user" :avatar-url="a.avatar_url" :size="38" />
          <span class="who"><b>{{ a.nickname || a.username }}<i v-if="a.admin">管理员</i><i v-if="a.banned" class="bad">已停用</i><i v-else-if="a.muted_until" class="bad">禁言中</i></b><small>@{{ a.username }}</small></span>
          <time class="num" :datetime="a.created_at">{{ day(a.created_at) }} 加入</time>
        </li>
      </ul>
      <p v-if="failed" class="failed" role="alert">{{ failed }}</p>
      <UiButton v-if="next" block class="more" :loading="loading" @click="load(true)">再看一些</UiButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.wait { height: 240px; }
ul { margin: -6px 0 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 8px 2px; } li + li { border-top: 1px dashed var(--border-strong); }
.who { flex: 1; min-width: 0; } .who b, .who small { display: block; overflow-wrap: anywhere; } .who b { color: var(--text-h); font-size: 14.5px; font-weight: 700; line-height: 1.4; } .who small { font-size: 12.5px; line-height: 1.4; }
i { display: inline-block; margin-left: 7px; padding: 1px 8px; border-radius: 99px; background: var(--surface-3); color: var(--text); font-size: 11px; font-style: normal; font-weight: 600; line-height: 1.6; } .bad { background: var(--danger); color: #fff; }
time { flex: none; font-size: 12.5px; }
.more { margin-top: 14px; } .failed { margin-top: 12px; color: var(--danger); font-size: 13px; }
</style>
