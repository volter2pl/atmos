import { describe, expect, it } from 'vitest'
import { dragSide, furnitureGaps, snapToWalls, type Furniture } from './furniture'
import type { Wall } from './acoustics/walls'

// Pokój 500 × 400 z otworem po prawej stronie (y 100–200).
const walls: Wall[] = [{ id: 1, points: [{ x: 500, y: 100 }, { x: 500, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 400 }, { x: 500, y: 400 }, { x: 500, y: 200 }] }]
const box = (x: number, y: number, width = 100, depth = 60): Furniture => ({ id: 1, name: '', at: { x, y }, width, depth })
const gaps = (f: Furniture) => Object.fromEntries(furnitureGaps(f, walls).map((g) => [g.side, g.distance]))

describe('meble', () => {
  it('mierzy odstępy od boków, a naprzeciw otworu nic nie pokazuje', () => {
    expect(gaps(box(200, 300))).toEqual({ left: 150, right: 250, top: 270, bottom: 70 })
    expect(gaps(box(200, 150))).toEqual({ left: 150, top: 120, bottom: 220 })
    // Mebel dosunięty do rogu: ściana wzdłuż boku nie udaje przeszkody naprzeciw.
    expect(gaps(box(50, 30))).toEqual({ left: 0, right: 400, top: 0, bottom: 340 })
  })
  it('do skośnej ściany liczy najbliższy punkt', () => {
    const [g] = furnitureGaps(box(200, 300), [{ id: 1, points: [{ x: 300, y: 200 }, { x: 400, y: 400 }] }])
    expect(g.side).toBe('right')
    expect(g.distance).toBeCloseTo(85, 0)
  })
  it('dosuwa się do ściany przy przesuwaniu i rozciąganiu', () => {
    expect(snapToWalls(box(55, 200), walls, 8)).toEqual({ x: 50, y: 200 })
    expect(snapToWalls(box(46, 367), walls, 8)).toEqual({ x: 50, y: 370 })
    expect(snapToWalls(box(65, 200), walls, 8)).toEqual({ x: 65, y: 200 })
    const drag = (by: number) => dragSide(box(200, 300), 'left', by, walls, 8, 5, 5, 2000)
    expect(drag(-33)).toMatchObject({ width: 135, at: { x: 182.5, y: 300 } })
    expect(drag(-145)).toMatchObject({ width: 250, at: { x: 125, y: 300 } })
    // Nie da się przeciągnąć boku na drugą stronę.
    expect(drag(300)).toMatchObject({ width: 5, at: { x: 247.5, y: 300 } })
  })
})
