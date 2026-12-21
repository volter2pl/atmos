import { describe, expect, it } from 'vitest'
import { coverageOf } from './coverage'
import { defaultPlacements, toRad } from './geometry'
import { getLayout, LAYOUTS, playing } from './layouts'
import { createEvaluator, toSources, type Source } from './model'
import { reason, suggestion } from './seats'

const TV = { fwd: 3, right: 0 }
const at = (az: number, d = 3) => ({ fwd: d * Math.cos(toRad(az)), right: d * Math.sin(toRad(az)), up: 0 })
const setup = (id: string, mode: 'film' | 'stereo') => {
  const layout = getLayout(id)!
  return playing(layout, toSources(layout, defaultPlacements(layout, 3), 1.4), mode)
}
const music = (id = '5.1.4', calibrated = true, tv: typeof TV | null = TV) => {
  const on = setup(id, 'stereo')
  return createEvaluator(on.layout, on.sources, calibrated, tv)
}

describe('muzyka stereo', () => {
  it('film nic nie zmienia, a stereo zostawia L, R i subwoofer w każdym układzie', () => {
    const layout = getLayout('5.1.4')!
    expect(playing(layout, [], 'film').layout).toBe(layout)
    for (const l of LAYOUTS) {
      const on = setup(l.id, 'stereo')
      expect(on.sources.map((s: Source) => s.def.id)).toEqual(['L', 'R', 'SW'])
      expect(coverageOf(on.layout).category).toBe('front')
      expect(music(l.id)(0, 0.3)).toEqual(music('2.1')(0, 0.3))
    }
  })
  it('przesunięcie sceny 0,1 m od osi zgadza się z ręcznym rachunkiem', () => {
    // L i R 3 m od miejsca, ±26°: 1,3151 m w bok i 2,6964 m w przód.
    // Drogi: 3,0451 i 2,9575 m -> 0,2555 ms i 0,2537 dB -> 0,2555·1,3 + 0,2537·0,075 = 0,3512 drogi do głośnika.
    // Kąty: L −27,69°, R 24,26° -> połowa 25,98° -> 25,98 · 0,3512 = 9,12°.
    const p = music()(0, 0.1).parts.stage!
    expect(p.value).toBeCloseTo(9.12, 1)
    expect(p.width).toBeCloseTo(51.95, 1)
    expect(p).toMatchObject({ level: 3, speaker: { id: 'R' } }) // 35% drogi, tuż za progiem 1/3
  })
  it('oceny spadają w bok, symetrycznie, aż do dominacji głośnika', () => {
    const e = music()
    expect([0, 0.09, 0.2, 0.3, 0.6].map((x) => e(0, x).level)).toEqual([4, 4, 3, 2, 2])
    expect(e(0, -0.3).parts.stage).toMatchObject({ level: 2, collapsed: true, speaker: { id: 'L' } })
    expect(e(2.2, 1.2).level).toBe(1)
    expect(reason(e(0, 0))).toContain('pośrodku')
    expect(reason(e(0, 0.2))).toContain('bliżej głośnika R')
    expect(reason(e(0, 0.6))).toContain('tylko z głośnika R')
  })
  it('telewizor nie ma znaczenia', () => {
    expect(music('5.1.4', true, null)(0, 0.15)).toEqual(music('5.1.4', true, { fwd: 1, right: 2 })(0, 0.15))
    expect(music()(0, 0).parts.dialog).toBeUndefined()
  })
  it('daleko od głośników to samo odsunięcie w bok przesuwa scenę mniej, a kierunek głowy nie ma znaczenia', () => {
    const e = music()
    // 0,3 m w bok: różnica dróg ≈ 2 · 0,3 · sin(połowa kąta), więc maleje, gdy kąt się zwęża.
    const [near, far] = [e(0, 0.3), e(-3, 0.3)]
    expect(far.frontDelayMs).toBeLessThan(near.frontDelayMs * 0.6)
    expect(near.level).toBe(2)
    expect(far.level).toBe(3)
  })
  it('strefy są lejkiem: obie granice rozszerzają się z odległością i zachowują proporcje, a linia leży w środkowej', () => {
    const e = music()
    const edge = (fwd: number, ok: (q: ReturnType<typeof e>) => boolean) => { let x = 0; while (ok(e(fwd, x))) x += 0.001; return x }
    const rows = [1, 0, -1.5, -3].map((f) => ({ mid: edge(f, (q) => q.level === 4), side: edge(f, (q) => q.level >= 3), line: edge(f, (q) => q.margin > 0) }))
    rows.forEach((r, i) => {
      expect(r.side / r.mid).toBeCloseTo(2.25, 1) // 0,75 : 1/3
      expect(r.line).toBeLessThanOrEqual(r.mid)
      if (i) { expect(r.mid).toBeGreaterThan(rows[i - 1].mid); expect(r.side - r.mid).toBeGreaterThan(rows[i - 1].side - rows[i - 1].mid) }
    })
  })
  it('daleko z tyłu scena jest wąska: ITU dopuszcza odległość do 1,7 rozstawu, czyli ok. 34°', () => {
    const e = music()
    // Rozstaw 2,63 m; granica 34° wypada 4,30 m przed linią L–R, czyli 1,60 m za miejscem.
    expect(e(-1.5, 0).parts.stage!.issue).toBeUndefined()
    expect(e(-1.7, 0)).toMatchObject({ level: 4, parts: { stage: { issue: 'narrow' } } })
    expect(reason(e(-1.7, 0))).toContain('wąska')
  })
  it('nierówne odległości L i R przesuwają scenę, gdy amplituner nie jest skalibrowany', () => {
    const on = setup('2.1', 'stereo')
    const sources = on.sources.map((s) => (s.def.id === 'R' ? { ...s, pos: at(26, 2.7) } : s))
    // 0,3 m = 0,87 ms -> ponad 100%: wokal tylko z R.
    expect(createEvaluator(on.layout, sources, false)(0, 0).parts.stage).toMatchObject({ collapsed: true, speaker: { id: 'R' } })
    expect(createEvaluator(on.layout, sources, true)(0, 0).level).toBe(4)
    expect(suggestion({ ...on, sources, calibrated: false, tv: null, segments: [] }, 0, 0)).toContain('Skalibruj')
  })
  it('podpowiedź przesunięcia naprawdę podnosi ocenę i nie mówi o głośniku centralnym', () => {
    const text = suggestion({ ...setup('5.1.4', 'stereo'), calibrated: true, tv: TV, segments: [] }, 0, 0.6)!
    const cm = Number(/o (\d+) cm/.exec(text)![1])
    expect(music()(0, 0.6 - cm / 100).level).toBe(3)
    expect(text).not.toContain('centralny')
  })
})
