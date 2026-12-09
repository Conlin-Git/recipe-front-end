<script setup lang="ts">
/**
 * 左侧会话列表：抽屉式展开（浮层覆盖，不挤压消息区）。
 * 默认收起；由头部按钮触发展开；选中会话/新对话后自动收起；点遮罩收起。
 */
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useChatStore } from '../../stores/chat'
import { useAuthStore } from '../../stores/auth'

defineProps<{ navigationOnly?: boolean }>()

const chatStore = useChatStore()
const authStore = useAuthStore()
const { conversations, currentConversationId, generatingIds } = storeToRefs(chatStore)

const emit = defineEmits<{
  more: []
  select: [id: number]
  create: []
  remove: [id: number]
  settings: []
  features: []
  assistant: []
}>()

// 默认收起（刷新页面保持收起态）
const collapsed = ref(true)

function handleSelect(id: number) {
  emit('select', id)
  collapsed.value = true
}

function handleCreate() {
  emit('create')
  collapsed.value = true
}

// 供头部按钮展开抽屉
defineExpose({
  open: () => {
    collapsed.value = false
  },
})
</script>

<template>
  <!-- 遮罩：点击收起抽屉 -->
  <div v-if="!collapsed" class="drawer-backdrop" @click="collapsed = true"></div>

  <!-- 抽屉：浮层展开，滑入动画 -->
  <aside class="drawer" :class="{ open: !collapsed }">
    <div class="drawer-header">
      <button v-if="authStore.isLoggedIn && !navigationOnly" class="new-chat-btn" @click="handleCreate"><AppIcon name="plus" :size="16" /> 新对话</button>
      <span v-else class="drawer-title">阿福</span>
      <button class="icon-btn" title="收起会话列表" @click="collapsed = true"><AppIcon name="fold" :size="18" /></button>
    </div>

    <div v-if="navigationOnly" class="drawer-body platform-navigation">
      <button class="settings-btn" type="button" @click="collapsed = true; emit('assistant')"><AppIcon name="chat" :size="16" /> 与阿福对话</button>
      <p class="platform-note">从一个问题开始。</p>
    </div>
    <ul v-else class="drawer-body">
      <li
        v-for="conv in conversations"
        :key="conv.id"
        :class="{ active: conv.id === currentConversationId }"
        :title="conv.title"
        @click="handleSelect(conv.id)"
      >
        <span class="title">{{ conv.title }}</span>
        <!-- 生成中：脉动点（切走后后端仍在生成）；完成后未读：红点（当前会话不打） -->
        <span
          v-if="generatingIds.includes(conv.id)"
          class="gen-dot"
          title="正在生成中"
        ></span>
        <span
          v-else-if="conv.unread && conv.id !== currentConversationId"
          class="unread-dot"
          title="有新回复"
        ></span>
        <button class="delete" type="button" aria-label="删除会话" title="删除会话" @click.stop="emit('remove', conv.id)"><AppIcon name="delete" :size="14" /></button>
      </li>
      <li v-if="chatStore.hasMoreConversations"><button type="button" @click="emit('more')">加载更多会话</button></li>
      <li v-if="conversations.length === 0" class="empty">{{ authStore.isLoggedIn ? '暂无历史会话' : '登录后查看历史会话' }}</li>
    </ul>

    <nav class="drawer-footer" aria-label="平台入口">
      <button class="settings-btn" type="button" aria-label="全部功能" @click="collapsed = true; emit('features')">
        <AppIcon name="features" :size="16" />
        功能
      </button>
      <button class="settings-btn" type="button" aria-label="设置" @click="collapsed = true; emit('settings')">
        <AppIcon name="settings" :size="16" />
        设置
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.delete { border: 0; padding: 2px; background: transparent; display: inline-flex; align-items: center; justify-content: center; color: inherit; cursor: pointer; }
.new-chat-btn, .icon-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.platform-navigation { padding-top: 1rem; }
.platform-note { padding: 0 .625rem; font-size: .75rem; color: var(--text); }
/* ===== 遮罩 ===== */
.drawer-backdrop {
  position: absolute;
  inset: 0;
  z-index: 50;
  background: rgba(0, 0, 0, 0.15);
  animation: fade-in 0.2s ease;
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ===== 抽屉（浮层，不挤压消息区） ===== */
.drawer {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 60;
  width: 13.75rem;
  display: flex;
  flex-direction: column;
  padding: 0.75rem;
  box-sizing: border-box;
  background: var(--bg, #fff);
  border-right: 1px solid var(--border, #e5e4e7);
  box-shadow: var(--shadow);
  /* 默认藏在左侧，open 时滑入 */
  transform: translateX(-105%);
  transition: transform 0.25s ease;
}

.drawer.open {
  transform: translateX(0);
}

.drawer-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.625rem;
}

.new-chat-btn {
  flex: 1;
  min-width: 0;
  padding: 0.5rem;
  border: 1px dashed var(--border, #e5e4e7);
  border-radius: 0.5rem;
  background: transparent;
  font-family: inherit;
  color: var(--text, #6b6375);
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.2s, color 0.2s;
}

.drawer-title { flex: 1; color: var(--text-h); font-size: 15px; font-weight: 600; }

.new-chat-btn:hover {
  border-color: var(--accent, #aa3bff);
  color: var(--accent, #aa3bff);
}

.icon-btn {
  flex-shrink: 0;
  width: 1.75rem;
  height: 1.75rem;
  border: none;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--text, #6b6375);
  font-size: 0.875rem;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.icon-btn:hover {
  background: var(--code-bg, #f4f3ec);
  color: var(--accent, #aa3bff);
}

.drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  list-style: none;
  margin: 0;
  padding: 0;
}

.drawer-body li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
  padding: 0.5rem 0.625rem;
  border-radius: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: var(--text, #6b6375);
  transition: background 0.15s, color 0.15s;
}

.drawer-body li:hover {
  background: var(--code-bg, #f4f3ec);
}

.drawer-body li.active {
  background: var(--accent-bg, rgba(170, 59, 255, 0.1));
  color: var(--accent, #aa3bff);
}

.drawer-body li.empty {
  justify-content: center;
  cursor: default;
  opacity: 0.6;
}

.drawer-body li.empty:hover {
  background: transparent;
}

/* 会话标题超长省略号（flex 子元素需 min-width:0 才能收缩） */
.title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 生成中脉动点：主题色呼吸动画 */
.gen-dot {
  flex-shrink: 0;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--accent, #aa3bff);
  animation: gen-pulse 1.2s ease-in-out infinite;
}

@keyframes gen-pulse {
  0%, 100% { opacity: 0.3; transform: scale(0.8); }
  50% { opacity: 1; transform: scale(1.15); }
}

/* 未读红点：后台生成完成的新回复 */
.unread-dot {
  flex-shrink: 0;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: #e5484d;
}

.delete {
  flex-shrink: 0;
  padding: 0 0.25rem;
  border-radius: 0.25rem;
  opacity: 0;
  transition: opacity 0.15s;
}

.drawer-body li:hover .delete,
.drawer-body li.active .delete {
  opacity: 0.6;
}

.delete:hover {
  opacity: 1 !important;
  color: #e5484d;
}

.drawer-footer { flex-shrink: 0; display: grid; gap: 4px; margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border); }
.settings-btn {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  padding: 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-family: inherit;
  font-size: 0.875rem;
  color: var(--text, #6b6375);
  cursor: pointer;
  white-space: nowrap;
  transition: transform 180ms var(--ease-spring), opacity 180ms ease;
}
.settings-btn:active { transform: translate3d(0, 0, 0) scale(.97); }
.settings-btn svg { flex-shrink: 0; width: 16px; height: 16px; }

.settings-btn:hover {
  color: var(--accent, #aa3bff);
  background: var(--code-bg, #f4f3ec);
}
</style>
