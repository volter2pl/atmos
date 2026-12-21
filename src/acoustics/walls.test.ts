import { describe, expect, it } from 'vitest'
import { defaultPlacements, heightAboveEars, placementToLocal } from './geometry'
import { LAYOUTS } from './layouts'
import { computeGrid } from './model'
import {
  alignCorner, CLEARANCE, closedRooms, fitToWalls, insidePolygon, isBlocked, moveWallSegment, pointToward, polygonArea, polygonLabelPoint, toSegments, wallDistances, type Segment, type Wall,
} from './walls'

const seg = (f1: number, r1: number, f2: number, r2: number): Segment => ({ a: { fwd: f1, right: r1 }, b: { fwd: f2, right: r2 } })
// Pokój: przód 3,2 m, boki 2 i 3 m, tył 1,2 m
const ROOM = [seg(3.2, -2, 3.2, 3), seg(3.2, 3, -1.2, 3), seg(-1.2, 3, -1.2, -2), seg(-1.2, -2, 3.2, -2)]
const H = heightAboveEars(2.6, 1.2)

describe('ściany', () => {
  it('przelicza linię łamaną z planu na metry słuchacza', () => {
    const w: Wall = { id: 1, points: [{ x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] }
    const s = toSegments([w], { x: 0, y: 0 }, 0, 50)
    expect(s).toHaveLength(2)
    expect(s[0].a.fwd).toBeCloseTo(2)
    expect(s[1].b.right).toBeCloseTo(2)
  })
  it('wykrywa głośnik za ścianą, ale nie za otworem w otwartej linii', () => {
    expect(isBlocked({ fwd: -1.3, right: 0 }, ROOM)).toBe(true)
    expect(isBlocked({ fwd: 2, right: 1 }, ROOM)).toBe(false)
    expect(isBlocked({ fwd: 0, right: 5 }, [seg(3, 3, 1, 3)])).toBe(false)
  })
  it('mierzy prostopadle do dwóch różnych ścian', () => {
    const d = wallDistances({ fwd: 2.8, right: -1 }, ROOM)
    expect(d.map((x) => +x.distance.toFixed(3))).toEqual([0.4, 1])
  })
  it('nie mierzy przez ścianę', () => {
    const d = wallDistances({ fwd: 0, right: 0 }, [seg(-1, 1, 1, 1), seg(-1, 2, 1, 2)])
    expect(d).toHaveLength(1)
    expect(d[0].distance).toBeCloseTo(1)
  })
  it('dosuwa wszystkie głośniki do pokoju, zachowując kąty Dolby, odstęp i symetrię', () => {
    for (const layout of LAYOUTS) {
      const fitted = fitToWalls(layout, defaultPlacements(layout, 3), ROOM, 2.6, 1.2, true)
      for (const def of layout.speakers) {
        const p = fitted[def.id]
        const pos = placementToLocal(p, H)
        expect(isBlocked(pos, ROOM), def.id).toBe(false)
        expect(wallDistances(pos, ROOM)[0].distance).toBeGreaterThanOrEqual(CLEARANCE - 1e-6)
        if (def.kind === 'top' && p.kind === 'top') {
          expect(p.elevation).toBeGreaterThanOrEqual(def.elevation.min)
          expect(p.elevation).toBeLessThanOrEqual(def.elevation.max)
        }
        if (def.mirror) {
          const m = placementToLocal(fitted[def.mirror], H)
          expect(m.right).toBeCloseTo(-pos.right)
          expect(m.fwd).toBeCloseTo(pos.fwd)
        }
      }
    }
  })
  it('nie rusza głośników, które się mieszczą, także niesymetrycznych', () => {
    const l = LAYOUTS[0]
    const p = { ...defaultPlacements(l, 1.2), L: { kind: 'bed' as const, azimuth: -23, distance: 2 } }
    expect(fitToWalls(l, p, ROOM, 2.6, 1.2, true)).toEqual(p)
    expect(fitToWalls(l, p, [], 2.6, 1.2, true)).toBe(p)
  })
  it('ucina mapę i wymiary obszaru na ścianie', () => {
    const l = LAYOUTS[0]
    const p = defaultPlacements(l, 3)
    const src = l.speakers.map((def) => ({ def, pos: placementToLocal(p[def.id], H) }))
    const wall = [seg(-3, 0.3, 3, 0.3)]
    const free = computeGrid(l, src, true)
    const cut = computeGrid(l, src, true, (f, r) => !isBlocked({ fwd: f, right: r }, wall))
    expect(cut.validArea).toBeLessThan(free.validArea)
    expect(cut.validWidth).toBeCloseTo(free.validWidth / 2 + 0.3, 1)
  })
})

describe('rysowanie ścian', () => {
  it('odkłada wpisaną długość w kierunku myszy', () => {
    expect(pointToward({ x: 100, y: 100 }, { x: 103, y: 104 }, 50)).toEqual({ x: 130, y: 140 })
    expect(pointToward({ x: 1, y: 1 }, { x: 1, y: 1 }, 50)).toBeNull()
  })
  it('wyrównuje do innych narożników, a na pustym arkuszu zaokrągla długość', () => {
    const corners = [{ x: 100, y: 100 }, { x: 523, y: 100 }]
    // Długość liczona od poprzedniego narożnika, a nie od kratki.
    expect(alignCorner({ x: 523, y: 412 }, corners[1], corners, 10, 5)).toEqual({ point: { x: 523, y: 410 }, guides: [] })
    expect(alignCorner({ x: 523, y: 412 }, corners[1], corners, 10, null).point).toEqual({ x: 523, y: 412 })
    // Czwarty narożnik staje równo z pierwszym, więc pokój da się zamknąć prostą ścianą.
    expect(alignCorner({ x: 107, y: 410 }, { x: 523, y: 410 }, corners, 10, null)).toEqual({ point: { x: 100, y: 410 }, guides: [corners[0]] })
  })
  it('przesunięta ściana zachowuje kierunek sąsiednich, także skośnych i z innych linii', () => {
    // Trapez: lewy bok skośny (45°), prawy bok to osobna linia.
    const walls: Wall[] = [
      { id: 1, points: [{ x: 0, y: 100 }, { x: 100, y: 0 }, { x: 300, y: 0 }] },
      { id: 2, points: [{ x: 300, y: 0 }, { x: 300, y: 100 }, { x: 0, y: 100 }] },
    ]
    const [a, b] = moveWallSegment(walls, 1, 1, 20)
    expect(a.points[1].x).toBeCloseTo(80)
    expect(a.points[1].y).toBeCloseTo(20)
    expect(a.points[2]).toEqual({ x: 300, y: 20 })
    expect(b.points).toEqual([{ x: 300, y: 20 }, { x: 300, y: 100 }, { x: 0, y: 100 }])
  })
  it('liczy pole pokoju z kilku linii i podpisuje go wewnątrz', () => {
    const L: Wall[] = [
      { id: 1, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 20 }, { x: 20, y: 20 }] },
      { id: 2, points: [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 20, y: 100 }, { x: 20, y: 20 }] },
    ]
    const [room] = closedRooms(L)
    expect(polygonArea(room)).toBe(3600)
    expect(insidePolygon(polygonLabelPoint(room), room)).toBe(true)
    expect(insidePolygon({ x: 60, y: 60 }, room)).toBe(false)
    expect(closedRooms([L[0]])).toEqual([])
  })
})
