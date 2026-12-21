import { describe, expect, it } from 'vitest'
import { bySize, coverageOf } from './coverage'
import { constrain, defaultPlacements, heightAboveEars, placementToLocal } from './geometry'
import { getLayout, LAYOUTS, playing } from './layouts'
import { createEvaluator, toSources } from './model'
import { reason, suggestion } from './seats'
import { fitToWalls, type Segment } from './walls'

/** 7.1.2: karta notes/7_1_2_overhead_speaker_setup.pdf; uzasadnienie wzorców i ocen: docs/akustyka.md, część 8. */
const l712 = getLayout('7.1.2')!
const l512 = getLayout('5.1.2')!
const H = heightAboveEars(2.6, 1.2)
const TV = { fwd: 3, right: 0 }
const def = (id: string, layout = l712) => layout.speakers.find((s) => s.id === id)!
const backWall = (fwd: number): Segment => ({ a: { fwd: -fwd, right: -5 }, b: { fwd: -fwd, right: 5 } })
/** Ustawienie zalecane w pokoju z tylną ścianą `back` m za głównym miejscem. */
const room = (layout: typeof l712, back: number, calibrated = true) => {
  const segments = [backWall(back)]
  const sources = toSources(layout, fitToWalls(layout, defaultPlacements(layout, 3), segments, 2.6, 1.2, true), H)
  return { layout, sources, calibrated, tv: TV, segments, evaluate: createEvaluator(layout, sources, calibrated, TV) }
}

describe('układ 7.1.2', () => {
  it('ma skład i kąty z karty Dolby', () => {
    expect(l712.speakers.map((s) => s.id)).toEqual(['C', 'L', 'R', 'Ls', 'Rs', 'SW', 'SBL', 'SBR', 'TML', 'TMR'])
    // Wzorce to linie przerywane na karcie (pomiar rysunku: 90,0° i 135,7°), jak 26° i 115° na karcie 5.1.2.
    expect(def('Ls')).toMatchObject({ kind: 'bed', azimuth: { min: 90, ideal: 90, max: 110 } })
    expect(def('SBR')).toMatchObject({ kind: 'bed', side: 1, mirror: 'SBL', back: true, azimuth: { min: 135, ideal: 135, max: 150 } })
    expect(def('Ls')).not.toHaveProperty('back')
    // Para sufitowa taka sama jak w 5.1.2, a w 5.1 surroundy zostają przy 110–120°.
    expect(def('TML')).toEqual(def('TML', l512))
    expect(def('Ls', l512)).toMatchObject({ azimuth: { min: 110, max: 120 } })
    // Zakresy Dolby mieszczą się w ITU-R BS.2051 dla 0+7+0: 85–110° i 120–150°.
    for (const id of ['Ls', 'SBL']) {
      const d = def(id)
      if (d.kind !== 'bed') throw new Error(id)
      expect(d.azimuth.min).toBeGreaterThanOrEqual(id === 'Ls' ? 85 : 120)
      expect(d.azimuth.max).toBeLessThanOrEqual(id === 'Ls' ? 110 : 150)
    }
  })

  it('pilnuje zakresów: surround boczny nie wchodzi w miejsce tylnego i odwrotnie', () => {
    expect(constrain(def('Ls'), -1, -2, H)).toMatchObject({ kind: 'bed', azimuth: expect.closeTo(-110) })
    expect(constrain(def('SBR'), -1, 2, H)).toMatchObject({ kind: 'bed', azimuth: expect.closeTo(135) })
    expect(constrain(def('SBR'), -3, 0.2, H)).toMatchObject({ kind: 'bed', azimuth: expect.closeTo(150) })
  })

  it('co daje system: otoczenie w pełni, bo w zakresach karty żadna przerwa nie musi przekraczać 80° (RP22, parametr 5)', () => {
    const c = coverageOf(l712)
    expect(c).toMatchObject({ category: 'immersive', speakers: 9, rp22Level: 1, areas: { around: { grade: 2 }, above: { grade: 1 } } })
    // Przy wzorcach: L–Ls 64°, Ls–SBL 45°, między tylnymi 90°. W zakresach karty: L 30°, Ls 90°, SBL 150°, czyli co 60°.
    expect(c.largestGap).toBeCloseTo(90)
    expect(c.reachableGap).toBeCloseTo(60)
    expect(c.areas.around.text).toContain('da się ją zmniejszyć do 60°')
    // W 5.1 tył ma 130° bez głośnika, a w zakresach karty co najmniej 120°.
    expect(coverageOf(l512)).toMatchObject({ largestGap: 130, reachableGap: 120, areas: { around: { grade: 1 } } })
    expect(coverageOf(l512).areas.around.text).not.toContain('zmniejszyć')
    // Na liście interfejsu po wszystkich 5.1, choć głośników ma tyle co 5.1.4.
    expect([...LAYOUTS].sort(bySize).at(-1)!.id).toBe('7.1.2')
  })

  it('w trybie muzyki gra jak każdy układ: tylko L, R i SW', () => {
    const { layout } = playing(l712, toSources(l712, defaultPlacements(l712, 3), H), 'stereo')
    expect(layout.speakers.map((s) => s.id)).toEqual(['L', 'R', 'SW'])
  })

  it('tabela w docs/akustyka.md, część 8: miejsca 0,3, 0,6 i 0,9 m obok głównego', () => {
    const levels = (layout: typeof l712, back: number) => [0.3, 0.6, 0.9].map((r) => room(layout, back).evaluate(0, r).level)
    expect(levels(l512, 3)).toEqual([4, 4, 3])
    expect(levels(l712, 3)).toEqual([4, 3, 2])
    expect(levels(l512, 0.9)).toEqual([4, 3, 2])
    expect(levels(l712, 0.9)).toEqual([4, 1, 1])
    expect(levels(l512, 0.7)).toEqual([4, 2, 1])
    expect(levels(l712, 0.7)).toEqual([3, 1, 1])
    expect(room(l712, 3).evaluate(0, 0)).toMatchObject({ level: 4, parts: { surround: { level: 4 } } })
  })

  it('surround boczny na 90°: kto patrzy na ekran z miejsca 0,6 m obok, widzi dalszy pod kątem 79° (próg „z przodu” 80°)', () => {
    const q = room(l712, 3).evaluate(0, 0.6)
    expect(q.parts.surround).toMatchObject({ level: 3, issue: 'front' })
    expect(reason(q)).toBe('Surround słychać bardziej z przodu niż z boku.')
    // Ten sam pokój, boczne na 95°: bez tej obniżki.
    const p = { ...defaultPlacements(l712, 3), Ls: { kind: 'bed' as const, azimuth: -95, distance: 3 }, Rs: { kind: 'bed' as const, azimuth: 95, distance: 3 } }
    expect(createEvaluator(l712, toSources(l712, p, H), true, TV)(0, 0.6).parts.surround!.issue).toBeUndefined()
  })

  it('kanapa blisko tylnej ściany: surroundy tylne grają tuż za głowami (RP22 4.1.4)', () => {
    // Ściana 0,9 m za miejscem: SBL/SBR dosunięte do 0,75 m za uszy i 0,75 m od osi.
    const near = room(l712, 0.9)
    const sb = near.sources.find((s) => s.def.id === 'SBR')!.pos
    expect(sb.fwd).toBeCloseTo(-0.75, 2)
    expect(sb.right).toBeCloseTo(0.75, 2)
    // Główne miejsce wyrównuje kalibracja. 0,9 m w bok SBR jest 11° po lewej od kierunku „prosto do tyłu”.
    expect(near.evaluate(0, 0).level).toBe(4)
    expect(near.evaluate(0, 0.9)).toMatchObject({ level: 1, parts: { surround: { issue: 'side' } } })
    expect(reason(near.evaluate(0, 0.9))).toBe('Lewy i prawy surround słychać z tej samej strony.')
  })

  it('surround tylny prawie dokładnie za miejscem nie gra „ze złej strony”; boczny w tym samym miejscu tak', () => {
    // Fotel z przodu, 8 cm na zewnątrz od linii SBR: SBR jest 2° za kierunkiem „prosto do tyłu”, w granicach rozmycia (10°).
    // Jak w salonie z kanapą za głównym miejscem: SBL/SBR 1,5 m od niego.
    const base = { ...defaultPlacements(l712, 3), SBL: { kind: 'bed' as const, azimuth: -135, distance: 1.5 }, SBR: { kind: 'bed' as const, azimuth: 135, distance: 1.5 } }
    const sbr = placementToLocal(base.SBR, H)
    const seat = { fwd: 0.9, right: sbr.right + 0.08 }
    const evaluate = createEvaluator(l712, toSources(l712, base, H), true, TV)
    expect(evaluate(seat.fwd, seat.right).parts.surround!.issue).not.toBe('side')
    // Ten sam przypadek dla surroundu bez flagi back daje 'side', jak dotąd w 5.1.
    const sideOnly = { ...l712, speakers: l712.speakers.map((d) => (d.kind === 'bed' && d.back ? { ...d, back: undefined } : d)) }
    expect(createEvaluator(sideOnly, toSources(sideOnly, base, H), true, TV)(seat.fwd, seat.right).parts.surround!.issue).toBe('side')
    // Dalej niż 10° za kierunkiem do tyłu: zła strona także dla tylnego.
    const far = { fwd: sbr.fwd + 1, right: sbr.right + Math.tan((12 * Math.PI) / 180) }
    expect(evaluate(far.fwd, far.right).parts.surround!.issue).toBe('side')
  })

  it('gdy nic innego nie pomaga, podpowiada układ bez surroundów tylnych', () => {
    // Ściana 0,5 m za kanapą: ani kalibracja, ani odsunięcie surroundów (ściana), ani przesunięcie miejsca nie podnosi oceny.
    const tight = room(l712, 0.5, false)
    expect(tight.evaluate(0, 0.6).parts.surround).toMatchObject({ level: 1, loudest: { id: 'SBR' } })
    expect(suggestion(tight, 0, 0.6)).toMatch(/^Surround tylny SBR jest tu za blisko\..*RP22 zaleca układ bez surroundów tylnych, np\. 5\.1\.2\.$/)
    // Gdy pomaga przesunięcie miejsca, ta podpowiedź ma pierwszeństwo.
    expect(suggestion({ ...tight, calibrated: true }, 0, 0.6)).toMatch(/^Przesuń to miejsce/)
  })

  it('surround boczny na granicy 90° słychać z przodu już 30 cm za głównym miejscem; wzorzec 100° ma zapas', () => {
    const side = (azimuth: number) => {
      const p = { ...defaultPlacements(l712, 3), Ls: { kind: 'bed' as const, azimuth: -azimuth, distance: 1.5 }, Rs: { kind: 'bed' as const, azimuth, distance: 1.5 } }
      return createEvaluator(l712, toSources(l712, p, H), true, TV)(-0.3, 0).parts.surround!.issue
    }
    expect(side(90)).toBe('front')
    expect(side(100)).toBeUndefined()
  })

  it('ustawienie zalecane stawia surroundy tylne za głównym miejscem w równej odległości', () => {
    const p = defaultPlacements(l712, 3)
    const at = placementToLocal(p.SBL, H)
    expect(at.fwd).toBeCloseTo(3 * Math.cos((135 * Math.PI) / 180))
    expect(Math.hypot(at.fwd, at.right)).toBeCloseTo(3)
  })
})
