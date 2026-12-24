/** 折角收藏：菜谱、重点盯防的志愿、最爱的一局，折一下右上角就记住。只存在这台设备上。 */
import { computed, ref } from 'vue'
import { isRecord, readBox, writeBox } from './localBox'

export type EarKind = 'recipe' | 'school' | 'ticket'
export interface Ear { kind: EarKind; id: string; /** 写在收藏列表里的名字 */ name: string }
const KEY = 'fz_dog_ears', MAX = 200
const parse = (v: unknown): Ear[] => (Array.isArray(v) ? v : []).flatMap((o): Ear[] => (isRecord(o) && ['recipe', 'school', 'ticket'].includes(String(o.kind)) && (typeof o.id === 'string' || typeof o.id === 'number') ? [{ kind: o.kind as EarKind, id: String(o.id), name: String(o.name ?? '') }] : []))
/** 全站共用一份，这一页折了，别处同一样东西跟着折 */
const ears = ref<Ear[]>(readBox(KEY, parse))
const marks = computed(() => new Set(ears.value.map((e) => `${e.kind}:${e.id}`)))
export const isFolded = (kind: EarKind, id: string | number) => marks.value.has(`${kind}:${id}`)
/** 上一次有没有存进这台设备 */
export const earsKept = ref(true)
/** 折下或抚平，返回现在是不是折着的 */
export function foldEar(kind: EarKind, id: string | number, name = ''): boolean {
  const own = String(id), on = !isFolded(kind, own), rest = ears.value.filter((e) => e.kind !== kind || e.id !== own)
  ears.value = on ? [{ kind, id: own, name }, ...rest].slice(0, MAX) : rest
  earsKept.value = writeBox(KEY, ears.value)
  return on
}
export const earsOf = (kind: EarKind) => computed(() => ears.value.filter((e) => e.kind === kind))
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) ears.value = readBox(KEY, parse) })
