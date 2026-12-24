import type { Note, NoteColor, TrashNote } from '../../api/life'

/** 便条的纸色，不随深浅主题变 */
export const NOTE_COLORS: Record<NoteColor, string> = { yellow: '#ffe484', pink: '#ffc6d9', blue: '#bfe6f7', green: '#c9eeb9', purple: '#e3d3ef', orange: '#ffd0a1' }

/** 一句话说清便条是什么；没写字的说明附了什么，免得列表里出现空白行 */
export const noteWords = (n: Pick<Note, 'text'> & Partial<Pick<Note, 'art' | 'voice'>> & Partial<Pick<TrashNote, 'kind'>>) => n.text || (n.voice || n.kind === 'voice' ? '🎙️ 语音便条' : n.art || n.kind === 'art' ? '🎨 像素画' : '')
