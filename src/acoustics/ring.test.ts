import { describe, expect, it } from 'vitest'
import { defaultPlacements, heightAboveEars } from './geometry'
import { getLayout, playing } from './layouts'
import { createEvaluator, toSources } from './model'
import { directionName, ringLevel, seatRing } from './ring'

/** Pierścień otoczenia: RP22, parametr 5, liczony z każdego miejsca. Opis: docs/akustyka.md, część 9. */
const H = heightAboveEars(2.6, 1.2)
const setup = (id: string, changes: Record<string, number> = {}) => {
  const layout = getLayout(id)!
  const p = defaultPlacements(layout, 3)
  for (const [sid, az] of Object.entries(changes)) {
    const def = layout.speakers.find((s) => s.id === sid)!
    for (const k of [sid, def.mirror!]) {
      const v = p[k]
      if (v.kind === 'bed') p[k] = { ...v, azimuth: Math.sign(v.azimuth) * az }
    }
  }
  return { layout, sources: toSources(layout, p, H) }
}
const ring = (id: string, fwd = 0, right = 0, changes?: Record<string, number>) => {
  const { layout, sources } = setup(id, changes)
  return seatRing(layout, sources, fwd, right)!
}

describe('pierścień otoczenia (RP22, parametr 5)', () => {
  it('progi RP22: 50°, 60° i 80° dla poziomów 4, 3 i 2', () => {
    expect([45, 50, 55, 60, 75, 80, 81, 130].map(ringLevel)).toEqual([4, 4, 3, 3, 2, 2, 1, 1])
  })

  it('5.1.2 w głównym miejscu: za plecami 130° bez głośnika', () => {
    const r = ring('5.1.2')
    expect(r.speakers.map((s) => [s.id, Math.round(s.bearing)])).toEqual([['Ls', -115], ['L', -26], ['C', 0], ['R', 26], ['Rs', 115]])
    expect(r.gaps.map((g) => [g.between.join('→'), Math.round(g.width)])).toEqual([['C→R', 26], ['R→Rs', 89], ['Rs→Ls', 130], ['Ls→L', 89], ['L→C', 26]])
    expect(r).toMatchObject({ largest: expect.closeTo(130), level: 1 })
    expect(directionName((r.gaps[2].from + r.gaps[2].to) / 2)).toBe('z tyłu')
  })

  it('7.1.2: przy wzorcach 90° z tyłu, z tylnymi na 150° i L/R na 30° co 60° (poziom 3)', () => {
    expect(ring('7.1.2')).toMatchObject({ largest: expect.closeTo(90), level: 1 })
    expect(ring('7.1.2', 0, 0, { L: 30, SBL: 150 })).toMatchObject({ largest: expect.closeTo(60), level: 3 })
  })

  it('z miejsca obok przerwy się przesuwają, a ocena miejsca zostaje bez zmian', () => {
    const r = ring('7.1.2', 0, 0.6)
    // Osoba 0,6 m w prawo patrzy na ekran (11° w lewo). Bliżej prawej pary: R→Rs rośnie do 75°, a Ls→L maleje do 55°.
    expect(r.facing).toBeCloseTo(-11.3, 1)
    expect(r.gaps.map((g) => [g.between.join('→'), Math.round(g.width)]))
      .toEqual([['C→R', 26], ['R→Rs', 75], ['Rs→SBR', 54], ['SBR→SBL', 88], ['SBL→Ls', 38], ['Ls→L', 55], ['L→C', 24]])
    expect(r.level).toBe(1)
    // Pierścień to osobna skala: ocena miejsca jej nie używa.
    const { layout, sources } = setup('7.1.2')
    expect(createEvaluator(layout, sources, true, { fwd: 3, right: 0 })(0, 0.6).level).toBe(4)
  })

  it('blisko głośnika przerwy otwierają się po jego obu stronach: sąsiedzi widać pod odległymi kątami', () => {
    // Osoba 0,6 m od Rs: R z przodu po prawej (17°), Rs za prawym ramieniem (129°), SBR już z tyłu po lewej (−134°).
    const r = ring('7.1.2', 0, 2.4)
    const at = (id: string) => Math.round(r.speakers.find((s) => s.id === id)!.bearing)
    expect([at('R'), at('Rs'), at('SBR')]).toEqual([17, 129, -134])
    // Dźwięk przesuwany między R i Rs powstaje jako źródło pozorne w rozwarciu 112°, a między Rs i SBR w 97°.
    expect(r.gaps.filter((g) => g.width > 80).map((g) => [g.between.join('→'), Math.round(g.width)])).toEqual([['R→Rs', 112], ['Rs→SBR', 97]])
  })

  it('kierunki słowami są względem patrzenia na ekran', () => {
    expect([0, 45, 90, 135, 180, -45, -90, -135].map(directionName))
      .toEqual(['z przodu', 'z przodu po prawej', 'z prawej', 'z tyłu po prawej', 'z tyłu', 'z przodu po lewej', 'z lewej', 'z tyłu po lewej'])
  })

  it('w trybie muzyki stereo pierścienia nie ma', () => {
    const { layout, sources } = setup('7.1.2')
    const on = playing(layout, sources, 'stereo')
    expect(seatRing(on.layout, on.sources, 0, 0)).toBeNull()
  })

  it('2.1: z przodu 52°, a cała reszta kręgu to jedna przerwa', () => {
    expect(ring('2.1')).toMatchObject({ largest: expect.closeTo(308), level: 1 })
  })
})
