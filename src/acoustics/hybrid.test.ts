import { describe, expect, it } from 'vitest'
import { coverageOf } from './coverage'
import { constrain, defaultPlacements, heightAboveEars, movePlacement, placementToLocal, snapModules, snapReference } from './geometry'
import { getLayout, playing } from './layouts'
import { createEvaluator, speakerReadouts, toSources } from './model'
import { suggestion, weakestPart } from './seats'
import { fitToWalls, type Segment } from './walls'

/** 5.1.4 hybrydowy: sufitowe z przodu, Atmos Enabled na surroundach. Fizyka samego odbicia: reflection.test.ts. */
const hybrid = getLayout('5.1.4-hybrid-rear-enabled')!
const H = heightAboveEars(2.6, 1.2)
const TV = { fwd: 3, right: 0 }
const p = defaultPlacements(hybrid, 3)
const setup = (surround: number, h = H, ear = 1.2) => {
  const placements = snapModules(hybrid, {
    ...p, Ls: { kind: 'bed', azimuth: -115, distance: surround }, Rs: { kind: 'bed', azimuth: 115, distance: surround },
  }, h)
  return { layout: hybrid, sources: toSources(hybrid, placements, h), calibrated: true, tv: TV, segments: [] as Segment[], ear }
}
const rate = (s: ReturnType<typeof setup>, fwd = 0, right = 0) => createEvaluator(hybrid, s.sources, s.calibrated, TV)(fwd, right)

describe('układ 5.1.4 hybrydowy', () => {
  it('ma skład i kąty z karty Dolby', () => {
    const def = (id: string) => hybrid.speakers.find((s) => s.id === id)
    expect(def('TFL')).toMatchObject({ kind: 'top', elevation: { min: 30, ideal: 45, max: 55 } })
    expect(def('SDL')).toMatchObject({ kind: 'reflected', host: 'Ls' })
    expect(def('SDR')).toMatchObject({ kind: 'reflected', host: 'Rs' })
    expect(def('FDL')).toBeUndefined()
    expect(def('TRL')).toBeUndefined()
    const back = constrain(def('TFL')!, -2, -1, H)
    expect(back).toMatchObject({ kind: 'top', elevation: 55 })
  })

  it('przesunięcie jednego rodzaju głośników górnych nie rusza drugiego', () => {
    const tops = movePlacement(hybrid, p, 'TFL', 1.2, -0.9, H, true)
    expect(placementToLocal(tops.TFR, H).right).toBeCloseTo(0.9)
    expect([tops.SDL, tops.SDR]).toEqual([p.SDL, p.SDR])
    const surrounds = movePlacement(hybrid, p, 'Ls', -1, -2, H, true)
    expect([surrounds.TFL, surrounds.TFR]).toEqual([p.TFL, p.TFR])
    expect(surrounds.SDL).toMatchObject({ fwd: expect.closeTo(-1, 1), right: expect.closeTo(-2, 1) })
  })

  it('przyciąganie myszą: sufitowe do 45° i linii L/R, a moduł bez kąta wzorcowego zostaje tam, gdzie go puszczono', () => {
    const def = (id: string) => hybrid.speakers.find((s) => s.id === id)!
    const line = placementToLocal(p.L, H).right
    const top = snapReference(def('TFL'), p, H + 0.03, line + 0.05, H, 0.1)
    expect(top.fwd).toBeCloseTo(H)
    expect(top.right).toBeCloseTo(line)
    expect(snapReference(def('SDL'), p, -1, -2.5, H, 0.1)).toEqual({ fwd: -1, right: -2.5 })
  })

  it('dosunięcie do ścian trzyma moduły na surroundach, a sufitowe w kątach Dolby', () => {
    const wall = (fwd: number): Segment => ({ a: { fwd, right: -5 }, b: { fwd, right: 5 } })
    const fitted = fitToWalls(hybrid, p, [wall(-0.9), wall(1.3)], 2.6, 1.2, true)
    const at = (id: string) => placementToLocal(fitted[id], H)
    expect(at('Ls').fwd).toBeGreaterThan(-0.9)
    expect(at('SDL')).toMatchObject({ fwd: expect.closeTo(at('Ls').fwd, 6), right: expect.closeTo(at('Ls').right, 6) })
    expect(at('TFL').fwd).toBeLessThan(1.3)
    expect(fitted.TFL).toMatchObject({ elevation: expect.closeTo((Math.atan2(H, 1.15) * 180) / Math.PI, 6) })
  })

  it('amplituner: para sufitowa czeka na odbicie i gra ciszej, zgodnie z ręcznym rachunkiem', () => {
    const ro = speakerReadouts(toSources(hybrid, p, H))
    const get = (id: string) => ro.find((r) => r.def.id === id)!
    // Sufitowy: 1,4 m w przód (45°), 1,4 m w górę, w linii z L (3·sin 26°). Odbicie: 3 m w poziomie, 2 × 1,4 m w pionie.
    const direct = Math.hypot(1.4, 1.4, 3 * Math.sin((26 * Math.PI) / 180))
    const path = Math.hypot(3, 2.8)
    expect(get('TFL').distance).toBeCloseTo(direct, 6)
    expect(get('SDL').distance).toBeCloseTo(path, 6)
    expect(get('SDL').delayMs).toBe(0)
    expect(get('TFL').delayMs).toBeCloseTo(((path - direct) / 343) * 1000, 6)
    // 1/r, kierunkowość (promień odbity 47° od pionu, oś przetwornika 20°, więc 27° od osi) i 0,4 dB straty na suficie.
    const off = Math.atan2(3, 2.8) - (20 * Math.PI) / 180
    const directivity = (10 * (1 - Math.cos(off))) / (1 - Math.cos((70 * Math.PI) / 180))
    expect(get('SDL').trimDb).toBeCloseTo(0, 9)
    expect(get('TFL').trimDb).toBeCloseTo(-(20 * Math.log10(path / direct) + directivity + 0.4), 6)
  })

  it('porównuje poziom między sufitowymi a odbiciami, a przewagę odbicia tylko dla modułów', () => {
    const s = setup(3)
    expect(rate(s).parts.top).toMatchObject({ level: 4, value: expect.closeTo(0, 9) })
    expect(rate(s)).toMatchObject({ level: 3, parts: { reflection: { level: 3 } } })
    expect(rate(s, 0.6, 0.6).parts.top!.loudest!.id).toBe('TFR')
    expect(rate(s, -1.2, 0.6).parts.top!.loudest!.id).toBe('SDR')
    expect(rate(s, 1, 0).parts.reflection!.speaker!.kind).toBe('reflected')
    // Bez kalibracji cichsze odbicie odstaje od bliskich głośników w suficie.
    expect(rate({ ...s, calibrated: false }).parts.top!.value).toBeCloseTo(6.8, 1)
  })

  it('bliskie surroundy osłabiają odbicie, a podpowiedź odległości naprawdę podnosi ocenę', () => {
    const near = setup(1.2)
    expect(rate(near).level).toBe(2)
    expect(weakestPart(rate(near))).toBe('reflection')
    const text = suggestion(near, 0, 0)!
    const m = /^Odsuń surroundy \(Ls, Rs\) na (\d+),(\d) m/.exec(text)!
    const d = Number(`${m[1]}.${m[2]}`)
    expect(rate(setup(d)).level).toBe(3)
    expect(rate(setup(d - 0.1)).level).toBe(2)
    // Ściana tuż za surroundami: tej rady nie da się wykonać.
    const segments: Segment[] = [-1, 1].map((k) => ({ a: { fwd: -3, right: 1.2 * k }, b: { fwd: 3, right: 1.2 * k } }))
    expect(suggestion({ ...near, segments }, 0, 0) ?? '').not.toMatch(/^Odsuń/)
  })

  it('w muzyce stereo nie gra żaden głośnik górny', () => {
    expect(playing(hybrid, toSources(hybrid, p, H), 'stereo').sources.map((s) => s.def.id)).toEqual(['L', 'R', 'SW'])
  })

  it('zasięg: cztery głośniki górne, ale góra tylko częściowo, bo dwa odbijają dźwięk', () => {
    const c = coverageOf(hybrid)
    expect(c).toMatchObject({ category: 'immersive', speakers: 9, rp22Level: 1, areas: { above: { grade: 1 } } })
    expect(c.areas.above.text).toContain('2 głośniki w suficie i 2 Atmos Enabled')
    expect(c.areas.above.text).toContain('między przodem a tyłem')
  })
})
