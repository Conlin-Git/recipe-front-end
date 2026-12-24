/** 分享一道菜：手机上打开系统分享面板，其他设备复制文案和链接。对方不用登录就能看。 */
import { toast } from '../../composables/useToast'
import { copyText, recipeLines, recipeLink, recipeText, sharePanel } from '../../utils/share'

export async function shareRecipe(recipe: { id: number; title: string }) {
  if (await sharePanel({ title: recipe.title, text: recipeLines(recipe.title), url: recipeLink(recipe.id) })) return
  if (await copyText(recipeText(recipe))) toast.success('菜谱链接已复制，去粘贴给朋友吧')
  else toast.error('复制失败，请重试')
}
