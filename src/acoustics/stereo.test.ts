import { describe, expect, it } from 'vitest'
import { bySize, coverageOf, rp22Text } from './coverage'
import { defaultPlacements, toRad } from './geometry'
import { getLayout, LAYOUTS, type Layout, type SpeakerDef } from './layouts'
import { computeGrid, createEvaluator, phantomShift, toSources } from './model'
import { reason, suggestion } from './seats'

const l21 = getLayout('2.1')!
const TV = { fwd: 3, right: 0 }
const setup = (layout: Layout) => ({ layout, sources: toSources(layout, defaultPlacements(layout, 3), 1.4), calibrated: true, tv: TV, segments: [] })
const evaluator = (layout: Layout) => { const s = setup(layout); return createEvaluator(layout, s.sources, true, TV) }

describe('głos jako źródło pozorne (2.1)', () => {
  it('przesunięcie zgadza się z przykładem ORTF z pracy Witteka i Theilego: 5 dB i 0,25 ms = 70%', () => {
    expect(phantomShift(5, 0.25)).toBeCloseTo(0.7)
    expect(phantomShift(0, 1)).toBe(1)
    expect(phantomShift(-20, 0)).toBe(-1)
  })
  it('kąt głosu 0,1 m od osi zgadza się z ręcznym rachunkiem', () => {
    const [f, s] = [3 * Math.cos(toRad(26)), 3 * Math.sin(toRad(26))]
    const [dl, dr] = [Math.hypot(f, s + 0.1), Math.hypot(f, s - 0.1)]
    const k = 20 * Math.log10(dl / dr) * 0.075 + ((dl - dr) / 343) * 1000 * 1.3
    const [al, ar] = [Math.atan2(-s - 0.1, f), Math.atan2(s - 0.1, f)]
    const voice = (al + ar) / 2 + ((ar - al) / 2) * k
    const want = ((voice - Math.atan2(-0.1, 3)) * 180) / Math.PI
    expect(evaluator(l21)(0, 0.1).parts.dialog!.value).toBeCloseTo(want, 6)
  })
  it('środek ma najwyższą ocenę, a obok głos ucieka do bliższego głośnika; z centralnym nie', () => {
    const e = evaluator(l21)
    expect([0, 0.1, 0.2, 0.3, 0.6].map((x) => e(0, x).level)).toEqual([4, 4, 3, 2, 2])
    expect(e(0, 0.6).parts.dialog).toMatchObject({ phantom: true, speaker: { id: 'R' } })
    expect(e(0, -0.6).parts.dialog!.speaker!.id).toBe('L')
    expect(e(0, -0.6).parts.dialog!.value).toBeCloseTo(e(0, 0.6).parts.dialog!.value)
    expect(evaluator(getLayout('5.1.4')!)(0, 0.6).parts.dialog).toMatchObject({ level: 4 })
    expect(reason(e(0, 0.6))).toContain('tylko z głośnika R')
    expect(reason(e(0, 0.2))).toContain('bliżej głośnika R')
    // Daleko z tyłu bliższy głośnik widać blisko obrazu, ale stereo i tak się rozpadło.
    const back = e(-1.2, 2).parts.dialog!
    expect(back.value).toBeLessThan(20)
    expect(back).toMatchObject({ level: 2, collapsed: true })
  })
  it('podpowiedź przesunięcia naprawdę podnosi ocenę', () => {
    const text = suggestion(setup(l21), 0, 0.6)!
    const cm = Number(/o (\d+) cm/.exec(text)![1])
    expect(evaluator(l21)(0, 0.6 - cm / 100).level).toBe(3)
    expect(evaluator(l21)(0, 0.6 - (cm - 5) / 100).level).toBe(2)
    expect(text).toContain('Głośnik centralny')
  })
  it('mapa obejmuje słuchacza mimo braku surroundów, a najdokładniejszy obraz leży w pasie „bardzo dobrze”', () => {
    const g = computeGrid(l21, setup(l21).sources, true, () => true, TV)
    const at = (f: number, r: number) => Math.round((f - g.fwd0) / g.step) * g.cols + Math.round((r - g.right0) / g.step)
    expect(g.inside[at(0, 0)]).toBe(1)
    expect(g.level[at(0, 0)]).toBe(4)
    expect(g.validWidth).toBeGreaterThan(0.1)
    expect(g.validWidth).toBeLessThan(0.4)
  })
})

describe('co daje system', () => {
  const bed = (id: string, az: number, side: -1 | 1): SpeakerDef => ({ kind: 'bed', id, label: id, name: id, side, azimuth: { min: az, ideal: az, max: az } })
  const top = (id: string, el: number, side: -1 | 1): SpeakerDef => ({ kind: 'top', id, label: id, name: id, side, elevation: { min: el, ideal: el, max: el } })
  const pair = (f: typeof bed, id: string, a: number) => [f(`${id}L`, a, -1), f(`${id}R`, a, 1)]
  const front = getLayout('5.1.4')!.speakers.filter((s) => ['C', 'L', 'R', 'SW'].includes(s.id))
  const make = (extra: SpeakerDef[]): Layout => ({ ...getLayout('5.1.4')!, speakers: [...front, ...extra] })
  const grades = (l: Layout) => { const { areas: a } = coverageOf(l); return [a.front.grade, a.around.grade, a.above.grade] }

  it('odróżnia obecne układy', () => {
    expect(coverageOf(l21)).toMatchObject({ category: 'front', speakers: 2, largestGap: 308, rp22Level: 0 })
    expect(grades(l21)).toEqual([1, 0, 0])
    expect(grades(getLayout('5.1.2')!)).toEqual([2, 1, 1])
    expect(grades(getLayout('5.1.4-enabled')!)).toEqual([2, 1, 1])
    expect(grades(getLayout('5.1.4')!)).toEqual([2, 1, 2])
    expect(grades(getLayout('5.1.4-hybrid-rear-enabled')!)).toEqual([2, 1, 1])
  })
  it('interfejs układa systemy od najmniejszego, niezależnie od kolejności dodawania', () => {
    const order = ['2.1', '5.1.2', '5.1.4-enabled', '5.1.4-hybrid-rear-enabled', '5.1.4', '7.1.2']
    expect([...LAYOUTS].sort(bySize).map((l) => l.id)).toEqual(order)
    expect([...LAYOUTS].reverse().sort(bySize).map((l) => l.id)).toEqual(order)
    // 7.1.2 ma tyle samo głośników co 5.1.4, ale należy już do większych systemów.
    const l712 = make([...pair(bed, 'S', 100), ...pair(bed, 'B', 142), ...pair(top, 'TM', 80)])
    expect(bySize(l712, getLayout('5.1.4')!)).toBeGreaterThan(0)
  })
  it('większe układy: zgodnie z RP22 pełne otoczenie od 7.1.4, a 11.1.8 wyżej mimo tej samej kategorii', () => {
    const s71 = [...pair(bed, 'S', 100), ...pair(bed, 'B', 142)]
    const c51 = coverageOf(make(pair(bed, 'S', 115)))
    const c714 = coverageOf(make([...s71, ...pair(top, 'TF', 45), ...pair(top, 'TR', 135)]))
    const c1118 = coverageOf(make([...s71, ...pair(bed, 'W', 60), ...pair(bed, 'S1', 80), ...[30, 65, 115, 150].flatMap((a) => pair(top, `T${a}`, a))]))
    expect(c51).toMatchObject({ category: 'surround', rp22Level: 1 })
    expect(c714).toMatchObject({ category: 'immersive', speakers: 11, rp22Level: 2, areas: { around: { grade: 2 } } })
    expect(c1118).toMatchObject({ category: 'immersive', speakers: 19, rp22Level: 4 })
    expect(rp22Text(c1118)).toContain('19 głośników')
  })
})
