/** 桌灵方糖在各款游戏里客串时的小配件。没列出来的游戏不额外打扮。 */
import type { RoomKind } from '../../games/catalog'

export type Mood = 'calm' | 'happy' | 'puzzled' | 'sleepy' | 'cheer' | 'search' | 'mend' | 'write'
export type Wear = 'bowtie' | 'straw' | 'sword' | 'crown' | 'feather' | 'pad' | 'chef' | 'glasses' | 'bolt' | 'headset' | 'brush' | 'train'

const WEAR: Partial<Record<RoomKind, Wear>> = {
  lasvegas: 'bowtie', holdem: 'bowtie', forsale: 'bowtie', wheel: 'bowtie',
  catan: 'straw', kingdomino: 'straw', burgundy: 'straw', carcassonne: 'straw', camelup: 'straw', incan: 'straw', lostcities: 'straw', seasalt: 'straw',
  avalon: 'sword', duel: 'sword', splendor: 'crown', monopoly: 'crown', doudizhu: 'crown', loveletter: 'crown',
  wingspan: 'feather', nes: 'pad', tetris: 'pad', jump: 'pad',
  machikoro: 'chef', soup: 'chef', codenames: 'glasses', davinci: 'glasses', undercover: 'glasses', xiangqi: 'glasses', gomoku: 'glasses', typing: 'glasses', rummikub: 'glasses',
  kittens: 'bolt', uno: 'bolt', nimmt: 'bolt', watch: 'headset', draw: 'brush', azul: 'brush', patchwork: 'brush', ticket: 'train',
}
export const wearOf = (kind?: string): Wear | undefined => WEAR[kind as RoomKind]
