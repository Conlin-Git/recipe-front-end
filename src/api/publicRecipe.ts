import type { RecipeDetail } from './life'
import { request } from './request'

/** 分享出去的菜谱：不用登录，字段和 /life/recipes/{id} 一样 */
export const getPublicRecipe = (id: number) => request<RecipeDetail>(`/public/recipes/${id}`)
