import { describe, expect, it } from 'vitest'
import { defaultPlacements, heightAboveEars, movePlacement, placementToLocal, type Placements } from './geometry'
import { getLayout } from './layouts'
import { createEvaluator, speakerReadouts, toSources } from './model'
import { ceilingOf, directivityDb, ENABLED, imageSource, reflectionAt, REFLECTION_DB } from './reflection'
import { reason, suggestion, weakestPart } from './seats'
import { fitToWalls, type Segment } from './walls'

const RAD = Math.PI / 180
const enabled = getLayout('5.1.4-enabled')!
const H = heightAboveEars(2.6, 1.2)
/** Przetwornik na wysokości uszu, d m przed słuchaczem, sufit h m nad uszami. */
const at = (d: number, h = H, up = 0) => {
  const pos = { fwd: d, right: 0, up }
  return reflectionAt(pos, imageSource(pos, h))
}
const module = (p: Placements, id: string) => {
  const v = p[id]
  if (v.kind !== 'reflected') throw new Error(id)
  return v
}

describe('fizyka odbicia od sufitu', () => {
  it('kierunkowość spełnia minimum Dolby: −10 dB w stronę słuchacza (70° od osi)', () => {
    expect(directivityDb(0)).toBeCloseTo(0, 9)
    expect(directivityDb(70 * RAD)).toBeCloseTo(-10, 6)
    expect(directivityDb(110 * RAD)).toBeLessThan(-20)
  })

  it('liczy drogę, poziom i przewagę odbicia ręcznie sprawdzonym przykładem', () => {
    // Głośnik 2,5 m przed słuchaczem, sufit 1,4 m nad uszami: źródło pozorne 2,8 m nad uszami.
    const r = at(2.5)
    expect(r.path).toBeCloseTo(Math.hypot(2.5, 2.8), 6)
    expect(r.offAxisDeg).toBeCloseTo(21.76, 2)
    expect(r.reflectedDb).toBeCloseTo(-12.971, 2)
    expect(r.directDb).toBeCloseTo(-17.959, 2)
    expect(r.ratioDb).toBeCloseTo(4.99, 1)
    // Sufit w połowie drogi, bo przetwornik jest na wysokości uszu.
    expect(r.ceilingPoint.fwd).toBeCloseTo(1.25, 6)
  })

  it('punkt odbicia spełnia prawo odbicia: kąt padania = kąt odbicia', () => {
    const pos = { fwd: 2.2, right: -1.3, up: 0.15 }
    const image = imageSource(pos, 1.6)
    for (const [f, r] of [[0, 0], [0.4, 1.1], [-0.8, -0.5]]) {
      const { ceilingPoint: c, path } = reflectionAt(pos, image, f, r)
      const before = Math.hypot(c.fwd - pos.fwd, c.right - pos.right) / (1.6 - pos.up)
      const after = Math.hypot(f - c.fwd, r - c.right) / 1.6
      expect(before).toBeCloseTo(after, 6)
      expect(path).toBeCloseTo(Math.hypot(c.fwd - pos.fwd, c.right - pos.right, 1.6 - pos.up) + Math.hypot(f - c.fwd, r - c.right, 1.6), 6)
    }
    expect(ceilingOf(pos, image)).toBeCloseTo(1.6)
  })

  it('odtwarza zalecenia Dolby: za blisko dominuje głośnik, wyżej postawiony przetwornik pomaga, wysoki sufit szkodzi', () => {
    const level = (v: number) => (v >= REFLECTION_DB[0] ? 4 : v >= REFLECTION_DB[1] ? 3 : v >= REFLECTION_DB[2] ? 2 : 1)
    expect(level(at(ENABLED.listenerMin).ratioDb)).toBe(1)
    expect(at(ENABLED.listenerIdeal).ratioDb).toBeGreaterThan(at(ENABLED.listenerMin).ratioDb)
    for (const d of [2.5, 3, 4]) expect(level(at(d).ratioDb)).toBe(3)
    expect(at(3, H, 0.1).ratioDb).toBeGreaterThan(at(3).ratioDb)
    expect(at(2.5, 3.66 - 1.2).ratioDb).toBeLessThan(at(2.5, 2.3 - 1.2).ratioDb)
  })
})

describe('układ 5.1.4 Atmos Enabled', () => {
  const p = defaultPlacements(enabled, 3)

  it('stawia moduły na przednich L/R i na surroundach, z przetwornikiem na wysokości uszu', () => {
    for (const [id, host] of [['FDL', 'L'], ['FDR', 'R'], ['SDL', 'Ls'], ['SDR', 'Rs']]) {
      const m = placementToLocal(p[id], H)
      const h = placementToLocal(p[host], H)
      expect(m.fwd).toBeCloseTo(h.fwd)
      expect(m.right).toBeCloseTo(h.right)
      expect(m.up).toBe(0)
    }
  })

  it('moduł jedzie z głośnikiem i nie odchodzi od niego dalej niż 0,9 m', () => {
    const moved = movePlacement(enabled, p, 'L', 2.2, -1.3, H, true)
    const l = placementToLocal(moved.L, H)
    expect(module(moved, 'FDL')).toMatchObject({ fwd: expect.closeTo(l.fwd, 6), right: expect.closeTo(l.right, 6) })
    expect(module(moved, 'FDR').right).toBeCloseTo(-module(moved, 'FDL').right)

    const far = movePlacement(enabled, p, 'FDL', 0, -5, H, true)
    const host = placementToLocal(far.L, H)
    const m = module(far, 'FDL')
    expect(Math.hypot(m.fwd - host.fwd, m.right - host.right)).toBeCloseTo(ENABLED.hostMax, 6)
    expect(module(far, 'FDR').right).toBeCloseTo(-m.right)
    expect(far.L).toBe(p.L)
  })

  it('dosunięcie do ścian przenosi moduły razem z głośnikami', () => {
    const seg = (f1: number, r1: number, f2: number, r2: number): Segment => ({ a: { fwd: f1, right: r1 }, b: { fwd: f2, right: r2 } })
    const room = [seg(-1, -4, -1, 4)]
    const fitted = fitToWalls(enabled, p, room, 2.6, 1.2, true)
    const ls = placementToLocal(fitted.Ls, H)
    expect(ls.fwd).toBeGreaterThan(placementToLocal(p.Ls, H).fwd)
    expect(module(fitted, 'SDL')).toMatchObject({ fwd: expect.closeTo(ls.fwd, 6), right: expect.closeTo(ls.right, 6) })
  })

  it('w amplitunerze odległość to droga przez sufit, a poziom uwzględnia kierunkowość', () => {
    const src = toSources(enabled, p, H)
    const ro = speakerReadouts(src)
    const fdl = ro.find((r) => r.def.id === 'FDL')!
    const l = placementToLocal(p.L, H)
    expect(fdl.distance).toBeCloseTo(Math.hypot(3, 2 * H), 6)
    expect(fdl.reflection!.ratioDb).toBeCloseTo(reflectionAt(src.find((s) => s.def.id === 'FDL')!.pos, src.find((s) => s.def.id === 'FDL')!.image!).ratioDb)
    // Najdalszy jest najgłośniej ustawiony (0 dB) i bez opóźnienia; reszta ma ujemną korektę.
    const far = ro.reduce((a, b) => (b.distance > a.distance ? b : a))
    expect(far.delayMs).toBe(0)
    for (const r of ro) if (r.def.kind !== 'sub') expect(r.trimDb).toBeLessThanOrEqual(1e-9)
    expect(fdl.angle).toBeCloseTo((Math.atan2(2 * H, l.fwd) * 180) / Math.PI, 6)
  })

  it('ocenia miejsce przy module: dominuje bliski głośnik i podaje powód', () => {
    const src = toSources(enabled, p, H)
    const e = createEvaluator(enabled, src, true, { fwd: 3, right: 0 })
    const main = e(0, 0)
    expect(main.level).toBe(3)
    expect(weakestPart(main)).toBe('reflection')
    // Miejsce 0,8 m od lewego modułu surround.
    const ls = placementToLocal(p.Ls, H)
    const q = e(ls.fwd + 0.5, ls.right + 0.6)
    expect(q.parts.reflection).toMatchObject({ level: 1, speaker: { id: 'SDL' } })
    expect(q.parts.reflection!.value).toBeLessThan(0)
    // Powód dla części „odbicie”, gdy to ona wyznacza ocenę.
    const only = { ...q, level: 1 as const, parts: { reflection: q.parts.reflection } }
    expect(reason(only)).toMatch(/^Atmos Enabled surround lewy: dźwięk prosto z głośnika jest tu głośniejszy od odbicia/)
  })

  it('podpowiada wyższe ustawienie modułów, gdy pozwala na to połowa ściany', () => {
    const h = heightAboveEars(3, 1.2)
    const setup = { layout: enabled, sources: toSources(enabled, p, h), calibrated: true, tv: { fwd: 3, right: 0 }, segments: [], ear: 1.2 }
    const hint = suggestion(setup, 0, 0)!
    expect(hint).toBe('Postaw głośniki Atmos Enabled wyżej: przetwornik 1,45 m nad podłogą, 25 cm nad uszami (Dolby: nie wyżej niż połowa ściany).')
    expect(1.45).toBeLessThanOrEqual(ENABLED.maxWallFraction * 3)
    // Przy suficie 2,6 m połowa ściany to 1,3 m: za mało, by to pomogło.
    expect(suggestion({ ...setup, sources: toSources(enabled, p, H) }, 0, 0) ?? '').not.toMatch(/^Postaw/)
  })
})
