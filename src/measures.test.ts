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
  const wall: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 100, y: 0 }, { x: 100, y: 400 }]
  it('chwyta głośnik przed narożnikiem, narożnik przed ścianą, a ścianę tylko w zasięgu', () => {
    expect(pickAnchor({ x: 106, y: 150 }, spk, 20, [wall])).toEqual({ point: { x: 100, y: 150 }, wall })
    expect(pickAnchor({ x: 104, y: 5 }, spk, 20, [wall])).toEqual({ point: { x: 100, y: 0 } })
    expect(pickAnchor({ x: 106, y: 100 }, { S: { x: 110, y: 100 } }, 20, [wall])).toEqual({ speaker: 'S' })
    expect(pickAnchor({ x: 130, y: 150 }, spk, 20, [wall])).toEqual({ point: { x: 130, y: 150 } })
  })
  it('mierzy prostopadle także do skośnej ściany i trzyma się jej po przesunięciu głośnika', () => {
    const slanted: typeof wall = [{ x: 0, y: 0 }, { x: 400, y: 400 }]
    for (const flip of [false, true]) {
      const w = pickAnchor({ x: 202, y: 200 }, {}, 20, [slanted])
      const m = flip ? createMeasure(1, { speaker: 'L' }, w, spk) : createMeasure(1, w, { speaker: 'L' }, spk)
      expect(m.axis).toBe('wall')
      expect(lengthM(resolveMeasure(m, spk)!, 1)).toBeCloseTo(200 / Math.SQRT2)
      expect(lengthM(resolveMeasure(m, { L: { x: 300, y: 200 } })!, 1)).toBeCloseTo(100 / Math.SQRT2)
    }
  })
  it('mierzy prostopadle między dwiema ścianami', () => {
    const other: typeof wall = [{ x: 500, y: 0 }, { x: 500, y: 400 }]
    const m = createMeasure(1, { point: { x: 100, y: 50 }, wall }, { point: { x: 500, y: 60 }, wall: other }, spk)
    expect(resolveMeasure(m, spk)).toEqual({ a: { x: 100, y: 50 }, b: { x: 500, y: 50 } })
  })
  it('ukośna miarka pozostaje ukośna, a brak głośnika w układzie ją ukrywa', () => {
    const m = createMeasure(1, { point: { x: 100, y: 0 } }, { speaker: 'L' }, spk)
    expect(m.axis).toBeNull()
    expect(resolveMeasure(m, {})).toBeNull()
  })
})
