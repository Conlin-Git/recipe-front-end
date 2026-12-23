/** 动态表情：Noto Emoji Animation（Google，CC BY 4.0）。glyph 是没加载出来时的静态替身，也用来把旧聊天里的 emoji 对应过来。 */
const files = import.meta.glob<string>('./assets/emotes/*.json', { query: '?url', import: 'default', eager: true })
export interface EmoteDef { id: string; label: string; glyph: string; url: string }
const LIST: Array<[string, string, string]> = [
  ['like', '赞', '👍'], ['laugh', '笑哭', '😂'], ['shock', '震惊', '😲'], ['party', '庆祝', '🎉'], ['think', '思考', '🤔'], ['cry', '大哭', '😭'], ['love', '爱心', '❤️'], ['fire', '火', '🔥'],
  ['clap', '鼓掌', '👏'], ['cool', '酷', '😎'], ['yeah', '开心', '🥳'], ['angry', '生气', '😡'], ['please', '拜托', '🙏'], ['sleepy', '困了', '😴'], ['mind', '脑子炸了', '🤯'], ['hundred', '满分', '💯'],
]
export const EMOTES: EmoteDef[] = LIST.map(([id, label, glyph]) => ({ id, label, glyph, url: files[`./assets/emotes/${id}.json`]! }))
export const emoteById = (id: string) => EMOTES.find((e) => e.id === id)
export const emoteByGlyph = (glyph: string) => EMOTES.find((e) => e.glyph === glyph || (glyph === '😱' && e.id === 'shock'))
