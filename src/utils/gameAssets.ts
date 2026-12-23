/** 可替换的游戏素材：图片放进 public/game-assets 就生效，没有时由调用方画矢量图兜底。 */
import assets from 'virtual:game-assets'

/** path 形如 monopoly/deeds/g0-0，可以带扩展名；没有这张图时返回 undefined */
export const assetUrl = (path: string): string | undefined => assets[path.replace(/\.\w+$/, '')]
