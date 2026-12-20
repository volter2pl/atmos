import { beforeEach, describe, expect, it } from 'vitest'
import { parseProject } from '../projectFile'
import { initial, useProject } from '../store'
import { API_VERSION, AtmosError, createApi, type Env } from './api'
import { TOPICS } from './help'

/**
 * Test kontraktu API agentów (docs/agent-api.md).
 * Jeśli ten test nie przechodzi po Twojej zmianie, najpewniej złamałeś kontrakt:
 *  - nowe polecenie: dopisz je do COMMANDS (i podnieś wersję pomocniczą w API_VERSION),
 *  - usunięcie, zmiana nazwy, argumentów albo pól wyniku: to zmiana łamiąca – nie rób jej bez wyraźnej decyzji
 *    właściciela projektu i podniesienia wersji głównej.
 */
const COMMANDS = [
  'help', 'status', 'state', 'convert', 'distance', 'undo', 'redo',
  'project.open', 'project.save', 'project.export', 'project.revert', 'project.close',
  'plan.load', 'plan.info', 'plan.save',
  'room.set', 'scale.set', 'tv.set', 'tv.size', 'listener.move',
  'walls.list', 'walls.add', 'walls.remove', 'walls.clear', 'walls.distances',
  'layouts', 'compare', 'layout.select', 'layout.rotate', 'layout.alignToTv',
  'speakers.list', 'speakers.move', 'speakers.place', 'speakers.reset', 'speakers.fit',
  'options.get', 'options.set',
  'people.list', 'people.add', 'people.move', 'people.rename', 'people.remove',
  'measures.list', 'measures.add', 'measures.remove',
  'evaluate', 'probe', 'map', 'preview',
  'ui.goto',
]

const saved: string[] = []
const env: Env = {
  kind: 'node',
  openProject: async (source) => parseProject(typeof source === 'string' ? source : JSON.stringify(source)),
  saveProject: async (json) => { saved.push(json); return 'pamięć' },
}
const atmos = createApi(env)

/** Pokój 5 × 4 m na planie 1000 × 800 px, 200 px na metr: telewizor przy górnej ścianie, kanapa 3 m od niego. */
async function room() {
  useProject.setState({ ...initial, plan: { blob: new Blob([new Uint8Array(8)], { type: 'image/png' }), width: 1000, height: 800, pages: 1 }, step: 'height' })
  atmos.scale.set({ px: 0, py: 0 }, { px: 1000, py: 0 }, 500)
  atmos.walls.add([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], { closed: true })
  atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 2.5, y: 3.1 })
}

beforeEach(async () => {
  useProject.getState().restart()
  await room()
})

describe('kontrakt API agentów', () => {
  it('ma dokładnie te polecenia i każde jest opisane w helpie', () => {
    expect(atmos.commands).toEqual(COMMANDS)
    const help = atmos.help()
    for (const name of COMMANDS) {
      expect(help).toContain(`atmos.${name}(`)
      expect(atmos.help(name)).not.toMatch(/^Nie znam/)
    }
    for (const t of Object.keys(TOPICS)) expect(atmos.help(t)).toBe(TOPICS[t])
    expect(atmos.version).toBe(API_VERSION)
    expect(API_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('przeprowadza projekt od skali do oceny w metrach', () => {
    expect(atmos.status()).toMatchObject({ scale: true, tv: true, listener: true, layout: null, ready: false })
    expect(atmos.state()).toMatchObject({
      plan: { widthPx: 1000, heightPx: 800, widthM: 5, heightM: 4 },
      tv: { at: { x: 2.5, y: 0.1, fwd: 3, right: 0 }, distance: 3 },
      listener: { x: 2.5, y: 3.1, fwd: 0, right: 0 },
      heading: { deg: 270, toTvDeg: 270, rotationSteps: 0 },
      wallBounds: { minX: 0, minY: 0, maxX: 5, maxY: 4 },
    })
    const speakers = atmos.layout.select('5.1.4')
    expect(speakers.map((s: { id: string }) => s.id)).toEqual(['C', 'L', 'R', 'Ls', 'Rs', 'SW', 'TFL', 'TFR', 'TRL', 'TRR'])
    expect(atmos.status()).toMatchObject({ ready: true, step: 'design' })

    const e = atmos.evaluate()
    expect(Object.keys(e)).toEqual(['layout', 'calibrated', 'summary', 'seats', 'sweetSpot', 'warnings'])
    expect(Object.keys(e.summary)).toEqual(['worst', 'mean', 'seats', 'warnings'])
    expect(e.seats[0]).toMatchObject({ id: 0, name: 'Główne miejsce', blocked: false, level: expect.any(Number), rating: expect.any(String) })
    for (const k of ['weakest', 'parts', 'reason', 'frontDelayMs', 'margin', 'suggestion']) expect(e.seats[0]).toHaveProperty(k)
    expect(Object.keys(e.seats[0].parts).sort()).toEqual(['dialog', 'screen', 'surround', 'top'])
    expect(e.sweetSpot.area).toBeGreaterThan(0)
    for (const w of e.warnings) expect(w).toMatchObject({ code: expect.any(String), message: expect.any(String) })
    expect(atmos.map()).toContain('@')
  })

  it('przyjmuje punkty w metrach planu, układzie słuchacza i pikselach', () => {
    const a = atmos.convert({ fwd: 1, right: 0.5 })
    expect(a).toMatchObject({ x: 3, y: 2.1, fwd: 1, right: 0.5, px: { x: 600, y: 420 } })
    expect(atmos.convert({ px: 600, py: 420 })).toEqual(a)
    expect(atmos.convert({ x: 3, y: 2.1 })).toEqual(a)
    expect(atmos.distance('listener', 'tv').distance).toBe(3)
    expect(() => atmos.convert({ a: 1 })).toThrow(AtmosError)
  })

  it('blokuje kąty Dolby, przesuwa parę przy symetrii i cofa każde polecenie osobno', () => {
    atmos.layout.select('5.1.2')
    const res = atmos.speakers.move('L', { azimuth: 45 })
    expect(res).toMatchObject({ clamped: true, alsoMoved: ['R'], speaker: { angle: 30 } })
    atmos.speakers.move('Ls', { distance: 2 })
    atmos.undo()
    expect(atmos.speakers.list().find((s: { id: string }) => s.id === 'L').angle).toBe(30)
    atmos.undo()
    expect(atmos.speakers.list().find((s: { id: string }) => s.id === 'L').angle).toBe(26)
    expect(() => atmos.speakers.move('TML', { azimuth: 10 })).toThrow(/sufitowych|wysokości uszu/)
    expect(() => atmos.speakers.move('X', { fwd: 1, right: 1 })).toThrow(AtmosError)
  })

  it('preview i compare niczego nie zmieniają ani nie zostawiają w historii', () => {
    atmos.layout.select('5.1.2')
    const before = JSON.stringify(atmos.state())
    const undoable = atmos.status().canUndo
    const mean = atmos.preview((a: typeof atmos) => { a.speakers.move('Ls', { distance: 1 }); a.layout.select('5.1.4'); return a.evaluate().summary.mean })
    expect(typeof mean).toBe('number')
    const cmp = atmos.compare()
    expect(cmp.map((c: { layout: string }) => c.layout)).toEqual(['5.1.2', '5.1.4'])
    expect(JSON.stringify(atmos.state())).toBe(before)
    expect(atmos.status().canUndo).toBe(undoable)
    atmos.undo()
    expect(atmos.state().layout).toBe(null)
  })

  it('obsługuje osoby, miarki i ściany', () => {
    atmos.layout.select('5.1.4')
    const p = atmos.people.add({ fwd: 0, right: 0.6 }, 'Ania')
    expect(p).toMatchObject({ id: 1, name: 'Ania', at: { fwd: 0, right: 0.6 } })
    atmos.people.move(1, { fwd: -0.5, right: 0.6 })
    expect(atmos.evaluate().seats.map((s: { id: number }) => s.id).sort()).toEqual([0, 1])
    const m = atmos.measures.add('Ls', { wall: { x: 0, y: 2 } })
    expect(m).toMatchObject({ a: 'Ls', b: 'wall', axis: 'wall' })
    const ls = atmos.speakers.list().find((s: { id: string }) => s.id === 'Ls')
    expect(m.length).toBeCloseTo(ls.at.x, 3) // lewa ściana leży na x = 0
    expect(atmos.walls.distances({ fwd: 0, right: 0 })[0].distance).toBeCloseTo(0.9, 3)
    atmos.walls.clear()
    expect(atmos.state().walls).toEqual([])
  })

  it('zapisuje projekt, który da się z powrotem otworzyć', async () => {
    atmos.layout.select('5.1.4')
    atmos.speakers.move('Ls', { distance: 2.2 })
    await atmos.project.save()
    const before = atmos.speakers.list()
    useProject.getState().restart()
    expect(atmos.status().plan).toBe(false)
    await atmos.project.open(saved.at(-1)!)
    expect(atmos.speakers.list()).toEqual(before)
  })
})
