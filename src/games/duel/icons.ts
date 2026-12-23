/** 连锁标记与发展标记的图标，牌面用的固定拟物色。 */
import { Amphora, Beer, BookOpen, Castle, Cog, Coins, Columns3, DraftingCompass, Drama, Droplet, Hammer, HardHat, Lamp, Landmark, Lightbulb, Map, Moon, Music, Scale, Sigma, Sparkles, Sun, Sword, Swords, Target, Wheat } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { Color, LinkId } from './data'

/** 马蹄没有现成图标，用自己画的（见 Glyph） */
export const LINK_ICON: Record<LinkId, Component | null> = {
  shoe: null, sword: Sword, tower: Castle, book: BookOpen, gear: Cog, vase: Amphora, mask: Drama, moon: Moon, drop: Droplet,
  target: Target, helmet: HardHat, harp: Music, lamp: Lamp, barrel: Beer, pillar: Columns3, sun: Sun, senate: Landmark,
}
/** 顺序同 TOKENS */
export const TOKEN_ICON: Component[] = [Wheat, DraftingCompass, Coins, Scale, Hammer, Sigma, Lightbulb, Swords, Sparkles, Map]
export const INK: Record<Color, string> = { brown: '#8a5a34', gray: '#7f8998', yellow: '#c98f12', blue: '#2f6fc4', green: '#2b8558', red: '#bd3832', purple: '#7648ac' }
