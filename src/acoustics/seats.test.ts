import { describe, expect, it } from 'vitest'
import { defaultPlacements, heightAboveEars, type Placements } from './geometry'
import { getLayout, hasKind, LAYOUTS, type Layout } from './layouts'
import { computeGrid, createEvaluator, toSources } from './model'
import { reason, suggestion, weakestPart } from './seats'
import type { Segment } from './walls'

const H = heightAboveEars(2.6, 1.2)
const setup = (layout: Layout, distance: number, surround = distance) => {
  const p: Placements = {
    ...defaultPlacements(layout, distance),
    Ls: { kind: 'bed', azimuth: -115, distance: surround }, Rs: { kind: 'bed', azimuth: 115, distance: surround },
  }
  const sources = toSources(layout, p, H)
  return { layout, sources, calibrated: true, tv: { fwd: distance, right: 0 }, segments: [] as Segment[] }
}
const rate = (s: ReturnType<typeof setup>, fwd: number, right: number) => createEvaluator(s.layout, s.sources, s.calibrated, s.tv)(fwd, right)

// Układ z odbiciem od sufitu ma niższą ocenę w środku: reflection.test.ts i hybrid.test.ts.
describe.each(LAYOUTS.filter((l) => hasKind(l, 'top') && !hasKind(l, 'reflected')))('scenariusze kontrolne $id', (layout) => {
  it('układ domyślny i TV 4 m: boki kanapy bardzo dobrze', () => {
    for (const d of [3, 4])
      for (const r of [-0.6, 0, 0.6]) expect(rate(setup(layout, d), 0, r).level).toBe(4)
  })
  it('surroundy 1 m: środek bardzo dobrze, boki słabiej przez bliski surround', () => {
    const s = setup(layout, 3, 1)
    expect(rate(s, 0, 0).level).toBe(4)
    const q = rate(s, 0, 0.6)
    expect(q.level).toBe(2)
    expect(weakestPart(q)).toBe('surround')
    expect(q.parts.surround!.loudest!.id).toBe('Rs')
    expect(q.parts.surround!.value).toBeCloseTo(9.5, 1)
    expect(reason(q)).toContain('Surround prawy')
    expect(rate(s, 0, -0.6).parts.surround!.loudest!.id).toBe('Ls')
  })
  it('fotel z boku: słabiej, sufit słychać z jednej strony', () => {
    const q = rate(setup(layout, 3), 0.5, 1.5)
    expect(q.level).toBe(2)
    expect(q.parts.top).toMatchObject({ level: 2, issue: 'side' })
  })
})

describe('dialogi', () => {
  it('z C przy telewizorze zostają przy ekranie z każdego miejsca', () => {
    const s = setup(LAYOUTS[0], 3)
    for (const r of [0, 0.6, 1.5]) expect(rate(s, 0, r).parts.dialog).toMatchObject({ level: 4, value: 0 })
  })
  it('C daleko od ekranu obniża ocenę; bez telewizora nie oceniamy', () => {
    const s = setup(LAYOUTS[0], 3)
    expect(rate({ ...s, tv: { fwd: 0, right: 3 } }, 0, 0)).toMatchObject({ level: 2, parts: { dialog: { level: 2 } } })
    expect(createEvaluator(s.layout, s.sources, true)(0, 0).parts.dialog).toBeUndefined()
  })
})

describe('podpowiedzi', () => {
  const near = setup(getLayout('5.1.2')!, 3, 1)
  it('odległość surroundów naprawdę podnosi ocenę, a o 10 cm mniejsza jeszcze nie', () => {
    const text = suggestion(near, 0, 0.6)!
    expect(text).toBe('Odsuń surroundy (Ls, Rs) na 1,6 m od głównego miejsca.')
    expect(rate(setup(near.layout, 3, 1.6), 0, 0.6).level).toBe(3)
    expect(rate(setup(near.layout, 3, 1.5), 0, 0.6).level).toBe(2)
  })
  it('gdy ściana nie pozwala odsunąć głośników, proponuje przesunięcie miejsca', () => {
    const segments: Segment[] = [-1, 1].map((k) => ({ a: { fwd: -3, right: 1.1 * k }, b: { fwd: 3, right: 1.1 * k } }) as unknown as Segment)
    expect(suggestion({ ...near, segments }, 0, 0.6)).toMatch(/^Przesuń to miejsce o \d+ cm/)
  })
  it('bez kalibracji bliskie surroundy psują także główne miejsce', () => {
    const q = rate({ ...near, calibrated: false }, 0, 0)
    expect(q.level).toBe(2)
    expect(q.parts.surround!.value).toBeCloseTo(20 * Math.log10(3), 5)
  })
  it('bez kalibracji najpierw każe ją wykonać, a przy najlepszej ocenie milczy', () => {
    expect(suggestion({ ...near, calibrated: false }, 0, 0)).toBe('Skalibruj amplituner w głównym miejscu.')
    expect(suggestion(near, 0, 0)).toBeNull()
  })
})

it('mapa i ocena miejsca pochodzą z tego samego modelu', () => {
  const s = setup(LAYOUTS[0], 3, 1.5)
  const g = computeGrid(s.layout, s.sources, true, () => true, s.tv)
  for (let j = 0; j < g.rows; j += 7)
    for (let i = 0; i < g.cols; i += 7) {
      const k = j * g.cols + i
      if (g.inside[k]) expect(g.level[k]).toBe(rate(s, g.fwd0 + j * g.step, g.right0 + i * g.step).level)
    }
})
