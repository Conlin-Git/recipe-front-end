import { expect, it } from 'vitest'
import { GAMES } from '../../src/games/catalog'
import { extensionError, extensionFields, extensionNotes, normalizeRoomOptions } from '../../src/games/core/extensions'
import { isCustom, loadGame } from '../../src/games/core/registry'

it('全目录开房、裁判和桌沿读同一份注册表，经典配置不写入关闭项', async () => {
  const seen = new Set<string>()
  for (const { id } of GAMES) {
    const game = await loadGame(id)
    const rules = extensionFields(id)
    const defaults = isCustom(game) ? {} : game.engine.defaultOptions
    expect((game.options ?? []).filter(f => /^x[A-Z]/.test(f.key)), id).toEqual(rules)
    expect(rules.length, id).toBeGreaterThanOrEqual(2)
    expect(normalizeRoomOptions(id, defaults)).toEqual(defaults)
    expect(extensionError(id, defaults, defaults)).toBeNull()
    for (const field of rules) {
      const { key, when, choices } = field
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
      const base: Record<string, unknown> = { ...defaults }
      for (const [parent, allowed] of Object.entries(when ?? {})) {
        if (!Array.isArray(allowed)) base[parent] = allowed
        else base[parent] = typeof base[parent] === 'string' ? allowed[0] : Number(allowed[0])
      }
      expect(normalizeRoomOptions(id, { ...defaults, [key]: choices ? 0 : false })).toEqual(defaults)
      for (const choice of choices?.slice(1).map(c => c.value) ?? [true]) {
        const options = normalizeRoomOptions(id, { ...base, [key]: choice })
        expect(options[key], key).toBe(choice)
        expect(options.extVersion).toBe(1)
        expect(extensionError(id, options, defaults), key).toBeNull()
        expect(extensionNotes(id, options).some(line => line.startsWith(field.label)), key).toBe(true)
        expect(extensionError(id, { ...options, [key]: String(choice) }, defaults), key).toBeTruthy()
        expect(extensionError(id, { ...options, extVersion: 2 }, defaults), key).toBeTruthy()
      }
    }
  }
  expect(seen.size).toBe(101)
})
