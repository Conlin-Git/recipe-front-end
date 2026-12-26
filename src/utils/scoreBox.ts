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

export interface Score { id: string; game: string; score: number; detail?: object; won?: boolean; proof?: object }
interface Kept extends Score { uid: number; at: number }
type Outcome = { ok: true; best: number; record: boolean; unlocked: Awaited<ReturnType<typeof submitScore>>['unlocked'] } | { ok: false; /** 还在盒子里，会自动补交 */ kept: boolean; message: string; /** 留在盒子里时，告诉他什么时候会补 */ later: string }

/** 外壳靠这个键判断有没有要补交的，见 AppShell */
const KEY = 'fz_scores'
const MAX = 50, KEEP_MS = 7 * 24 * 3600_000
/** 没交成时隔多久再试 */
const WAITS = [5_000, 20_000, 60_000, 300_000]
const LATER = '先存在这台设备上了，网络好了自动补交', AFTER_LOGIN = '先存在这台设备上了，重新登录后自动补交'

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
/** 只拿掉交上去的那一份：交的这会儿可能又打出了更高的分，那份要留着接着交 */
const drop = (s: Kept) => write(read().filter((k) => k.id !== s.id || k.score > s.score))

/** 正在玩的几局，以及是谁在玩：这一页自己会交，补交时先不管它们。登录在局中过期了，也还知道该记给谁 */
const live = new Map<string, number>()
const sending = new Set<string>()

/** 边玩边存：页面被关掉、被微信清掉时，下次打开还能把已经拿到的分交上去 */
export function draftScore(score: Score) {
  const uid = userIdOf(useAuthStore().token) ?? live.get(score.id)
  if (uid === undefined) return
  live.set(score.id, uid)
  put({ ...score, uid, at: Date.now() })
}

/** 内容本身有问题的再交也没用；其余的（断网、超时、太频繁、登录过期、服务器出错）留着以后再试 */
const hopeless = (e: unknown) => e instanceof ApiError && [400, 404, 422].includes(e.status)

async function send(s: Kept) {
  sending.add(s.id)
  try {
    const saved = await submitScore(s.game, s.score, s.detail, s.won, s.id, ...(s.proof ? [s.proof] : []))
    drop(s)
    return saved
  } catch (e) {
    if (hopeless(e)) drop(s)
    throw e
  } finally { sending.delete(s.id) }
}

/** 一局打完或中途离开：交成绩。没交成的留在盒子里，自动补交。player 是开局时的账号，局中登录过期时用得上 */
export async function settleScore(score: Score, player: number | null = null): Promise<Outcome> {
  const me = userIdOf(useAuthStore().token), uid = me ?? live.get(score.id) ?? player
  live.delete(score.id)
  if (uid === null) return { ok: false, kept: false, message: '登录后才能记成绩', later: '' }
  const s: Kept = { ...score, uid, at: Date.now() }
  put(s)
  const inBox = () => read().some((k) => k.id === s.id && k.score === s.score)
  if (me === null) return { ok: false, kept: inBox(), message: '登录过期了', later: AFTER_LOGIN }
  try {
    const saved = await send(s)
    if (saved.ranked === false) return { ok: false, kept: false, message: '已记入个人战绩，缺少完整记录，未上榜', later: '' }
    return { ok: true, ...saved }
  } catch (e) {
    const kept = !hopeless(e) && inBox()
    if (kept) retryLater()
    return { ok: false, kept, message: e instanceof ApiError ? e.message : '网络断开了', later: e instanceof ApiError && e.status === 401 ? AFTER_LOGIN : LATER }
  }
}

/** 没打完就离开：按已经拿到的分数交。记上了、会自动补交的都不打扰，只有真的记不上才说 */
export async function leaveWithScore(score: Score, name: string) {
  const saved = await settleScore(score)
  if (saved.ok) announceUnlocked(saved.unlocked)
  else if (!saved.kept) toast.error(`${name} ${score.score} 分没有记上：${saved.message}`)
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
  let failed = false, refused = 0
  for (const { id } of read()) {
    const s = read().find((k) => k.id === id) // 轮到时再读一遍：前面交的工夫里，这一局可能又存了更高的分
    if (!s || s.uid !== me || live.has(id) || sending.has(id)) continue
    try {
      const saved = await send(s)
      tries = 0
      announceUnlocked(saved.unlocked)
    } catch (e) {
      if (!hopeless(e)) failed = true
      // 服务器单单处理不了这一局时，后面的接着交；断网、太频繁、登录过期，或者接连三局都不行，就先停下
      if (!hopeless(e) && (!(e instanceof ApiError && e.status >= 500) || ++refused >= 3)) break
    }
    if (auth.token !== token) { failed = true; break } // 交到一半换了账号，过一会儿再补新账号的
  }
  if (failed && auth.token) retryLater()
}
