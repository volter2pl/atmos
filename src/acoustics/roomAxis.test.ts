import { describe, expect, it } from 'vitest'
import { roomAxis, toDeg } from './geometry'

/** Kierunek osi [°] w układzie planu: 0 = w prawo, 90 = w dół, 180 = w lewo, -90 = w górę. */
const axis = (tv: { x: number; y: number }, listener: { x: number; y: number }) => Math.round(toDeg(roomAxis(tv, listener)))

describe('oś zestawu równo z rzutem', () => {
  const seat = { x: 0, y: 0 }
  it('telewizor po prawej, lewej, na górze i na dole planu', () => {
    expect(axis({ x: 3, y: 0 }, seat)).toBe(0)
    expect(axis({ x: -3, y: 0 }, seat)).toBe(180)
    expect(axis({ x: 0, y: -3 }, seat)).toBe(-90)
    expect(axis({ x: 0, y: 3 }, seat)).toBe(90)
  })
  it('kanapa z boku telewizora nie przekrzywia osi', () => {
    // 1 m w bok przy 3 m odległości to ok. 18°: oś zostaje prostopadła do ściany z telewizorem
    expect(axis({ x: 3, y: 1 }, seat)).toBe(0)
    expect(axis({ x: 3, y: -1 }, seat)).toBe(0)
    expect(axis({ x: -1, y: -3 }, seat)).toBe(-90)
    expect(axis({ x: -3, y: 0.8 }, seat)).toBe(180)
    expect(axis({ x: -3, y: -0.8 }, seat)).toBe(180)
  })
  it('zawsze daje oś w pionie albo poziomie, także gdy telewizor jest mocno z boku', () => {
    expect(axis({ x: 3, y: 1.3 }, seat)).toBe(0)
    expect(axis({ x: 3, y: 2.5 }, seat)).toBe(0)
    expect(axis({ x: 2.5, y: 3 }, seat)).toBe(90)
    expect(axis({ x: -2.6, y: -3 }, seat)).toBe(-90)
  })
  it('jest niezależna od miejsca na planie', () => {
    expect(roomAxis({ x: 503, y: 101 }, { x: 500, y: 400 })).toBeCloseTo(roomAxis({ x: 3, y: -299 }, { x: 0, y: 0 }), 12)
  })
})
