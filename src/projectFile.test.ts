import { describe, expect, it } from 'vitest'
import { defaultPlacements } from './acoustics/geometry'
import { getLayout } from './acoustics/layouts'
import { parseProject, ProjectFileError, projectFileName, serializeProject } from './projectFile'
import { initial, type Project } from './store'

const bytes = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7) % 256)
const project: Project = {
  ...initial, step: 'design', fileName: 'Mój salon.pdf', ceiling: 2.75, tvInches: 85,
  plan: { blob: new Blob([bytes], { type: 'image/png' }), width: 4000, height: 2800, pages: 1 },
  ruler: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } }, rulerCm: 300, tv: { x: 900, y: 500 }, listener: { x: 500, y: 500 },
  heading: 0.5, rotation: 3, layoutId: '5.1.4', placements: defaultPlacements(getLayout('5.1.4')!, 3.4), symmetric: false, tvFollows: true, showPeople: false, viewRotation: 2,
  walls: [{ id: 2, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }],
  measures: [{ id: 1, a: { speaker: 'L' }, b: { point: { x: 5, y: 0 }, wall: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }, axis: 'wall' }],
  furniture: [{ id: 1, name: 'Kanapa', at: { x: 500, y: 520 }, width: 220, depth: 90 }],
  people: [{ id: 1, name: 'Ania', at: { x: 420, y: 500 } }, { id: 3, name: '', at: { x: 580, y: 500 } }],
}
const edited = async (f: (d: any) => void) => {
  const d = JSON.parse(await serializeProject(project))
  f(d)
  return parseProject(JSON.stringify(d))
}

describe('plik projektu', () => {
  it('pamięta wyłączenie snapa, a starsze projekty mają go domyślnie włączonego', async () => {
    expect((await edited((d) => { d.settings.angleSnap = false })).angleSnap).toBe(false)
    expect((await edited((d) => { delete d.settings.angleSnap })).angleSnap).toBe(true)
  })
  it('eksport i import odtwarzają cały projekt razem z obrazem planu', async () => {
    const back = parseProject(await serializeProject(project))
    const { plan, placements, ...rest } = back
    const { plan: plan0, placements: placements0, ...rest0 } = project
    expect(rest).toEqual(rest0)
    expect(new Uint8Array(await plan!.blob.arrayBuffer())).toEqual(bytes)
    expect(plan).toMatchObject({ width: plan0!.width, height: plan0!.height })
    for (const [id, p] of Object.entries(placements0))
      for (const [k, v] of Object.entries(p))
        if (typeof v === 'number') expect((placements[id] as unknown as Record<string, number>)[k]).toBeCloseTo(v, 9)
  })
  it('odrzuca obce, uszkodzone i nowsze pliki', async () => {
    for (const t of ['', 'x', '[]', 'null', '{"a":1}']) expect(() => parseProject(t)).toThrow(ProjectFileError)
    await expect(edited((d) => { d.version = 99 })).rejects.toThrow(/nowszej wersji/)
    expect((await edited((d) => { delete d.settings.viewRotation })).viewRotation).toBe(0)
    expect((await edited((d) => { d.settings.viewRotation = 7 })).viewRotation).toBe(0)
    expect((await edited((d) => { d.settings.viewRotation = -1 })).viewRotation).toBe(3)
    await expect(edited((d) => { d.plan.data = '***' })).rejects.toThrow(ProjectFileError)
    await expect(edited((d) => { d.plan.type = 'image/svg+xml' })).rejects.toThrow(ProjectFileError)
    await expect(edited((d) => { delete d.settings })).rejects.toThrow(ProjectFileError)
  })
  it('otwiera starsze pliki bez osób i odrzuca błędne osoby', async () => {
    expect((await edited((d) => { delete d.settings.people })).people).toEqual([])
    const p = await edited((d) => {
      d.settings.people = [
        { id: 1, name: 'x'.repeat(500), at: { x: 1, y: 2 } }, { id: 1, name: 'duplikat', at: { x: 3, y: 4 } },
        { id: 2, name: 7, at: { x: 5, y: 6 } }, { id: 4, name: 'a', at: { x: 'b' } }, null,
      ]
    })
    expect(p.people).toEqual([{ id: 1, name: 'x'.repeat(30), at: { x: 1, y: 2 } }, { id: 2, name: '', at: { x: 5, y: 6 } }])
    expect((await edited((d) => { d.settings.people = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: '', at: { x: i, y: 0 } })) })).people).toHaveLength(12)
  })
  it('starsze pliki bez trybu i z błędnym trybem otwierają się dla filmu', async () => {
    expect((await edited((d) => { delete d.settings.mode })).mode).toBe('film')
    expect((await edited((d) => { d.settings.mode = 'auto' })).mode).toBe('film')
    expect((await edited((d) => { d.settings.mode = 'stereo' })).mode).toBe('stereo')
  })
  it('otwiera starsze pliki bez mebli i odrzuca błędne meble', async () => {
    expect((await edited((d) => { delete d.settings.furniture })).furniture).toEqual([])
    const bad = await edited((d) => { d.settings.furniture.push({ id: 1, at: { x: 1, y: 1 }, width: 5, depth: 5 }, { id: 2, at: { x: 1, y: 1 }, width: -5, depth: 5 }, null) })
    expect(bad.furniture).toEqual(project.furniture)
  })
  it('nie pozwala wyjść poza kąty Dolby i zastępuje błędne wartości', async () => {
    const p = await edited((d) => {
      d.settings.placements.L.azimuth = -80
      d.settings.placements.TFL = { kind: 'top', elevation: 'x' }
      d.settings.ceiling = -3
      d.settings.walls.push({ id: 3, points: [{ x: 'a', y: 1 }, null] })
      d.settings.measures.push({ id: 9, a: null })
    })
    expect(p.placements.L).toMatchObject({ azimuth: -30 })
    expect(p.placements.TFL).toMatchObject({ kind: 'top' })
    expect(p.ceiling).toBe(initial.ceiling)
    expect(p.walls).toHaveLength(1)
    expect(p.measures).toHaveLength(1)
  })
  it('otwiera niedokończony projekt na kroku, w którym brakuje danych', async () => {
    expect((await edited((d) => { d.settings.rulerCm = null })).step).toBe('scale')
    expect((await edited((d) => { d.settings.tv = null })).step).toBe('tv')
    // Dawny osobny krok wysokości: dziś to część kroku pokoju.
    expect((await edited((d) => { d.settings.step = 'height' })).step).toBe('walls')
    expect((await edited((d) => { d.settings.step = 'height'; d.settings.rulerCm = null })).step).toBe('scale')
    expect((await edited((d) => { d.settings.step = 'import' })).step).toBe('design')
  })
  it('tworzy bezpieczną nazwę pliku', () => {
    expect(projectFileName('Mój salon.pdf')).toBe('Mój salon.atmos.json')
    expect(projectFileName('a/b:c.png')).toBe('a_b_c.atmos.json')
    expect(projectFileName('')).toBe('projekt.atmos.json')
  })
})
