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
  'project.open', 'project.save', 'project.export', 'project.share', 'project.receive', 'project.revert', 'project.close',
  'plan.load', 'plan.blank', 'plan.info', 'plan.save',
  'room.set', 'scale.set', 'tv.set', 'tv.move', 'tv.size', 'listener.move',
  'walls.list', 'walls.add', 'walls.remove', 'walls.move', 'walls.clear', 'walls.distances',
  'furniture.list', 'furniture.add', 'furniture.move', 'furniture.resize', 'furniture.rename', 'furniture.remove',
  'layouts', 'compare', 'layout.select', 'layout.rotate', 'layout.alignToTv', 'layout.alignToRoom',
  'speakers.list', 'speakers.move', 'speakers.place', 'speakers.height', 'speakers.reset', 'speakers.fit', 'speakers.snap', 'speakers.alignTop',
  'options.get', 'options.set',
  'people.list', 'people.add', 'people.move', 'people.rename', 'people.remove',
  'measures.list', 'measures.add', 'measures.remove',
  'evaluate', 'probe', 'map', 'draw', 'preview',
  'ui.goto', 'view.rotate',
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
  useProject.setState({ ...initial, plan: { blob: new Blob([new Uint8Array(8)], { type: 'image/png' }), width: 1000, height: 800, pages: 1 }, step: 'scale' })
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
    expect(Object.keys(e)).toEqual(['layout', 'calibrated', 'summary', 'seats', 'sweetSpot', 'warnings', 'system', 'mode'])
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

  it('podaje wzorzec, zachowuje precyzję API i granice niezależnie od snapa myszy', () => {
    atmos.layout.select('5.1.4')
    for (const angleSnap of [true, false]) {
      atmos.options.set({ angleSnap })
      expect(atmos.options.get().angleSnap).toBe(angleSnap)
      const moved = atmos.speakers.move('L', { azimuth: 26.4 })
      expect(moved.speaker).toMatchObject({ angle: 26.4, idealAngle: 26, deviationDeg: 0.4, range: [22, 30] })
      expect(atmos.speakers.move('L', { azimuth: 50 }).speaker.angle).toBe(30)
    }
    atmos.speakers.snap('L')
    expect(atmos.speakers.list().find((s: { id: string }) => s.id === 'L').angle).toBe(26)
    atmos.speakers.move('TRL', { elevation: 140, lateral: 1.2 })
    atmos.speakers.snap('TRL')
    expect(atmos.speakers.list().find((s: { id: string }) => s.id === 'TRL').angle).toBe(135)
    expect(() => atmos.speakers.snap('SW')).toThrow(AtmosError)
  })

  it('ustawia oba wymiary sufitowych, a stare speakers.snap zachowuje rozstaw boczny', () => {
    atmos.layout.select('5.1.4')
    atmos.options.set({ symmetric: false })
    atmos.speakers.move('L', { azimuth: 23, distance: 2 })
    atmos.speakers.move('R', { azimuth: 30, distance: 4 })
    atmos.speakers.move('TRL', { elevation: 140, lateral: 2 })
    expect(atmos.speakers.snap('TRL').speaker.placement.lateral).toBe(-2)
    for (const id of ['TFL', 'TFR', 'TRL', 'TRR']) {
      const result = atmos.speakers.alignTop(id).speaker
      expect(result.anglePlane).toBe('side')
      expect(result.deviationDeg).toBe(0)
      expect(result.lateralAlignment).toMatchObject({ referenceSpeaker: id.endsWith('L') ? 'L' : 'R', deviationM: 0, toleranceM: null })
      expect(result.at.right).toBeCloseTo(result.lateralAlignment.idealRightM, 2)
    }
    const before = atmos.speakers.list().find((s: { id: string }) => s.id === 'TFL')
    atmos.speakers.move('L', { distance: 3 })
    const after = atmos.speakers.list().find((s: { id: string }) => s.id === 'TFL')
    expect(after.at).toEqual(before.at)
    expect(after.lateralAlignment.idealRightM).not.toBe(before.lateralAlignment.idealRightM)
    expect(after.lateralAlignment.deviationM).not.toBe(0)
    expect(() => atmos.speakers.alignTop('L')).toThrow(AtmosError)
  })

  it('wzorzec sufitowego nie obchodzi ścian i ograniczeń technicznych', () => {
    atmos.layout.select('5.1.2')
    atmos.speakers.move('L', { distance: 15 })
    const result = atmos.speakers.alignTop('TML').speaker
    expect(result.lateralAlignment.deviationM).toBe(0)
    expect(result.behindWall).toBe(true)
    atmos.speakers.move('L', { azimuth: 22, distance: 0.5 })
    const clamped = atmos.speakers.alignTop('TML')
    expect(clamped.clamped).toBe(true)
    expect(clamped.speaker.lateralAlignment.deviationM).not.toBe(0)
  })

  it('preview i compare niczego nie zmieniają ani nie zostawiają w historii', () => {
    atmos.layout.select('5.1.2')
    const before = JSON.stringify(atmos.state())
    const undoable = atmos.status().canUndo
    const mean = atmos.preview((a: typeof atmos) => { a.speakers.move('Ls', { distance: 1 }); a.layout.select('5.1.4'); return a.evaluate().summary.mean })
    expect(typeof mean).toBe('number')
    const cmp = atmos.compare()
    expect(cmp.map((c: { layout: string }) => c.layout)).toEqual(['5.1.2', '5.1.4', '5.1.4-enabled', '2.1', '5.1.4-hybrid-rear-enabled', '7.1.2'])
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

  it('obsługuje układ z głośnikami Atmos Enabled', () => {
    const list = atmos.layout.select('5.1.4-enabled')
    expect(list.map((s: { id: string }) => s.id)).toEqual(['C', 'L', 'R', 'Ls', 'Rs', 'SW', 'FDL', 'FDR', 'SDL', 'SDR'])
    const fdl = list.find((s: { id: string }) => s.id === 'FDL')
    expect(fdl).toMatchObject({ kind: 'reflected', reflection: { height: 1.2, host: 'L', ratioDb: expect.any(Number), ceilingPoint: { fwd: expect.any(Number) } } })
    // Odległość dla amplitunera: głośnik → sufit → uszy (sufit 2,6 m, uszy 1,2 m).
    expect(fdl.distance).toBeCloseTo(Math.hypot(3, 2.8), 2)
    expect(atmos.layouts().find((l: { id: string }) => l.id === '5.1.4-enabled').speakers.find((s: { id: string }) => s.id === 'SDR')).toMatchObject({ host: 'Rs' })

    const e = atmos.evaluate()
    expect(e.seats[0]).toMatchObject({ level: 3, weakest: 'reflection', parts: { reflection: { unit: 'dB', speaker: expect.any(String) } } })
    expect(e.summary.warnings).not.toContain('low-ceiling')

    const moved = atmos.speakers.move('L', { distance: 2.5 })
    expect(moved.alsoMoved).toEqual(expect.arrayContaining(['R', 'FDL', 'FDR']))
    // Domyślnie przetworniki są wbudowane w głośniki: modułu nie da się odsunąć.
    expect(atmos.options.get().enabledIntegrated).toBe(true)
    const pinned = atmos.speakers.move('FDL', { fwd: 0, right: -5 })
    expect(pinned).toMatchObject({ clamped: true, alsoMoved: [] })
    const at = (id: string) => atmos.speakers.list().find((s: { id: string }) => s.id === id).at
    expect(at('FDL')).toMatchObject({ fwd: at('L').fwd, right: at('L').right })
    // Moduły nakładane: do 0,9 m od głośnika; po powrocie do wbudowanych wracają na głośnik.
    atmos.options.set({ enabledIntegrated: false })
    expect(atmos.speakers.move('FDL', { fwd: 0, right: -5 }).clamped).toBe(true)
    expect(Math.hypot(at('FDL').x - at('L').x, at('FDL').y - at('L').y)).toBeCloseTo(0.9, 3)
    atmos.options.set({ enabledIntegrated: true })
    expect(at('FDL')).toMatchObject({ x: at('L').x, y: at('L').y })

    atmos.speakers.height(1.5)
    expect(atmos.evaluate().summary.warnings).toContain('enabled-too-high')
    expect(() => atmos.speakers.height(1.4, 'L')).toThrow(/Atmos Enabled/)
    atmos.room.set({ ceiling: 4 })
    expect(atmos.evaluate().warnings.find((w: { code: string }) => w.code === 'enabled-ceiling')).toMatchObject({ ceiling: 4 })
    atmos.people.add({ fwd: 2.2, right: -1.4 })
    expect(atmos.evaluate().summary.warnings).toContain('enabled-near-seat')
    atmos.layout.select('5.1.2')
    expect(() => atmos.speakers.height(1.3)).toThrow(/nie ma głośników Atmos Enabled/)
  })

  it('7.1.2: surroundy z boków i z tyłu, a tylne muszą stać za wszystkimi miejscami', () => {
    const l712 = atmos.layouts().find((l: { id: string }) => l.id === '7.1.2')
    expect(l712).toMatchObject({ receiver: null, system: { category: 'immersive', largestGapDeg: 90, reachableGapDeg: 60, coverage: { around: { grade: 2 } } } })
    expect(l712.speakers.find((s: { id: string }) => s.id === 'SBL')).toMatchObject({ kind: 'bed', side: -1, azimuth: { min: 135, ideal: 135, max: 150 } })
    const speakers = atmos.layout.select('7.1.2')
    expect(speakers.map((s: { id: string }) => s.id)).toEqual(['C', 'L', 'R', 'Ls', 'Rs', 'SW', 'SBL', 'SBR', 'TML', 'TMR'])
    const sb = () => atmos.speakers.list().find((s: { id: string }) => s.id === 'SBL')
    // Tylna ściana jest 0,9 m za miejscem: zalecane ustawienie dosuwa SBL/SBR do niej, z kątem 135°.
    expect(sb()).toMatchObject({ angle: 135, idealAngle: 135, range: [135, 150] })
    expect(sb().at.fwd).toBeCloseTo(-0.75, 2)
    expect(atmos.evaluate().summary.warnings).not.toContain('back-not-behind')
    atmos.people.add({ fwd: -0.8, right: 0.4 })
    const w = atmos.evaluate().warnings.find((x: { code: string }) => x.code === 'back-not-behind')
    expect(w).toMatchObject({ speakers: ['SBL', 'SBR'], seats: ['Osoba 1'], message: expect.stringContaining('5.1.2') })
    // Pierścień otoczenia (RP22, parametr 5) z każdego miejsca: osobna skala, bez wpływu na level.
    const main = atmos.evaluate().seats.find((s: { id: number }) => s.id === 0)
    expect(main.ring).toMatchObject({ largestGapDeg: 90, rp22Level: 1 })
    expect(main.ring.gaps.find((g: { widthDeg: number }) => g.widthDeg === 90)).toMatchObject({ between: ['SBR', 'SBL'], direction: 'z tyłu' })
    expect(atmos.probe({ fwd: 0, right: 0 }).ring).toEqual(main.ring)
    atmos.options.set({ mode: 'stereo' })
    expect(atmos.evaluate().summary.warnings).not.toContain('back-not-behind')
    expect(atmos.evaluate().seats[0].ring).toBeNull()
  })

  it('layout.select domyślnie ustawia zalecane pozycje, a z keep zachowuje ustawienie', () => {
    const ls = () => atmos.speakers.list().find((s: { id: string }) => s.id === 'Ls').placement
    atmos.layout.select('5.1.4')
    const ideal = ls()
    atmos.speakers.move('Ls', { azimuth: 112, distance: 2 })
    const moved = ls()
    atmos.layout.select('5.1.2', { keep: true })
    expect(ls()).toEqual(moved)
    atmos.layout.select('5.1.4')
    expect(ls()).toEqual(ideal)
    expect(() => atmos.layout.select('5.1.4', { keep: 1 })).toThrow(/keep/)
  })

  it('obsługuje układ hybrydowy: sufitowe z przodu, Atmos Enabled z tyłu', () => {
    const id = '5.1.4-hybrid-rear-enabled'
    const list = atmos.layout.select(id)
    expect(list.map((s: { id: string }) => s.id)).toEqual(['C', 'L', 'R', 'Ls', 'Rs', 'SW', 'TFL', 'TFR', 'SDL', 'SDR'])
    expect(atmos.layouts().find((l: { id: string }) => l.id === id).receiver).toBe('Top Front + Surround Dolby')
    expect(atmos.layouts().find((l: { id: string }) => l.id === '5.1.4').receiver).toBeNull()
    expect(atmos.speakers.move('TFL', { elevation: 20 })).toMatchObject({ clamped: true })
    expect(atmos.speakers.move('Ls', { distance: 2 }).alsoMoved).toEqual(expect.arrayContaining(['Rs', 'SDL', 'SDR']))
    expect(atmos.speakers.height(1.3).map((s: { id: string }) => s.id)).toEqual(['SDL', 'SDR'])
    expect(() => atmos.speakers.height(1.3, 'TFL')).toThrow(/SDL, SDR/)
    // Uwagi obu rodzajów głośników naraz: niski sufit dla sufitowych i dla odbijających.
    atmos.room.set({ ceiling: 2.2 })
    expect(atmos.evaluate().summary.warnings).toEqual(expect.arrayContaining(['low-ceiling', 'enabled-ceiling']))
  })

  it('układ 2.1: najwyższa ocena w swojej skali, ale pole system pokazuje, czego brakuje', () => {
    expect(atmos.layout.select('2.1').map((s: { id: string }) => s.id)).toEqual(['L', 'R', 'SW'])
    expect(() => atmos.speakers.move('C', { fwd: 3, right: 0 })).toThrow(AtmosError)
    const e = atmos.evaluate()
    expect(Object.keys(e.seats[0].parts).sort()).toEqual(['dialog', 'screen'])
    expect(e.seats[0]).toMatchObject({ level: 4, parts: { dialog: { phantom: true, unit: 'deg' } } })
    expect(e.system).toMatchObject({ category: 'front', speakers: 2, rp22Level: 0, coverage: { around: { grade: 0 }, above: { grade: 0 } } })
    expect(atmos.map()).toContain('4')
    const cmp = atmos.compare(['2.1', '5.1.4'])
    expect(cmp.map((c: { summary: { worst: number } }) => c.summary.worst)).toEqual([4, 4])
    expect(cmp[1].system).toMatchObject({ category: 'immersive', rp22Level: 1, coverage: { above: { grade: 2 } } })
    // Telewizor z boku: uwaga nie każe przesuwać głośnika, którego nie ma.
    atmos.tv.set({ x: 1, y: 0.1 }, { x: 2.5, y: 3.1 })
    expect(atmos.evaluate().warnings.find((w: { code: string }) => w.code === 'off-tv').message).toContain('nie ma głośnika centralnego')
  })

  it('tryb muzyki stereo: grają L, R i SW, bez części i uwag filmowych, z cofaniem i zapisem w pliku', async () => {
    atmos.tv.set({ x: 1, y: 0.1 }, { x: 2.5, y: 3.1 })
    atmos.layout.select('5.1.4')
    const film = atmos.evaluate()
    expect(film.mode).toBe('film')
    expect(film.summary.warnings).toContain('off-tv')
    const placed = atmos.speakers.list().map((s: { at: unknown }) => s.at)
    expect(atmos.options.set({ mode: 'stereo' })).toMatchObject({ mode: 'stereo', calibrated: true })
    const e = atmos.evaluate()
    expect(e).toMatchObject({ mode: 'stereo', layout: '5.1.4', system: film.system })
    expect(Object.keys(e.seats[0].parts).sort()).toEqual(['screen', 'stage'])
    expect(e.seats[0]).toMatchObject({ level: 4, parts: { stage: { unit: 'deg', widthDeg: 52 } } })
    for (const code of ['off-tv', 'low-ceiling', 'tops-misaligned']) expect(e.summary.warnings).not.toContain(code)
    expect(e.warnings.find((w: { code: string }) => w.code === 'stereo-angle')).toMatchObject({ deg: 52 })
    const list = atmos.speakers.list()
    expect(list.map((s: { at: unknown }) => s.at)).toEqual(placed)
    expect(list.filter((s: { plays: boolean }) => s.plays).map((s: { id: string }) => s.id)).toEqual(['L', 'R', 'SW'])
    expect(atmos.probe({ fwd: 0, right: 0.6 })).toMatchObject({ level: 2, rating: 'Wokal przy bliższym głośniku', weakest: 'stage' })
    atmos.speakers.move('L', { azimuth: 30 })
    expect(atmos.evaluate().summary.warnings).not.toContain('stereo-angle')
    await atmos.project.save()
    atmos.undo()
    atmos.undo()
    expect(atmos.evaluate()).toEqual(film)
    await atmos.project.open(saved.at(-1)!)
    expect(atmos.options.get().mode).toBe('stereo')
    expect(() => atmos.options.set({ mode: 'auto' })).toThrow(AtmosError)
  })

  it('uwaga o nierównych ścianach bocznych tylko w trybie stereo', () => {
    // Pokój 5 m, miejsce 1,8 m od lewej ściany: L i R mają różne odległości do ścian bocznych.
    atmos.tv.set({ x: 1.8, y: 0.1 }, { x: 1.8, y: 3.1 })
    atmos.layout.select('2.1')
    expect(atmos.evaluate().summary.warnings).not.toContain('stereo-asymmetry')
    atmos.options.set({ mode: 'stereo' })
    const w = atmos.evaluate().warnings.find((x: { code: string }) => x.code === 'stereo-asymmetry')
    const [l, right] = ['L', 'R'].map((id) => atmos.speakers.list().find((s: { id: string }) => s.id === id).at.x)
    expect(w.left).toBeCloseTo(l, 1)
    expect(w.right).toBeCloseTo(5 - right, 1)
    atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 2.5, y: 3.1 })
    expect(atmos.evaluate().summary.warnings).not.toContain('stereo-asymmetry')
  })

  it.each(['2.1', '5.1.4', '5.1.4-enabled', '5.1.4-hybrid-rear-enabled', '7.1.2'])('zapisuje projekt %s, który da się z powrotem otworzyć', async (id) => {
    atmos.layout.select(id)
    atmos.speakers.move(id === '2.1' ? 'L' : 'Ls', { distance: 2.2 })
    const modules = id.endsWith('enabled')
    if (modules) {
      atmos.options.set({ enabledIntegrated: false })
      atmos.speakers.move('SDL', { fwd: -1, right: -1.6 })
      atmos.speakers.height(1.25, 'SDR')
    }
    await atmos.project.save()
    const before = atmos.speakers.list()
    useProject.getState().restart()
    expect(atmos.status().plan).toBe(false)
    await atmos.project.open(saved.at(-1)!)
    expect(atmos.speakers.list()).toEqual(before)
    expect(atmos.options.get().enabledIntegrated).toBe(!modules)
  })

  it('oś układu idzie z pokojem, gdy kanapa jest z boku telewizora', () => {
    // Telewizor przy górnej ścianie, miejsce 1 m w prawo od osi ekranu, 3 m od ściany.
    atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 3.5, y: 3.1 })
    const st = atmos.state()
    expect(st.heading.deg).toBe(270)
    expect(st.heading.toTvDeg).toBeCloseTo(251.57, 1)
    expect(st.listener).toMatchObject({ x: 3.5, y: 3.1 })
    atmos.layout.select('5.1.4')
    const e = atmos.evaluate()
    const main = e.seats.find((s: { id: number }) => s.id === 0)
    // Głos z C (na osi układu) jest ok. 18° od ekranu: część dialog uczciwie to pokazuje.
    expect(main.parts.dialog.value).toBeCloseTo(18.4, 0)
    expect(main.parts.dialog.level).toBe(3)
    expect(e.warnings.find((w: { code: string }) => w.code === 'off-tv').deg).toBeCloseTo(18.43, 1)
    // Głośniki stoją równo z rzutem: L i R na jednej wysokości planu.
    const at = (id: string) => atmos.speakers.list().find((s: { id: string }) => s.id === id).at
    expect(at('L').y).toBeCloseTo(at('R').y, 6)
    expect(at('TFL').y).toBeCloseTo(at('TFR').y, 6)

    atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 3.5, y: 3.1 }, { axis: 'tv' })
    expect(atmos.state().heading.deg).toBeCloseTo(251.57, 1)
    expect(atmos.evaluate().warnings.map((w: { code: string }) => w.code)).not.toContain('off-tv')
    expect(() => atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 3.5, y: 3.1 }, { axis: 'skos' })).toThrow(AtmosError)
  })

  it('centralny stoi w linii ekranu i daje się przesunąć przed telewizor z boku', () => {
    atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 3.5, y: 3.1 })
    atmos.layout.select('5.1.4')
    const codes = () => atmos.evaluate().warnings.map((w: { code: string }) => w.code)
    const dialog = () => atmos.evaluate().seats.find((s: { id: number }) => s.id === 0).parts.dialog
    // Przed ekranem, nie za nim (15 cm od zaznaczonej ściany).
    expect(atmos.speakers.list().find((s: { id: string }) => s.id === 'C').at.y).toBeCloseTo(0.15, 2)
    expect(codes()).not.toContain('center-off-axis')
    const res = atmos.speakers.move('C', atmos.state().tv.at)
    expect(res).toMatchObject({ clamped: false, alsoMoved: [] })
    expect(res.speaker.at).toMatchObject({ x: 2.5, y: 0.1 })
    expect(dialog()).toMatchObject({ level: 4 })
    expect(dialog().value).toBeCloseTo(0, 1)
    expect(codes()).toContain('center-off-axis')
    // Kąt ze znakiem: ujemny = w lewo.
    expect(atmos.speakers.move('C', { azimuth: -8 }).speaker.at.right).toBeLessThan(0)
    expect(atmos.speakers.move('C', { azimuth: 40 }).clamped).toBe(true)
  })

  it('mały kąt do telewizora nie daje uwagi, a oś wraca do ścian', () => {
    atmos.tv.set({ x: 2.5, y: 0.1 }, { x: 2.8, y: 3.1 })
    atmos.layout.select('5.1.4')
    expect(atmos.evaluate().warnings.map((w: { code: string }) => w.code)).not.toContain('off-tv')
    atmos.layout.alignToTv()
    expect(atmos.state().heading.deg).not.toBe(270)
    expect(atmos.layout.alignToRoom().deg).toBe(270)
  })

  it('obraca tylko widok: bez zmian pozycji, bez kroku historii, z zapisem w pliku', async () => {
    atmos.layout.select('5.1.4')
    const before = atmos.state()
    const undoable = atmos.status().canUndo
    expect(atmos.view.rotate(1)).toEqual({ viewRotation: 1 })
    expect(atmos.view.rotate(-2)).toEqual({ viewRotation: 3 })
    const after = atmos.state()
    expect(after.viewRotation).toBe(3)
    expect({ ...after, viewRotation: 0 }).toEqual({ ...before, viewRotation: 0 })
    expect(atmos.status().canUndo).toBe(undoable)
    atmos.undo()
    expect(atmos.state().viewRotation).toBe(3)
    expect(() => atmos.view.rotate(0.5)).toThrow(AtmosError)
    const json = await atmos.project.export()
    expect(JSON.parse(json).settings.viewRotation).toBe(3)
  })

  it('zaczyna bez rzutu: pusty arkusz ma skalę i przechodzi od ścian do oceny', async () => {
    expect(atmos.plan.blank()).toMatchObject({ plan: true, scale: true, walls: 0, step: 'walls' })
    expect(atmos.state().plan).toMatchObject({ blank: true, widthM: 20, heightM: 20 })
    expect(atmos.ui.goto('scale')).toEqual({ step: 'walls' })
    expect(atmos.ui.goto('height')).toEqual({ step: 'walls' })
    expect(() => atmos.scale.set({ pxPerM: 50 })).toThrow(AtmosError)
    atmos.walls.add([{ x: 7, y: 8 }, { x: 12, y: 8 }, { x: 12, y: 12 }, { x: 7, y: 12 }], { closed: true })
    atmos.tv.set({ x: 9.5, y: 8.1 }, { x: 9.5, y: 11.1 })
    expect(atmos.state().tv.walls.map((w: { distance: number }) => w.distance)).toEqual([0.1, 2.5])
    atmos.layout.select('5.1.4')
    const before = atmos.evaluate()
    await atmos.project.save()
    atmos.project.close()
    await atmos.project.open(saved.at(-1)!)
    expect(atmos.state().plan.blank).toBe(true)
    expect(atmos.evaluate()).toEqual(before)
  })

  it('obraca układ sam albo razem z telewizorem', () => {
    atmos.layout.select('5.1.4')
    atmos.walls.clear()
    const parts = () => atmos.evaluate().seats[0].parts
    const before = parts()
    const tv = atmos.state().tv.at
    expect(atmos.layout.rotate(2)).toMatchObject({ deg: 0, toTvDeg: 270, rotationSteps: 2 })
    expect(atmos.state().tv.at).toMatchObject({ x: tv.x, y: tv.y })
    atmos.undo()
    expect(atmos.layout.rotate(2, { tv: true })).toMatchObject({ deg: 0, toTvDeg: 0, rotationSteps: 0 })
    // Telewizor 3 m przed miejscem, teraz po prawej stronie planu; względem słuchacza nic się nie zmieniło.
    expect(atmos.state().tv.at).toMatchObject({ x: 5.5, y: 3.1, fwd: 3, right: 0 })
    expect(parts()).toEqual(before)
    atmos.undo()
    expect(atmos.state().tv.at).toEqual(tv)
    expect(() => atmos.layout.rotate(1, { tv: 'tak' })).toThrow(AtmosError)
  })

  it('przesuwa ścianę prostopadle, podaje powierzchnię i zabiera miarki', () => {
    expect(atmos.state().room.area).toBe(20)
    atmos.layout.select('5.1.4')
    atmos.measures.add('R', { wall: { x: 5, y: 2 } })
    const before = atmos.measures.list()[0].length
    // Prawa ściana (odcinek 1) o metr w prawo; y punktu nie ma znaczenia.
    const res = atmos.walls.move(1, 1, { x: 6, y: 1.3 })
    expect(res.area).toBe(24)
    expect(res.wall.points.map((q: { x: number; y: number }) => [q.x, q.y])).toEqual([[0, 0], [6, 0], [6, 4], [0, 4], [0, 0]])
    expect(atmos.measures.list()[0].length).toBeCloseTo(before + 1, 3)
    // Odcinek 0 dotyka początku i końca zamkniętej linii: pokój zostaje zamknięty.
    expect(atmos.walls.move(1, 0, { x: 1, y: -1 }).area).toBe(30)
    atmos.undo()
    atmos.undo()
    expect(atmos.state().room.area).toBe(20)
    expect(() => atmos.walls.move(1, 4, { x: 0, y: 0 })).toThrow(AtmosError)
    atmos.walls.clear()
    expect(atmos.state().room.area).toBe(null)
  })

  it('przesuwa telewizor; oś zmienia się dopiero na innej ścianie', () => {
    atmos.layout.select('5.1.4')
    const angles = () => atmos.speakers.list().map((s: { angle: number }) => s.angle)
    const before = angles()
    expect(atmos.tv.move({ x: 3, y: 0.1 })).toMatchObject({ tv: { at: { x: 3, y: 0.1 } }, heading: { deg: 270 } })
    expect(atmos.tv.move({ x: 4.9, y: 3 }).heading.deg).toBe(0)
    expect(angles()).toEqual(before)
    atmos.layout.alignToTv()
    const { deg } = atmos.state().heading
    expect(atmos.tv.move({ x: 4.9, y: 2 }).heading.deg).toBe(deg)
  })

  it('obsługuje meble i nie zmienia przez nie ocen', () => {
    atmos.layout.select('5.1.4')
    const before = atmos.evaluate()
    const sofa = atmos.furniture.add({ x: 2.5, y: 3.5 }, { name: 'Kanapa', width: 2.2, depth: 1 })
    expect(sofa).toMatchObject({ id: 1, name: 'Kanapa', at: { x: 2.5, y: 3.5 }, width: 2.2, depth: 1 })
    expect(sofa.walls).toEqual([{ side: 'left', distance: 1.4 }, { side: 'right', distance: 1.4 }, { side: 'top', distance: 3 }, { side: 'bottom', distance: 0 }])
    // Kanapa stoi przy dolnej ścianie i przy niej zostaje.
    expect(atmos.furniture.resize(1, { width: 2, depth: 0.8 })).toMatchObject({ at: { x: 2.5, y: 3.6 }, width: 2, depth: 0.8 })
    expect(atmos.furniture.add()).toMatchObject({ id: 2, name: 'Mebel 2', at: { x: 2.5, y: 2 }, width: 1, depth: 1 })
    expect(atmos.furniture.move(2, { x: 1, y: 1 }).at).toMatchObject({ x: 1, y: 1 })
    expect(atmos.furniture.rename(2, 'Stolik').name).toBe('Stolik')
    expect(atmos.evaluate()).toEqual(before)
    expect(atmos.furniture.remove(2)).toHaveLength(1)
    atmos.undo()
    expect(atmos.state().furniture).toHaveLength(2)
    expect(() => atmos.furniture.resize(1, { width: 0 })).toThrow(AtmosError)
    expect(() => atmos.furniture.move(9, { x: 1, y: 1 })).toThrow(AtmosError)
  })
})
