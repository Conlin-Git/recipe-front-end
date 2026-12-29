/** 打字素材：公版古诗词与自写代码片段。按种子拼接到足够长，60 秒内打不完。 */
import { rngFrom, shuffle } from '../core/rng'

export type TypingMode = 'poem' | 'code'
export const MODES: Array<{ value: TypingMode; label: string }> = [{ value: 'poem', label: '古诗词' }, { value: 'code', label: '代码' }]

const POEMS = [
  '床前明月光，疑是地上霜。举头望明月，低头思故乡。',
  '白日依山尽，黄河入海流。欲穷千里目，更上一层楼。',
  '春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。',
  '红豆生南国，春来发几枝。愿君多采撷，此物最相思。',
  '空山不见人，但闻人语响。返景入深林，复照青苔上。',
  '千山鸟飞绝，万径人踪灭。孤舟蓑笠翁，独钓寒江雪。',
  '日照香炉生紫烟，遥看瀑布挂前川。飞流直下三千尺，疑是银河落九天。',
  '朝辞白帝彩云间，千里江陵一日还。两岸猿声啼不住，轻舟已过万重山。',
  '故人西辞黄鹤楼，烟花三月下扬州。孤帆远影碧空尽，唯见长江天际流。',
  '远上寒山石径斜，白云生处有人家。停车坐爱枫林晚，霜叶红于二月花。',
  '月落乌啼霜满天，江枫渔火对愁眠。姑苏城外寒山寺，夜半钟声到客船。',
  '黄四娘家花满蹊，千朵万朵压枝低。留连戏蝶时时舞，自在娇莺恰恰啼。',
  '好雨知时节，当春乃发生。随风潜入夜，润物细无声。野径云俱黑，江船火独明。晓看红湿处，花重锦官城。',
  '空山新雨后，天气晚来秋。明月松间照，清泉石上流。竹喧归浣女，莲动下渔舟。随意春芳歇，王孙自可留。',
  '国破山河在，城春草木深。感时花溅泪，恨别鸟惊心。烽火连三月，家书抵万金。白头搔更短，浑欲不胜簪。',
  '明月几时有，把酒问青天。不知天上宫阙，今夕是何年。我欲乘风归去，又恐琼楼玉宇，高处不胜寒。起舞弄清影，何似在人间。',
  '大江东去，浪淘尽，千古风流人物。故垒西边，人道是，三国周郎赤壁。乱石穿空，惊涛拍岸，卷起千堆雪。',
  '常记溪亭日暮，沉醉不知归路。兴尽晚回舟，误入藕花深处。争渡，争渡，惊起一滩鸥鹭。',
  '明月别枝惊鹊，清风半夜鸣蝉。稻花香里说丰年，听取蛙声一片。七八个星天外，两三点雨山前。旧时茅店社林边，路转溪桥忽见。',
  '东风夜放花千树，更吹落，星如雨。宝马雕车香满路。凤箫声动，玉壶光转，一夜鱼龙舞。',
]
const CODE = [
  `def group_by(items, key):
    result = {}
    for item in items:
        result.setdefault(key(item), []).append(item)
    return result`,
  `async def fetch_all(urls):
    async with httpx.AsyncClient() as client:
        tasks = [client.get(url) for url in urls]
        return await asyncio.gather(*tasks)`,
  `class LRUCache:
    def __init__(self, size):
        self.size = size
        self.data = OrderedDict()

    def get(self, key):
        self.data.move_to_end(key)
        return self.data[key]`,
  `@router.get("/recipes/{recipe_id}")
async def get_recipe(recipe_id: int, db: Session):
    recipe = await db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(404, "not found")
    return recipe`,
  `export function debounce(fn, wait = 200) {
  let timer = 0
  return (...args) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), wait)
  }
}`,
  `type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const parse = <T>(raw: string): Result<T> => {
  try {
    return { ok: true, value: JSON.parse(raw) }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}`,
  `const total = computed(() =>
  cart.value.reduce((sum, item) => sum + item.price * item.count, 0),
)

watch(total, (next, prev) => {
  if (next > prev) play("coin")
})`,
  `<template>
  <ul class="list">
    <li v-for="item in items" :key="item.id">
      <button @click="toggle(item)">{{ item.name }}</button>
    </li>
  </ul>
</template>`,
  `const socket = new WebSocket(url)
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  handlers.get(message.type)?.(message.payload)
}`,
]

export function buildText(mode: TypingMode, seed: number): string {
  const rng = rngFrom(seed)
  const pool = mode === 'poem' ? POEMS : CODE
  const need = mode === 'poem' ? 420 : 1300
  let text = ''
  while (text.length < need) text += (text ? '\n' : '') + shuffle(rng, pool).join('\n')
  // 只在行尾截断，不把半个词留给用户
  return text.slice(0, text.indexOf('\n', need) > 0 ? text.indexOf('\n', need) : undefined)
}
/** 代码按 5 个字符算一个词；汉字每个字算一个词 */
export const speedOf = (mode: TypingMode, correct: number, ms: number) => (ms <= 0 ? 0 : Math.round((correct / (mode === 'poem' ? 1 : 5)) / (ms / 60_000)))
/** 人能打到的上限。古诗词用输入法联想整句上屏会很快，放宽一些；代码只能逐键敲 */
export const topSpeed = (mode: TypingMode) => (mode === 'poem' ? 400 : 260)
export const unitOf = (mode: TypingMode) => (mode === 'poem' ? '字/分' : 'WPM')
