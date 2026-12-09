<script setup lang="ts">
import { ref } from 'vue'
import ConversationList from '../../components/chat/ConversationList.vue'
import MisakaPortrait from '../../components/misaka/MisakaPortrait.vue'
import FilingLinks from '../../components/common/FilingLinks.vue'

const draft = defineModel<string>('draft', { default: '' })
const emit = defineEmits<{
  navigate: [page: 'assistant' | 'gaokao-guide' | 'naming' | 'fortune']
  ask: [question: string]
  settings: []
}>()
const navigation = ref<InstanceType<typeof ConversationList> | null>(null)
const features = [
  { page: 'gaokao-guide', title: '高考指南', description: '按位次查院校，比较冲稳保志愿。' },
  { page: 'naming', title: '命理命名分析', description: '生成人名、笔名、网名，或分析姓名。' },
  { page: 'fortune', title: '紫微斗数', description: '排命盘，看大限与流年。仅供娱乐。' },
] as const

function submit() {
  const question = draft.value.trim()
  if (question) emit('ask', question)
}
</script>

<template>
  <div class="home-layout">
    <ConversationList ref="navigation" navigation-only @assistant="emit('navigate', 'assistant')" @settings="emit('settings')" />
    <header class="home-header">
      <div class="home-bar">
        <button class="brand-menu" aria-label="展开侧栏" @click="navigation?.open()"><AppIcon name="menu" /><strong>阿福</strong></button>
        <button class="conversation-link" @click="emit('navigate', 'assistant')"><AppIcon name="chat" :size="17" />进入对话</button>
      </div>
    </header>
    <main class="home-page">
      <div class="home-content">
        <section class="question-panel" aria-labelledby="question-title">
          <MisakaPortrait class="hero-portrait" />
          <h1 id="question-title">想问什么，<br />来问阿福<span>。</span></h1>
          <p>聊聊高考、菜谱、编程，或是今天的小事。</p>
          <form class="question-form" @submit.prevent="submit">
            <input v-model="draft" aria-label="问阿福" placeholder="输入你的问题…" enterkeyhint="send" @keydown.enter="($event.isComposing || $event.keyCode === 229) && $event.preventDefault()" />
            <button type="submit" aria-label="发送问题" :disabled="!draft.trim()"><AppIcon name="top" :size="21" /></button>
          </form>
        </section>

        <h2 id="tool-title">专属工具</h2>
        <nav class="tool-shelf" aria-labelledby="tool-title">
          <button v-for="feature in features" :key="feature.page" :data-feature="feature.page" class="tool" @click="emit('navigate', feature.page)">
            <span class="tool-art" aria-hidden="true">
              <span v-if="feature.page === 'gaokao-guide'" class="rank-art"></span>
              <span v-else-if="feature.page === 'naming'" class="name-art">名</span>
              <span v-else class="chart-art"><i></i></span>
            </span>
            <span class="tool-copy"><strong>{{ feature.title }}</strong><small>{{ feature.description }}</small></span>
            <span class="tool-arrow" aria-hidden="true">↗</span>
          </button>
        </nav>
        <footer class="home-footer"><span>AI 回答仅供参考，请核实重要信息。</span><FilingLinks /></footer>
      </div>
    </main>
  </div>
</template>
<style scoped>
.home-layout { width: 100%; height: 100%; display: flex; flex-direction: column; background: var(--canvas); }
.home-header { border-bottom: 1px solid var(--border); }
.home-bar, .home-content { box-sizing: border-box; width: 100%; max-width: 1144px; padding-inline: max(32px, env(safe-area-inset-left)) max(32px, env(safe-area-inset-right)); margin-inline: auto; }
.home-bar { height: 64px; display: flex; align-items: center; justify-content: space-between; }
.home-layout button { font-family: inherit; cursor: pointer; }
.brand-menu, .conversation-link { min-height: 44px; display: inline-flex; align-items: center; gap: 10px; border: 0; background: transparent; color: var(--text-h); padding: 0 4px; }
.brand-menu strong { font-size: 22px; letter-spacing: -.04em; }
.conversation-link { font-size: .8125rem; }
.conversation-link:hover, .brand-menu:hover { color: var(--accent); }
.home-page { min-height: 0; flex: 1; overflow: auto; }
.home-content { padding-block: clamp(20px, 4vh, 44px) 24px; }
.question-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  grid-template-areas: "title art" "description art" "form art";
  align-content: center;
  gap: 0 clamp(16px, 3vw, 40px);
  box-sizing: border-box;
  padding: clamp(32px, 4.7vw, 64px);
  border: 1px solid var(--border);
  border-radius: 15px;
  background: var(--paper-inset);
  color: var(--text-h);
}
h1 { grid-area: title; font: 700 clamp(44px, 5vw, 72px)/1.14 var(--serif); letter-spacing: -.04em; margin: 0; }
.question-panel p { grid-area: description; margin: 18px 0 24px; color: var(--text); font-size: 15px; line-height: 1.7; }
.hero-portrait {
  grid-area: art;
  place-self: center;
  width: min(66.6667%, 136.6667px);
}
.question-form {
  grid-area: form;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px;
  align-items: center;
  gap: 8px;
  min-width: 0;
  width: 100%;
  max-width: 450px;
  box-sizing: border-box;
  padding: 6px 7px 6px 15px;
  border: 1px solid #aca18e;
  border-radius: 9px;
  background: var(--surface);
}
.question-form:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.question-form input { box-sizing: border-box; width: 100%; min-width: 0; padding: 8px 0; border: 0; outline: 0; appearance: none; background: transparent; color: var(--text-h); font: inherit; font-size: max(16px, 1rem); }
.question-form input::placeholder { color: var(--text); }
.question-form button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); transition: transform 150ms var(--ease-out); }
.question-form button:disabled { background: #e2dacb; color: #716757; cursor: default; }
.question-form button:active:enabled { transform: scale(.91); }
h2 { font-family: var(--serif); margin: 30px 0 16px; color: var(--text-h); font-size: 21px; line-height: 1.4; }
.tool-shelf { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.tool { position: relative; overflow: hidden; text-align: left; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); color: var(--text-h); padding: 21px; }
.tool-art { display: flex; align-items: center; height: 46px; margin-bottom: 16px; color: var(--tool-ink); }
.tool[data-feature="gaokao-guide"] { --tool-ink: var(--accent); }
.tool[data-feature="naming"] { --tool-ink: var(--name-ink); }
.tool[data-feature="fortune"] { --tool-ink: var(--chart-ink); }
.rank-art { position: relative; width: 68px; height: 29px; box-sizing: border-box; border-bottom: 2px solid; background: repeating-linear-gradient(to right,currentColor 0 1px,transparent 1px 7px) left bottom / 100% 9px no-repeat; }
.rank-art::before { content: ''; position: absolute; inset: auto 0 0; height: 16px; background: repeating-linear-gradient(to right,currentColor 0 2px,transparent 2px 21px); }
.rank-art::after { content: ''; position: absolute; top: 0; left: 20px; border: 5px solid transparent; border-top-color: currentColor; transition: transform .35s var(--ease-out); }
.name-art { display: grid; place-items: center; width: 42px; aspect-ratio: 1; border: 1px solid; background: linear-gradient(to right,transparent 49%,var(--border) 50%,transparent 51%), linear-gradient(to top,transparent 49%,var(--border) 50%,transparent 51%); font: 36px/1 'Songti SC', 'Noto Serif CJK SC', serif; }
.chart-art { width: 44px; height: 44px; border: 1px solid; border-radius: 50%; display: grid; place-items: center; background: repeating-conic-gradient(currentColor 0 1.5deg,transparent 1.5deg 30deg); }
.chart-art i { width: 31px; height: 31px; border-radius: 50%; border: 1px solid; background: var(--surface); display: grid; place-items: center; }
.chart-art i::after { content: '✧'; font-size: 26px; line-height: 1; }
.chart-art, .name-art, .tool-arrow { transition: transform 300ms var(--ease-out); }
.tool-copy strong, .tool-copy small { display: block; }
.tool-copy strong { font-size: 19px; letter-spacing: -.025em; }
.tool-copy small { color: var(--text); line-height: 1.65; font-size: 13px; margin-top: 7px; }
.tool-arrow { position: absolute; right: 20px; top: 19px; color: var(--text); font-size: 19px; }
@media (hover: hover) {
  .tool:hover { border-color: var(--tool-ink); }
  .tool:hover .tool-arrow { color: var(--tool-ink); transform: translate(2px, -2px); }
  .tool:hover .rank-art::after { transform: translateX(21px); }
  .tool:hover .chart-art { transform: rotate(30deg); }
  .tool:hover .name-art { transform: rotate(-5deg); }
}
.home-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 11px; line-height: 1.6; }
@media (max-width: 700px) {
  .home-bar, .home-content { padding-inline: max(16px, env(safe-area-inset-left)) max(16px, env(safe-area-inset-right)); }
  .home-bar { height: 54px; }
  .home-content { padding-block: 16px 24px; }
  .question-panel {
    grid-template-columns: minmax(0, 1fr) minmax(0, .95fr);
    grid-template-areas: "title art" "description description" "form form";
    column-gap: 4px;
    padding: 24px clamp(14px, 4vw, 24px) 18px;
    border-radius: 12px;
  }
  .hero-portrait { width: min(66.6667%, 88px); }
  h1 { align-self: center; font-size: clamp(28px, 7.8vw, 48px); }
  .question-panel p { margin: 14px 0 16px; font-size: .875rem; }
  .question-form { max-width: none; }
  h2 { font-size: 19px; margin: 24px 0 12px; }
  .tool-shelf { grid-template-columns: 1fr; gap: 0; border-block: 1px solid var(--border); }
  .tool { display: grid; grid-template-columns: 61px minmax(0, 1fr) 17px; gap: 12px; align-items: center; padding: 16px 2px; border: 0; border-radius: 0; background: transparent; }
  .tool + .tool { border-top: 1px solid var(--border); }
  .tool-art { justify-content: center; margin: 0; }
  .rank-art { width: 52px; }
  .tool-copy strong { font-size: 16px; }
  .tool-copy small { margin-top: 3px; font-size: 12px; }
  .tool-arrow { position: static; }
  .home-footer { margin-top: 18px; padding: 0; border: 0; }
}
</style>
