/** 志愿表的「AI 诊断」与「导出」：结果页侧栏和完整编辑页共用。 */
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { downloadVolunteer, saveBlob } from '../api/gaokao'
import { holdToSave } from '../design-system/wechat'
import { useUiStore } from '../stores/ui'
import { useVolunteerStore } from '../stores/volunteer'
import { drawPoster } from '../utils/volunteerPoster'
import { toast } from './useToast'

type Kind = 'excel' | 'image'
export function useVolunteerActions() {
  const router = useRouter()
  const store = useVolunteerStore()
  const ui = useUiStore()
  const busy = ref<'' | Kind>('')
  const done = ref<'' | Kind>('')
  let timer: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => clearTimeout(timer))

  async function run(kind: Kind) {
    const list = store.current
    if (!list || busy.value) return
    busy.value = kind
    try {
      await store.flush()
      // 表格由服务端按已保存的内容生成，没存上就会导出旧版本
      if (kind === 'excel' && store.status === 'error') throw new Error('最新修改还没有保存成功，请检查网络后再导出')
      if (kind === 'excel') await downloadVolunteer(list.id, list.title)
      else { const poster = await drawPoster(list); if (!(await holdToSave(poster, list.title))) saveBlob(poster, `${list.title}.png`) }
      done.value = kind
      timer = setTimeout(() => { done.value = '' }, 1600)
    } catch (e) { toast.error(e instanceof Error ? e.message : '导出失败') } finally { busy.value = '' }
  }
  async function askAi() {
    await store.flush()
    if (store.status === 'error') return // 没存上时已经提示过，AI 只看得到云端的旧表
    ui.draft = `请帮我分析志愿表 #${store.current!.id}「${store.current!.title}」：梯度是否合理、哪些专业组有调剂或退档风险、顺序要不要调整？`
    void router.push('/chat')
  }
  return { busy, done, run, askAi }
}
