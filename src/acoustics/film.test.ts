import { describe, expect, it } from 'vitest'
import { defaultPlacements, toRad } from './geometry'
import { getLayout } from './layouts'
import { createEvaluator, distance3, toSources } from './model'

/** Liczby z docs/film-i-gry.md. Gdy test nie przechodzi, popraw też dokument: użytkownicy oceniają po nim rzetelność programu. */
const layout = getLayout('5.1.4')!
const sources = toSources(layout, defaultPlacements(layout, 3), 1.4)

describe('przykłady z docs/film-i-gry.md', () => {
  it('osoba 60 cm w prawo: odległości i różnice głośności', () => {
    const d = Object.fromEntries(sources.map((s) => [s.def.id, distance3(s.pos, 0, 0.6)]))
    for (const [id, m] of Object.entries({ L: 3.307, R: 2.79, Ls: 3.553, Rs: 2.469, TFL: 2.755, TFR: 2.105 })) expect(d[id]).toBeCloseTo(m, 3)
    const q = createEvaluator(layout, sources, true, { fwd: 3, right: 0 })(0, 0.6)
    expect(q.parts.screen!.value).toBeCloseTo(20 * Math.log10(3.307 / 2.79), 2)
    expect(q.parts.surround!.value).toBeCloseTo(20 * Math.log10(3.553 / 2.469), 2)
    expect(q.parts.top!.value).toBeCloseTo(20 * Math.log10(2.755 / 2.105), 2)
    expect(q.parts.dialog!.value).toBeCloseTo(0)
  })
  it('oceny coraz dalej w bok', () => {
    const e = createEvaluator(layout, sources, true, { fwd: 3, right: 0 })
    const rows = [0.6, 0.9, 1.2, 1.8].map((x) => { const q = e(0, x); return [q.level, Number(q.parts.surround!.value.toFixed(1))] })
    expect(rows).toEqual([[4, 3.2], [3, 4.8], [2, 6.4], [2, 9.5]])
    expect([e(0, 0.75).level, e(0, 0.78).level]).toEqual([4, 3])
  })
  it('układy z testów odsłuchowych: 5.0, L/R ±30°, surroundy ±110°', () => {
    const az: Record<string, number> = { C: 0, L: -30, R: 30, Ls: -110, Rs: 110 }
    const at = (d: number) => createEvaluator(layout, sources.filter((s) => s.def.id in az)
      .map((s) => ({ ...s, pos: { fwd: d * Math.cos(toRad(az[s.def.id])), right: d * Math.sin(toRad(az[s.def.id])), up: 0 } })), true)
    const peters = at(4.2)
    expect([peters(0, 1.3).level, peters(0, 2.6).level, peters(-2.6, 0).level]).toEqual([3, 1, 3])
    // Conetta: 8,5 dB różnicy surroundów; dalszy surround stoi 0,68 m za osobą, więc nie „z przodu”.
    expect(at(2)(0, 1).level).toBe(2)
  })
})
