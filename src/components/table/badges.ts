/** 成就徽章的图标，「我的」徽章墙和抽屉共用 */
import { Cat, ChefHat, Compass, Crown, Dices, Feather, Footprints, Gamepad2, Keyboard, Moon, Music, Palette, Refrigerator, Search, StickyNote, Terminal, Trophy, type LucideIcon } from 'lucide-vue-next'

const ICONS: Record<string, LucideIcon> = { gamepad: Gamepad2, terminal: Terminal, 'chef-hat': ChefHat, refrigerator: Refrigerator, music: Music, palette: Palette, 'sticky-note': StickyNote, trophy: Trophy, crown: Crown, dices: Dices, footprints: Footprints, feather: Feather, keyboard: Keyboard, compass: Compass, cat: Cat, moon: Moon, search: Search }
export const badgeIcon = (name: string): LucideIcon => ICONS[name] ?? Trophy
