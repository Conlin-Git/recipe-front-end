/**
 * 成绩小盒子：先存在这台设备上，再交给服务器，交成了才拿掉。
 * 没交成的（断网、服务器忙、登录过期、页面被关掉）以后自动补交；同一局带同一个编号，交几次都只记一次。
 */
import { ApiError } from '../api/request'
import { submitScore } from '../api/rooms'
import { announceUnlocked } from '../composables/useAchievements'
import { toast } from '../composables/useToast'
import { useAuthStore } from '../stores/auth'
import { userIdOf } from './jwt'

export interface Score { id: string; game: string; score: number; detail?: object; won?: boolean }
interface Kept extends Score { uid: number; at: number }
type Outcome = { ok: true; best: number; record: boolean; unlocked: Awaited<ReturnType<typeof submitScore>>['unlocked'] } | { ok: false; /** 还在盒子里，会自动补交 */ kept: boolean; message: string }

/** 外壳靠这个键判断有没有要补交的，见 AppShell */
const KEY = 'fz_scores'
const MAX = 50, KEEP_MS = 7 * 24 * 3600_000
/** 没交成时隔多久再试 */
const WAITS = [5_000, 20_000, 60_000, 300_000]
export const LATER = '先存在这台设备上了，网络好了自动补交'

export const newScoreId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`

function read(): Kept[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((s) => s && typeof s.id === 'string' && typeof s.uid === 'number' && Number.isFinite(s.score) && Date.now() - s.at < KEEP_MS) : []
  } catch { return [] }
}
function write(list: Kept[]) {
  try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); else localStorage.removeItem(KEY) } catch { /* 存不下时只能靠这一次提交 */ }
}
const put = (s: Kept) => write([...read().filter((k) => k.id !== s.id), s])
const drop = (id: string) => write(read().filter((k) => k.id !== id))

/** 正在玩的几局：这一页自己会交，补交时先不管它们 */
const live = new Set<string>()
const sending = new Set<string>()

/** 边玩边存：页面被关掉、被微信清掉时，下次打开还能把已经拿到的分交上去 */
export function draftScore(score: Score) {
  const uid = userIdOf(useAuthStore().token)
  if (uid === null) return
  live.add(score.id)
  put({ ...score, uid, at: Date.now() })
}

/** 内容本身有问题的再交也没用；其余的（断网、超时、太频繁、登录过期、服务器出错）留着以后再试 */
const hopeless = (e: unknown) => e instanceof ApiError && [400, 404, 422].includes(e.status)

async function send(s: Kept) {
  sending.add(s.id)
  try {
    const saved = await submitScore(s.game, s.score, s.detail, s.won, s.id)
    drop(s.id)
    return saved
  } catch (e) {
    if (hopeless(e)) drop(s.id)
    throw e
  } finally { sending.delete(s.id) }
}

/** 一局打完或中途离开：交成绩。没交成的留在盒子里，自动补交 */
export async function settleScore(score: Score): Promise<Outcome> {
  live.delete(score.id)
  const uid = userIdOf(useAuthStore().token)
  if (uid === null) return { ok: false, kept: false, message: '登录后才能记成绩' }
  const s: Kept = { ...score, uid, at: Date.now() }
  put(s)
  try { return { ok: true, ...(await send(s)) } } catch (e) {
    const kept = !hopeless(e) && read().some((k) => k.id === s.id)
    if (kept) retryLater()
    return { ok: false, kept, message: e instanceof Error && e instanceof ApiError ? e.message : '网络断开了' }
  }
}

/** 没打完就离开：按已经拿到的分数交。页面已经换走了，用一句话告诉他结果 */
export async function leaveWithScore(score: Score, name: string) {
  const saved = await settleScore(score)
  if (saved.ok) {
    toast.success(saved.record ? `${name} ${score.score} 分，新纪录，记上了` : `${name} ${score.score} 分，记上了`)
    announceUnlocked(saved.unlocked)
  } else toast.error(saved.kept ? `${name} ${score.score} 分${LATER}` : `${name} ${score.score} 分没有记上：${saved.message}`)
}

let tries = 0
let timer: ReturnType<typeof setTimeout> | undefined
function retryLater() {
  clearTimeout(timer)
  timer = setTimeout(() => void flushScores(false), WAITS[Math.min(tries++, WAITS.length - 1)])
}

let flushing: Promise<void> | null = null
/** 把盒子里我的成绩都交上去。一次只跑一轮，交不动就先停，过一会儿再来。fresh：刚登录或刚连上网，重新从最短的间隔等起 */
export function flushScores(fresh = true): Promise<void> {
  if (fresh) tries = 0
  return (flushing ??= run().finally(() => { flushing = null }))
}
async function run() {
  clearTimeout(timer)
  const auth = useAuthStore(), token = auth.token, me = userIdOf(token)
  if (me === null) return // 登录后外壳会再来一次
  let made = 0
  for (const s of read()) {
    if (s.uid !== me || live.has(s.id) || sending.has(s.id)) continue
    try {
      const saved = await send(s)
      made++
      announceUnlocked(saved.unlocked)
    } catch (e) { if (!hopeless(e)) { if (auth.token) retryLater(); break } }
    if (auth.token !== token) break // 交到一半换了账号
  }
  if (!made) return
  tries = 0
  toast.success(`补交了 ${made} 局没交上的成绩`)
}
