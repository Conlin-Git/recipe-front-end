// @vitest-environment jsdom
/** 快捷语音：排队与顶替、冷却、收听方式、格式回退、失败不抛错；台词表与音频清单对得上。 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import manifest from '../../src/games/social/voice-manifest.json'
import { PACKS, PHRASES, phraseText, type PackId, type PhraseId } from '../../src/games/social/phrases'

type Source = { onended: null | (() => void); start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; buffer: unknown }
let sources: Source[], fetched: string[], ducks: boolean[], pans: number[], linked: unknown[]
let state: string, badWebm: boolean, offline: boolean
const destination = { speaker: true }
const packs = manifest.packs as unknown as Record<PackId, { webm: string; mp3: string; phrases: Record<PhraseId, [number, number]> }>

const setup = async () => {
  vi.doMock('../../src/design-system/sound', async (original) => ({ ...await original<object>(), duck: (key: string, on: boolean) => { expect(key).toBe('phrase'); ducks.push(on) } }))
  return { ...await import('../../src/design-system/voicePack'), ...await import('../../src/design-system/sound') }
}
const settle = () => vi.advanceTimersByTimeAsync(0)
/** 第几段正在播：按清单反查，免得测试里写死时间 */
const said = (n: number) => { const [, from] = sources[n]!.start.mock.calls[0]!; return Object.entries(packs.sichuan.phrases).find(([, s]) => s[0] === from)?.[0] }
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.resetModules(); localStorage.clear(); vi.useFakeTimers()
  sources = []; fetched = []; ducks = []; pans = []; linked = []; state = 'running'; badWebm = offline = false
  Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  const param = () => ({ value: 1, setTargetAtTime() {} })
  const node = () => ({ gain: param(), connect: (to: unknown) => { linked.push(to); return to }, disconnect() {} })
  vi.stubGlobal('AudioContext', class {
    get state() { return state }
    currentTime = 0; destination = destination
    resume = () => new Promise(() => {})
    createGain = node; createDynamicsCompressor = node
    createStereoPanner = () => ({ ...node(), pan: { set value(v: number) { pans.push(v) } } })
    createBufferSource = () => { const s = { ...node(), onended: null, start: vi.fn(), stop: vi.fn(), buffer: null }; sources.push(s); return s }
    decodeAudioData = async (bytes: { url: string }) => { if (badWebm && bytes.url.endsWith('.webm')) throw new Error('unsupported'); return { url: bytes.url } }
  })
  vi.stubGlobal('fetch', async (url: string) => { fetched.push(url); if (offline) throw new TypeError('offline'); return { ok: true, arrayBuffer: async () => ({ url }) } })
})
// 各用例的模块实例共用一个 document，先切到后台让它们都停下，免得串到下一个用例
afterEach(() => { setHidden(true); vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('../../src/design-system/sound') })

const say = (id: PhraseId, from = 'a', pack: PackId = 'sichuan') => ({ pack, id, from })

describe('播放', () => {
  it('按清单里的起止时间播，经自己的增益直接到扬声器；同一套只下载一次', async () => {
    const { playPhrase } = await setup()
    await expect(playPhrase(say('hurry'))).resolves.toBe(true)
    const [from, to] = packs.sichuan.phrases.hurry
    expect(sources[0]!.start).toHaveBeenCalledWith(0, from, to - from)
    expect(linked.at(-1)).toBe(destination)
    sources[0]!.onended!()
    await expect(playPhrase({ ...say('praise'), pan: -3 })).resolves.toBe(true)
    expect(pans).toEqual([-0.6])
    expect(fetched).toEqual([packs.sichuan.webm])
  })

  it('正在播时最多排一句，后来的顶掉先排的；压低音效的开与关成对', async () => {
    const { playPhrase } = await setup()
    const first = playPhrase(say('hurry')), second = playPhrase(say('praise')), third = playPhrase(say('pity', 'b'))
    await expect(second).resolves.toBe(false)
    await expect(first).resolves.toBe(true)
    expect(sources).toHaveLength(1)
    sources[0]!.onended!()
    await expect(third).resolves.toBe(true)
    expect([said(0), said(1)]).toEqual(['hurry', 'pity'])
    expect(ducks).toEqual([true, false, true])
    sources[1]!.onended!()
    expect(ducks).toEqual([true, false, true, false])
  })

  it('播放被系统打断、迟迟没有结束事件时，兜底定时器会放行下一句', async () => {
    const { playPhrase } = await setup()
    await playPhrase(say('hurry'))
    const queued = playPhrase(say('praise'))
    await vi.advanceTimersByTimeAsync(6000)
    await expect(queued).resolves.toBe(true)
    expect(ducks).toEqual([true, false, true])
  })

  it('同一个人同一句 2.5 秒内只算一次；换人、换句不受影响', async () => {
    const { playPhrase } = await setup()
    await playPhrase(say('hurry')); sources[0]!.onended!()
    await expect(playPhrase(say('hurry', 'a', 'dongbei'))).resolves.toBe(false)
    await expect(playPhrase(say('hurry', 'b'))).resolves.toBe(true); sources[1]!.onended!()
    await expect(playPhrase(say('praise'))).resolves.toBe(true); sources[2]!.onended!()
    await vi.advanceTimersByTimeAsync(2500)
    await expect(playPhrase(say('hurry'))).resolves.toBe(true)
  })
})

describe('收听方式', () => {
  it('原汁原味听对方的方言，换成我喜欢的就全听我的；偏好会记住', async () => {
    const { playPhrase, voicePref } = await setup()
    await playPhrase(say('hurry', 'a', 'cantonese')); sources[0]!.onended!()
    Object.assign(voicePref, { mode: 'mine', pack: 'dongbei' })
    await playPhrase(say('praise', 'a', 'cantonese'))
    expect(fetched).toEqual([packs.cantonese.webm, packs.dongbei.webm])
    await nextTick()
    vi.resetModules()
    expect((await setup()).voicePref).toEqual({ mode: 'mine', pack: 'dongbei' })
  })

  it('存坏的偏好回到默认值', async () => {
    localStorage.setItem('afu_voice_pack', '{"mode":"loud","pack":"klingon"}')
    expect((await setup()).voicePref).toEqual({ mode: 'original', pack: 'mandarin' })
    vi.resetModules(); localStorage.setItem('afu_voice_pack', 'null')
    expect((await setup()).voicePref.mode).toBe('original')
  })

  it('静音快捷语音或关掉音效总开关后不下载也不出声，正在播的立刻停下', async () => {
    const { playPhrase, voicePref, soundOn } = await setup()
    voicePref.mode = 'off'
    await expect(playPhrase(say('hurry'))).resolves.toBe(false)
    voicePref.mode = 'original'; soundOn.value = false
    await expect(playPhrase(say('hurry'))).resolves.toBe(false)
    expect(fetched).toEqual([])
    soundOn.value = true
    await playPhrase(say('hurry'))
    const queued = playPhrase(say('praise'))
    soundOn.value = false
    await expect(queued).resolves.toBe(false)
    expect(sources[0]!.stop).toHaveBeenCalled()
    expect(ducks).toEqual([true, false])
  })
})

describe('出问题时', () => {
  it('停止时浏览器报错，音效的音量也会恢复', async () => {
    const { playPhrase, stopPhrases } = await setup()
    await playPhrase(say('hurry'))
    sources[0]!.stop.mockImplementation(() => { throw new DOMException('not started', 'InvalidStateError') })
    expect(() => stopPhrases()).not.toThrow()
    expect(ducks).toEqual([true, false])
  })

  it('解不了 webm 就改用 mp3，之后的方言直接下 mp3', async () => {
    badWebm = true
    const { playPhrase, preloadPack } = await setup()
    await expect(playPhrase(say('hurry'))).resolves.toBe(true)
    expect(sources[0]!.buffer).toEqual({ url: packs.sichuan.mp3 })
    await expect(preloadPack('english')).resolves.toBe(true)
    expect(fetched).toEqual([packs.sichuan.webm, packs.sichuan.mp3, packs.english.mp3])
  })

  it('解码后的音频最多留三套，最久没用的先丢；离开房间只留自己的方言', async () => {
    const { preloadPack, releasePacks, voicePref } = await setup()
    const load = async (...list: PackId[]) => { fetched = []; for (const p of list) await preloadPack(p); return fetched }
    voicePref.pack = 'sichuan'
    expect(await load('sichuan', 'english', 'dongbei')).toHaveLength(3)
    expect(await load('sichuan', 'cantonese')).toEqual([packs.cantonese.webm]) // 四川话刚用过，被挤掉的是英语
    expect(await load('sichuan', 'dongbei', 'cantonese')).toEqual([])
    expect(await load('english')).toEqual([packs.english.webm])
    releasePacks()
    expect(await load('sichuan')).toEqual([packs.sichuan.webm]) // 上一步已被英语挤掉
    releasePacks()
    expect(await load('sichuan')).toEqual([])
    expect(await load('english')).toEqual([packs.english.webm])
  })
  it('下载途中被挤掉又重新下载：旧的那次失败不会删掉新的', async () => {
    const { preloadPack, releasePacks, voicePref } = await setup()
    voicePref.pack = 'mandarin'
    const real = fetch
    let first = true
    // 第一次下载全部失败，第二次的 webm 正常
    vi.stubGlobal('fetch', async (url: string) => { if (first || url.endsWith('.mp3')) { first = false; throw new TypeError('offline') } return real(url) })
    const old = preloadPack('sichuan')
    releasePacks()
    const fresh = preloadPack('sichuan')
    await expect(Promise.all([old, fresh])).resolves.toEqual([false, true])
    fetched = []
    await preloadPack('sichuan')
    expect(fetched).toEqual([])
  })

  it('下载失败返回 false 不抛错，不占用冷却，网络恢复后能再试', async () => {
    offline = true
    const { playPhrase, preloadPack } = await setup()
    await expect(preloadPack('sichuan')).resolves.toBe(false)
    const queued = [playPhrase(say('hurry')), playPhrase(say('praise'))]
    await expect(Promise.all(queued)).resolves.toEqual([false, false])
    expect(ducks).toEqual([])
    offline = false
    await expect(playPhrase(say('hurry'))).resolves.toBe(true)
  })

  it('编号不认识、浏览器还没解锁声音时返回 false', async () => {
    const { playPhrase } = await setup()
    await expect(playPhrase(say('nope' as PhraseId))).resolves.toBe(false)
    await expect(playPhrase(say('hurry', 'a', 'nope' as PackId))).resolves.toBe(false)
    state = 'suspended'
    const locked = playPhrase(say('hurry'))
    await vi.advanceTimersByTimeAsync(400)
    await expect(locked).resolves.toBe(false)
    expect(sources).toHaveLength(0)
  })

  it('切到后台就停下，回来不补播；后台期间收到的也不播', async () => {
    const { playPhrase } = await setup()
    await playPhrase(say('hurry'))
    const queued = playPhrase(say('praise'))
    setHidden(true)
    await expect(queued).resolves.toBe(false)
    await expect(playPhrase(say('pity'))).resolves.toBe(false)
    setHidden(false)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(sources).toHaveLength(1)
    expect(ducks).toEqual([true, false])
  })

  it('还在下载时离开房间，下载完也不会突然出声', async () => {
    const { playPhrase, stopPhrases } = await setup()
    const loading = playPhrase(say('hurry'))
    stopPhrases()
    await expect(loading).resolves.toBe(false)
    await settle()
    expect(sources).toHaveLength(0)
    await expect(playPhrase(say('praise'))).resolves.toBe(true)
  })
})

describe('台词与音频', () => {
  const ids = PHRASES.map((p) => p.id)
  it('五套、每套 16 句，每句都有短文字', () => {
    expect(PACKS.map((p) => p.id)).toEqual(['sichuan', 'dongbei', 'cantonese', 'mandarin', 'english'])
    expect(new Set(ids).size).toBe(16)
    for (const { id: pack } of PACKS) for (const id of ids) {
      const text = phraseText(pack, id)
      expect(text.length, `${pack}/${id}`).toBeGreaterThan(4)
      expect(text.length, `${pack}/${id}`).toBeLessThanOrEqual(pack === 'english' ? 48 : 20)
    }
    expect(phraseText('sichuan', 'nope' as PhraseId)).toBe('')
  })

  it('清单和台词一一对应：文件存在、每句 0.8–4.3 秒、前后不重叠且留有静音', () => {
    expect(Object.keys(packs)).toEqual(PACKS.map((p) => p.id))
    for (const { id } of PACKS) {
      for (const url of [packs[id].webm, packs[id].mp3]) {
        expect(url).toMatch(/^\/game-assets\/voice\/\w+\.[0-9a-f]{8}\.(webm|mp3)$/)
        expect(existsSync(`public${url}`), url).toBe(true)
      }
      expect(Object.keys(packs[id].phrases).sort()).toEqual([...ids].sort())
      let end = -1
      for (const [from, to] of Object.values(packs[id].phrases)) {
        expect(from - end).toBeGreaterThanOrEqual(0.12)
        expect(to - from).toBeGreaterThan(0.8)
        expect(to - from).toBeLessThan(4.3)
        end = to
      }
    }
    // 重新打包会换指纹，旧文件不该留下
    expect(readdirSync('public/game-assets/voice').filter((f) => /\.(webm|mp3)$/.test(f))).toHaveLength(10)
  })

  it('界面文字与配音用的台词表一致', () => {
    const yaml = readFileSync('scripts/voice_studio/phrases.yaml', 'utf8')
    for (const { id: pack } of PACKS) {
      const block = yaml.split(`\n  ${pack}:\n`)[1]!.split(/\n {2}\w+:\n/)[0]!
      for (const id of ids) {
        const line = block.match(new RegExp(`^ {6}${id}: \\{ text: (".*?"|.*?)(?:, (?:say|act): .*)? \\}$`, 'm'))?.[1]
        expect(line?.replace(/^"|"$/g, ''), `${pack}/${id}`).toBe(phraseText(pack, id))
      }
    }
  })
})

describe('牌桌与快捷语音共用播放器', () => {
  it('连对先播再报剩牌，不抢话，离桌时保留排队中的普通话术', async () => {
    const { playCalls, stopCalls, playPhrase } = await setup()
    const { default: cards } = await import('../../src/games/doudizhu/calls.json')
    playCalls([{ id: 'pairs', pan: 1 }, { id: 'left2', pan: 1 }])
    await settle()
    expect(sources).toHaveLength(1)
    expect(sources[0]!.start.mock.calls[0]![1]).toBe(cards.phrases.pairs[0])
    const hello = playPhrase(say('hello'))
    sources[0]!.onended!()
    await settle()
    expect(sources[1]!.start.mock.calls[0]![1]).toBe(cards.phrases.left2[0])
    expect(pans).toEqual([0.6, 0.6])
    stopCalls()
    expect(sources[1]!.stop).toHaveBeenCalled()
    await expect(hello).resolves.toBe(true)
    expect(fetched).toEqual([cards.webm, packs.sichuan.webm])
  })

  it('报牌开关独立记忆；后台、静音、离桌和加载取消都不补播', async () => {
    const { playCalls, stopCalls, preloadCalls, cardVoiceOn, soundOn, voicePref, playPhrase } = await setup()
    const call = () => playCalls([{ id: 'rob', pan: -1 }])
    cardVoiceOn.value = false
    preloadCalls(); call()
    expect(localStorage.getItem('afu_card_voice')).toBe('off')
    cardVoiceOn.value = true
    voicePref.mode = 'off'; call()
    voicePref.mode = 'mine'; soundOn.value = false; call()
    soundOn.value = true; setHidden(true); call()
    expect(fetched).toEqual([])
    setHidden(false); call(); stopCalls(); await settle()
    expect(sources).toHaveLength(0)
    call(); await settle(); cardVoiceOn.value = false
    expect(sources[0]!.stop).toHaveBeenCalled()
    await expect(playPhrase(say('hello'))).resolves.toBe(true)
  })

  it('快捷语音播完不再补报过期的牌，重复报牌不受聊天冷却影响', async () => {
    const { playCalls, playPhrase } = await setup()
    const call = () => playCalls([{ id: 'pass', pan: 0 }])
    await playPhrase(say('laugh'))
    call(); await vi.advanceTimersByTimeAsync(1800)
    sources[0]!.onended!(); await settle()
    expect(sources).toHaveLength(1)
    call(); call(); await settle()
    sources[1]!.onended!(); await settle()
    expect(sources).toHaveLength(3)
  })
})
