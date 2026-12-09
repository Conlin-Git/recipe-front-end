<script setup lang="ts">
import { computed, defineAsyncComponent, markRaw, nextTick, ref, watch } from 'vue'
import HomeView from '../home/HomeView.vue'
import { useChatStore } from '../../stores/chat'
import { useFeatureResults } from '../../stores/featureResults'
import AuthDialog from '../../components/auth/AuthDialog.vue'
import AboutDialog from '../../components/common/AboutDialog.vue'
import SettingsDialog from '../../components/settings/SettingsDialog.vue'
import { useAuthStore } from '../../stores/auth'

type PageName = 'home' | 'assistant' | 'gaokao-guide' | 'gaokao-catalog' | 'naming' | 'fortune' | 'fortune-result' | 'gaokao-result' | 'naming-result'

const activePage = ref<PageName>('home')
const authStore = useAuthStore()
const draft = ref('')
const submittedQuestion = ref('')
const authOpen = ref(false)
const aboutOpen = ref(false)
const settingsOpen = ref(false)
const pendingPage = ref<PageName | null>(null)
const AssistantView = defineAsyncComponent(() => import('./AssistantView.vue'))
const loadGuide = () => import('../gaokao/GaokaoGuidePage.vue')
const GaokaoGuidePage = defineAsyncComponent(loadGuide)
const GaokaoCatalogPage = defineAsyncComponent(() => import('../gaokao/GaokaoCatalogPage.vue'))
const NamingPage = defineAsyncComponent(() => import('../naming/NamingPage.vue'))
const FortunePage = defineAsyncComponent(() => import('../fortune/FortunePage.vue'))
const FortuneResultPage = defineAsyncComponent(() => import('../fortune/FortuneResultPage.vue'))
const loadResults = () => import('../gaokao/GaokaoResultPage.vue')
const GaokaoResultPage = defineAsyncComponent(loadResults)
const NamingResultPage = defineAsyncComponent(() => import('../naming/NamingResultPage.vue'))

const pageComponents = {
  home: markRaw(HomeView),
  assistant: markRaw(AssistantView),
  // 高考指南从主界面直接进入，避免再增加一个只负责分流的中间页。
  'gaokao-guide': markRaw(GaokaoGuidePage),
  'gaokao-catalog': markRaw(GaokaoCatalogPage),
  naming: markRaw(NamingPage),
  fortune: markRaw(FortunePage),
  'fortune-result': markRaw(FortuneResultPage),
  'gaokao-result': markRaw(GaokaoResultPage),
  'naming-result': markRaw(NamingResultPage),
}

const reports = useFeatureResults()
const chat = useChatStore()
watch(() => authStore.token, (_next, previous) => {
  chat.$reset()
  reports.clear()
  if (previous) {
    draft.value = ''
    submittedQuestion.value = ''
  }
}, { flush: 'sync' })
watch(() => authStore.user?.id, () => { reports.clear(); if (!authStore.isLoggedIn) activePage.value = 'home' })

const activeComponent = computed(() => pageComponents[activePage.value])

function ask(question: string) {
  if (!authStore.isLoggedIn) {
    pendingPage.value = 'assistant'
    authOpen.value = true
    return
  }
  submittedQuestion.value = question
  activePage.value = 'assistant'
}

function questionAccepted() {
  submittedQuestion.value = ''
  draft.value = ''
}

let navigationVersion = 0
function navigate(page: PageName) {
  const version = ++navigationVersion
  if (page !== 'home' && page !== 'assistant' && !authStore.isLoggedIn) {
    pendingPage.value = page
    authOpen.value = true
    return
  }
  const followsRuler = [activePage.value, page].every(name =>
    name === 'home' || name === 'gaokao-guide' || name === 'gaokao-result')
  if (!followsRuler || document.visibilityState !== 'visible' || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    activePage.value = page
    return
  }
  const session = authStore.sessionVersion
  document.startViewTransition(async () => {
    if (page === 'gaokao-guide') await loadGuide()
    if (page === 'gaokao-result') await loadResults()
    if (version !== navigationVersion || session !== authStore.sessionVersion) return
    activePage.value = page
    await nextTick()
  })
}

function handleAuthSuccess() {
  const nextPage = pendingPage.value
  pendingPage.value = null
  authOpen.value = false
  if (nextPage === 'assistant' && draft.value.trim()) ask(draft.value.trim())
  else if (nextPage) navigate(nextPage)
}

function closeAuth() {
  authOpen.value = false
  pendingPage.value = null
}

function openAbout() {
  settingsOpen.value = false
  aboutOpen.value = true
}

function closeAbout() {
  aboutOpen.value = false
  settingsOpen.value = true
}

function handleLogout() {
  if (activePage.value !== 'assistant' && activePage.value !== 'home') activePage.value = 'home'
}
</script>

<template>
  <KeepAlive :key="authStore.sessionVersion" :max="9">
    <HomeView v-if="activePage === 'home'" v-model:draft="draft" @ask="ask" @navigate="navigate" @settings="settingsOpen = true" />
    <AssistantView v-else-if="activePage === 'assistant'" :question="submittedQuestion" @accepted="questionAccepted" @navigate="navigate" @settings="settingsOpen = true" />
    <component v-else :is="activeComponent" :key="activePage" @navigate="navigate" @login="authOpen = true" @settings="settingsOpen = true" />
  </KeepAlive>
  <AuthDialog :open="authOpen" @close="closeAuth" @success="handleAuthSuccess" />
  <SettingsDialog :open="settingsOpen" @close="settingsOpen = false" @logout="handleLogout" @about="openAbout" />
  <AboutDialog :open="aboutOpen" @close="closeAbout" />
</template>
