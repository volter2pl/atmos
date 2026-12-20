import { describe, expect, it } from 'vitest'
import { createMeasure, lengthM, pickAnchor, resolveMeasure } from './measures'

const spk = { L: { x: 300, y: 100 }, R: { x: 300, y: 200 } }

describe('miarki', () => {
  it('chwyta środek najbliższego głośnika tylko w zasięgu', () => {
    expect(pickAnchor({ x: 305, y: 104 }, spk, 20)).toEqual({ speaker: 'L' })
    expect(pickAnchor({ x: 340, y: 104 }, spk, 20)).toEqual({ point: { x: 340, y: 104 } })
  })
  it('prostuje miarkę do ściany i mierzy do środka głośnika', () => {
    const m = createMeasure(1, { point: { x: 100, y: 110 } }, { speaker: 'L' }, spk)
    expect(m.axis).toBe('h')
    const r = resolveMeasure(m, spk)!
    expect(r).toEqual({ a: { x: 100, y: 100 }, b: { x: 300, y: 100 } })
    expect(lengthM(r, 100)).toBe(2)
  })
  it('podąża za głośnikiem, zachowując odległość prostopadłą – niezależnie od kolejności końców', () => {
    const moved = { ...spk, L: { x: 350, y: 180 } }
    const wall = { point: { x: 100, y: 100 } }
    for (const m of [createMeasure(1, wall, { speaker: 'L' }, spk), createMeasure(2, { speaker: 'L' }, wall, spk)])
      expect(lengthM(resolveMeasure(m, moved)!, 100)).toBe(2.5)
  })
  it('ukośna miarka pozostaje ukośna, a brak głośnika w układzie ją ukrywa', () => {
    const m = createMeasure(1, { point: { x: 100, y: 0 } }, { speaker: 'L' }, spk)
    expect(m.axis).toBeNull()
    expect(resolveMeasure(m, {})).toBeNull()
  })
})
