/** 点了才下载的一层：没下载成就收回打开状态并说一声，不然点了一直没反应，再点也不会重来。浏览器会记住这次失败，要刷新才能重来 */
import { defineAsyncComponent, type Component } from 'vue'
import { toast } from '../../composables/useToast'

export const lazyDesk = <T extends Component>(what: string, load: () => Promise<{ default: T }>, reset: () => void) => defineAsyncComponent({
  loader: load,
  onError: (_error, _retry, fail) => { reset(); toast.error(`${what}没有加载出来，刷新一下再试`, { duration: 6000, action: { label: '刷新', run: () => location.reload() } }); fail() },
})
