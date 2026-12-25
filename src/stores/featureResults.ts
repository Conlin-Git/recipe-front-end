import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import type { GuideResult } from '../api/gaokao'

/** 只保存在内存：成绩与位次不落本地存储。 */
export const useFeatureResults = defineStore('feature-results', () => {
  const gaokao = shallowRef<GuideResult | null>(null)
  /** 选去对比的学校，先选的在前 */
  const picked = shallowRef<Array<{ code: string; name: string }>>([])
  function clear() { gaokao.value = null; picked.value = [] }
  return { gaokao, picked, clear }
})
