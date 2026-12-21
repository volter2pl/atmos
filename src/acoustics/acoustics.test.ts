import { describe, expect, it } from 'vitest'
import {
  constrain, defaultPlacements, heightAboveEars, localToPlan, movePlacement, placementToLocal, planToLocal, reach, snapCenter, snapIdeal, snapOrtho, snapReference, toRad, topReferenceOf,
  type Placements,
} from './geometry'
import { LAYOUTS, getLayout, hasKind, type Layout } from './layouts'
import { computeGrid, createEvaluator, speakerReadouts, toSources, validContour, type Source } from './model'

const H = heightAboveEars(2.6, 1.2)
const l512 = getLayout('5.1.2')!
const l514 = getLayout('5.1.4')!
const sourcesOf = (layout: Layout, p: Placements, h = H): Source[] => toSources(layout, p, h)
const bed = (p: Placements, id: string) => {
  const v = p[id]
  if (v.kind !== 'bed') throw new Error(id)
  return v
}

describe('zakresy kątów z kart Dolby', () => {
  it('ma wartości z /notes', () => {
    const range = (l: Layout, id: string) => {
      const s = l.speakers.find((x) => x.id === id)!
      return s.kind === 'bed' ? s.azimuth : s.kind === 'top' ? s.elevation : null
    }
    for (const l of LAYOUTS) {
      expect(range(l, 'L')).toMatchObject({ min: 22, max: 30 })
      if (l.id === '7.1.2') expect(range(l, 'Rs')).toMatchObject({ min: 90, max: 110 })
      else if (l.id !== '2.1') expect(range(l, 'Rs')).toMatchObject({ min: 110, max: 120 })
    }
    const l712 = getLayout('7.1.2')!
    expect(range(l712, 'SBL')).toMatchObject({ min: 135, max: 150 })
    expect(range(l712, 'TML')).toEqual({ min: 65, ideal: 80, max: 100 })
    expect(range(l512, 'TML')).toEqual({ min: 65, ideal: 80, max: 100 })
    expect(range(l514, 'TFL')).toEqual({ min: 30, ideal: 45, max: 55 })
    expect(range(l514, 'TRL')).toEqual({ min: 125, ideal: 135, max: 150 })
  })
})

describe('geometria', () => {
  it('wzorce sufitowych korzystają z faktycznego L/R po danej stronie, także bez symetrii', () => {
    for (const layout of [l512, l514]) {
      const placements: Placements = { ...defaultPlacements(layout, 3), L: { kind: 'bed', azimuth: -23, distance: 2 }, R: { kind: 'bed', azimuth: 30, distance: 4 } }
      for (const def of layout.speakers) {
        if (def.kind !== 'top') continue
        const ref = topReferenceOf(def, placements, H)!
        expect(ref.referenceSpeaker).toBe(def.side < 0 ? 'L' : 'R')
        expect(ref.right).toBeCloseTo(def.side < 0 ? -2 * Math.sin(toRad(23)) : 2)
        expect(ref.fwd).toBeCloseTo(H / Math.tan(toRad(def.elevation.ideal)))
      }
    }
  })
  it('kąt boczny i linia L/R przyciągają niezależnie, a poza zasięgiem ruch pozostaje precyzyjny', () => {
    for (const layout of [l512, l514]) for (const def of layout.speakers) {
      if (def.kind !== 'top') continue
      const placements = defaultPlacements(layout, 3)
      const ref = topReferenceOf(def, placements, H)!
      const closeFwd = H / Math.tan(toRad(def.elevation.ideal + 1))
      const farFwd = H / Math.tan(toRad(def.elevation.ideal + 4))
      const nearRight = ref.right + 0.02
      const farRight = ref.right + def.side * 0.4
      expect(snapReference(def, placements, closeFwd, nearRight, H, 0.05)).toEqual({ fwd: ref.fwd, right: ref.right })
      expect(snapReference(def, placements, closeFwd, farRight, H, 0.05)).toEqual({ fwd: ref.fwd, right: farRight })
      expect(snapReference(def, placements, farFwd, nearRight, H, 0.05)).toEqual({ fwd: farFwd, right: ref.right })
      expect(snapReference(def, placements, farFwd, farRight, H, 0.05)).toEqual({ fwd: farFwd, right: farRight })
    }
  })
  it('poprawny kąt boczny nie ukrywa błędnego rozstawu w odczytach', () => {
    const placements = defaultPlacements(l514, 3)
    const top = placements.TFL
    if (top.kind !== 'top') throw new Error('TFL')
    placements.TFL = { ...top, lateral: top.lateral - 1 }
    const readout = speakerReadouts(sourcesOf(l514, placements)).find((r) => r.def.id === 'TFL')!
    expect(readout.angle).toBeCloseTo(45)
    expect(readout.topReference!.deviation).toBeCloseTo(-1)
  })
  it('snap do wzorca zachowuje promień i stronę bed, a poza tolerancją nie przesuwa', () => {
    for (const id of ['L', 'R', 'C', 'Ls', 'Rs']) {
      const def = l514.speakers.find((s) => s.id === id)!
      if (def.kind !== 'bed') throw new Error(id)
      const target = def.azimuth.ideal * (def.side || 1)
      const input = { fwd: 3 * Math.cos(toRad(target + 1)), right: 3 * Math.sin(toRad(target + 1)) }
      const snapped = snapIdeal(def, input.fwd, input.right, H)
      expect(Math.hypot(snapped.fwd, snapped.right)).toBeCloseTo(3)
      expect(snapped.fwd).toBeCloseTo(3 * Math.cos(toRad(target)))
      expect(snapped.right).toBeCloseTo(3 * Math.sin(toRad(target)))
      const far = { fwd: 3 * Math.cos(toRad(target + 3)), right: 3 * Math.sin(toRad(target + 3)) }
      expect(snapIdeal(def, far.fwd, far.right, H)).toEqual(far)
    }
  })
  it('snap sufitowych zachowuje rozstaw boczny, działa z przodu i z tyłu', () => {
    for (const layout of [l512, l514]) for (const def of layout.speakers) {
      if (def.kind !== 'top') continue
      const right = def.side * 1.1
      const snapped = snapIdeal(def, H / Math.tan(toRad(def.elevation.ideal + 1)), right, H)
      expect(snapped.fwd).toBeCloseTo(H / Math.tan(toRad(def.elevation.ideal)))
      expect(snapped.right).toBe(right)
      const far = { fwd: H / Math.tan(toRad(def.elevation.ideal + 3)), right }
      expect(snapIdeal(def, far.fwd, far.right, H)).toEqual(far)
    }
  })
  it('przelicza plan <-> układ lokalny dla każdego obrotu', () => {
    for (let k = 0; k < 8; k++) {
      const h = toRad(45 * k)
      const p = localToPlan({ fwd: 2, right: -1.5 }, { x: 100, y: 50 }, h, 80)
      const l = planToLocal(p, { x: 100, y: 50 }, h, 80)
      expect(l.fwd).toBeCloseTo(2)
      expect(l.right).toBeCloseTo(-1.5)
    }
  })
  it('patrząc na wschód planu prawa strona jest na dole', () => {
    const p = localToPlan({ fwd: 0, right: 1 }, { x: 0, y: 0 }, 0, 100)
    expect(p.x).toBeCloseTo(0)
    expect(p.y).toBeCloseTo(100)
  })
  it('żadne przesunięcie nie wyprowadza głośnika poza kąty ani na drugą stronę', () => {
    for (const layout of LAYOUTS)
      for (const def of layout.speakers)
        for (let f = -5; f <= 5; f += 0.5)
          for (let r = -5; r <= 5; r += 0.5) {
            const p = constrain(def, f, r, H)
            if (p.kind === 'bed' && def.kind === 'bed') {
              expect(p.azimuth * (def.side || 1)).toBeGreaterThanOrEqual(reach(def).min)
              expect(p.azimuth * (def.side || 1)).toBeLessThanOrEqual(reach(def).max)
              expect(p.distance).toBeGreaterThanOrEqual(0.5)
            }
            if (p.kind === 'top' && def.kind === 'top') {
              expect(p.elevation).toBeGreaterThanOrEqual(def.elevation.min)
              expect(p.elevation).toBeLessThanOrEqual(def.elevation.max)
              expect(Math.sign(p.lateral)).toBe(def.side)
            }
          }
  })
  it('pozycja wewnątrz zakresu pozostaje bez zmian', () => {
    const def = l514.speakers.find((s) => s.id === 'R')!
    const l = placementToLocal(constrain(def, 3, 1.5, H), H)
    expect(l.fwd).toBeCloseTo(3)
    expect(l.right).toBeCloseTo(1.5)
  })
  it('symetria odbija ruch, a bez niej drugi głośnik stoi', () => {
    const p = defaultPlacements(l514, 3)
    const on = movePlacement(l514, p, 'L', 2.5, -1.2, H, true)
    expect(bed(on, 'R').azimuth).toBeCloseTo(-bed(on, 'L').azimuth)
    expect(bed(on, 'R').distance).toBeCloseTo(bed(on, 'L').distance)
    expect(movePlacement(l514, p, 'L', 2.5, -1.2, H, false).R).toBe(p.R)
  })
  it('symetria trzyma wszystkie głośniki sufitowe w liniach równoległych do osi, bez zmiany ich kątów', () => {
    const p = defaultPlacements(l514, 3)
    const on = movePlacement(l514, p, 'TFL', 1.2, -0.9, H, true)
    const top = (id: string) => placementToLocal(on[id], H)
    expect(top('TRL').right).toBeCloseTo(-0.9)
    expect(top('TFR').right).toBeCloseTo(0.9)
    expect(top('TRR').right).toBeCloseTo(0.9)
    expect(top('TFR').fwd).toBeCloseTo(1.2)
    expect(top('TRL').fwd).toBeCloseTo(placementToLocal(p.TRL, H).fwd)
    expect(movePlacement(l514, p, 'TFL', 1.2, -0.9, H, false).TRL).toBe(p.TRL)
  })
  it('tylko centralny można odsunąć poza kąt Dolby, najwyżej do 22° w każdą stronę', () => {
    for (const l of LAYOUTS)
      for (const s of l.speakers)
        if (s.kind === 'bed') expect(reach(s)).toMatchObject(s.id === 'C' ? { min: -22, max: 22 } : { min: s.azimuth.min, max: s.azimuth.max })
    const at = (right: number) => placementToLocal(movePlacement(l514, defaultPlacements(l514, 3), 'C', 3, right, H, true).C, H)
    expect(at(-1).right).toBeCloseTo(-1)
    expect(at(-1).fwd).toBeCloseTo(3)
    expect(at(3).right / at(3).fwd).toBeCloseTo(Math.tan(toRad(22)))
  })
  it('centralny przyciąga się do osi zestawu i do środka telewizora', () => {
    expect(snapCenter(0.05, 1, 0.1)).toBe(0)
    expect(snapCenter(0.95, 1, 0.1)).toBe(1)
    expect(snapCenter(0.5, 1, 0.1)).toBe(0.5)
    expect(snapCenter(0.12, 0.2, 0.1)).toBe(0.2)
    expect(snapCenter(0.05, null, 0.1)).toBe(0)
  })
  it('przyciąga prawie prostopadłe odcinki', () => {
    expect(snapOrtho({ x: 0, y: 0 }, { x: 100, y: 2 }, 3)).toEqual({ x: 100, y: 0 })
    expect(snapOrtho({ x: 0, y: 0 }, { x: 100, y: 20 }, 3)).toEqual({ x: 100, y: 20 })
  })
})

describe('model akustyczny', () => {
  const src = sourcesOf(l514, defaultPlacements(l514, 3))

  it('po kalibracji punkt odsłuchu ma komplet punktów', () => {
    for (const l of LAYOUTS) {
      const q = createEvaluator(l, sourcesOf(l, defaultPlacements(l, 3)), true)(0, 0)
      // Atmos Enabled na wysokości uszu: odbicie przewyższa przeciek o ok. 5 dB, mniej niż 6 dB z badań Lee
      // (reflection.test.ts), więc nawet główne miejsce ma „dobrze”. Pozostałe części są pełne.
      expect(q.level).toBe(hasKind(l, 'reflected') ? 3 : 4)
      for (const [id, part] of Object.entries(q.parts)) if (id !== 'reflection') expect(part.level, `${l.id} ${id}`).toBe(4)
      expect(q.margin).toBeCloseTo(1)
    }
  })
  it('ocena maleje z odsunięciem w bok i jest symetryczna', () => {
    const e = createEvaluator(l514, src, true)
    const s = [0, 0.5, 1, 1.5, 2].map((r) => e(0, r))
    for (let i = 1; i < s.length; i++) {
      expect(s[i].level).toBeLessThanOrEqual(s[i - 1].level)
      expect(s[i].parts.surround!.value).toBeGreaterThan(s[i - 1].parts.surround!.value)
    }
    expect(s.at(-1)!.level).toBeLessThan(4)
    expect(e(0.1, 0.5).level).toBe(e(0.1, -0.5).level)
    expect(e(0.1, 0.5).parts.surround!.value).toBeCloseTo(e(0.1, -0.5).parts.surround!.value)
  })
  it('największe opóźnienie w parach L–C i C–R zgadza się z ręcznym rachunkiem', () => {
    // L/R: ±26°, 3 m; słuchacz 0,5 m w prawo
    const dL = Math.hypot(3 * Math.cos(toRad(26)), 3 * Math.sin(toRad(26)) + 0.5)
    const dR = Math.hypot(3 * Math.cos(toRad(26)), 3 * Math.sin(toRad(26)) - 0.5)
    const dC = Math.hypot(3, 0.5)
    expect(createEvaluator(l514, src, true)(0, 0.5).frontDelayMs).toBeCloseTo((Math.max(dL - dC, dC - dR) / 343) * 1000, 5)
  })
  it('spadek poziomu: 6 dB na podwojenie odległości', () => {
    const p = { ...defaultPlacements(l512, 4) }
    p.C = { kind: 'bed', azimuth: 0, distance: 2 }
    const r = speakerReadouts(sourcesOf(l512, p)).find((x) => x.def.id === 'C')!
    expect(r.trimDb).toBeCloseTo(-6.02, 1)
    expect(r.delayMs).toBeCloseTo((2 / 343) * 1000, 2)
  })
  it('bez kalibracji nierówne odległości psują punkt odsłuchu', () => {
    const p = movePlacement(l514, defaultPlacements(l514, 3), 'L', 1.8, -0.9, H, false)
    expect(createEvaluator(l514, sourcesOf(l514, p), true)(0, 0).level).toBe(4)
    expect(createEvaluator(l514, sourcesOf(l514, p), false)(0, 0).margin).toBeLessThan(0)
  })
  it('obszar poprawny dla typowego salonu ma rozmiar zgodny z EBU (promień do ok. 0,8 m)', () => {
    // 2.1 bez głośnika centralnego ma dużo węższy obszar: stereo.test.ts.
    for (const l of LAYOUTS.filter((x) => x.id !== '2.1')) {
      const g = computeGrid(l, sourcesOf(l, defaultPlacements(l, 3)), true)
      expect(g.validWidth / 2).toBeGreaterThan(0.3)
      expect(g.validWidth / 2).toBeLessThan(1)
      expect(validContour(g).length).toBeGreaterThan(10)
    }
  })
  it('przysunięcie surroundów zmniejsza obszar', () => {
    const p = defaultPlacements(l514, 3)
    const near: Placements = { ...p, Ls: { kind: 'bed', azimuth: -115, distance: 1 }, Rs: { kind: 'bed', azimuth: 115, distance: 1 } }
    const area = (x: Placements) => computeGrid(l514, sourcesOf(l514, x), true).validArea
    expect(area(near)).toBeLessThan(area(p))
  })
  it('odsunięcie centralnego zmniejsza dokładność obrazu, ale nie zmienia oceny otoczenia i sufitu', () => {
    const p = defaultPlacements(l514, 3)
    const at = (deg: number) => {
      const s = sourcesOf(l514, { ...p, C: { kind: 'bed', azimuth: deg, distance: 3 } })
      return { e: createEvaluator(l514, s, true), area: computeGrid(l514, s, true).validArea }
    }
    const base = at(0)
    expect(at(5).e(0, 0).margin).toBeCloseTo(0.5)
    expect(at(10).e(0, 0).margin).toBeCloseTo(0)
    expect(at(-5).area).toBeCloseTo(at(5).area, 1)
    expect(at(5).area).toBeLessThanOrEqual(base.area)
    expect(at(10).area).toBeLessThan(base.area)
    for (const right of [-1.5, -0.6, 0, 0.6, 1.5]) for (const id of ['surround', 'top'] as const)
      expect(at(18).e(0.4, right).parts[id]).toEqual(base.e(0.4, right).parts[id])
  })
  it('subwoofer nie wpływa na mapę', () => {
    const p = defaultPlacements(l514, 3)
    const e = (x: Placements) => createEvaluator(l514, sourcesOf(l514, x), true)(0.3, 0.3)
    expect(e({ ...p, SW: { kind: 'sub', fwd: -2, right: 2 } })).toEqual(e(p))
  })
})
