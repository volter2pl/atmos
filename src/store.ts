import { createStore, del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import {
  defaultPlacements, heightAboveEars, localToPlan, movePlacement, placementToLocal, type Placements, type Point,
} from './acoustics/geometry'
import { getLayout } from './acoustics/layouts'
import { rotateHeading, type Source } from './acoustics/model'
import { fitToWalls, isBlocked, toSegments, type Segment, type Wall } from './acoustics/walls'
import { createMeasure, type Anchor, type Measure, type SpeakerPoints } from './measures'
import type { ImportedPlan } from './planImport'

export type Step = 'import' | 'height' | 'scale' | 'tv' | 'walls' | 'design'
export const STEPS: Step[] = ['import', 'height', 'scale', 'tv', 'walls', 'design']
export type MapView = 'heat' | 'area' | 'none'

export interface Project {
  step: Step
  plan: ImportedPlan | null
  fileName: string
  ceiling: number
  ear: number
  /** Wzorzec skali: odcinek na planie i jego rzeczywista długość */
  ruler: { a: Point; b: Point } | null
  rulerCm: number | null
  tv: Point | null
  tvInches: number
  /** Punkt idealnego odsłuchu (px planu) */
  listener: Point | null
  /** Kierunek patrzenia wskazany strzałką [rad] i obrót układu w krokach 45° */
  heading: number
  rotation: number
  layoutId: string | null
  placements: Placements
  symmetric: boolean
  calibrated: boolean
  view: MapView
  measures: Measure[]
  showMeasures: boolean
  walls: Wall[]
}

/** Stan chwilowy, bez zapisu */
interface Ui {
  measuring: boolean
  hoverMeasure: number | null
  /** Linia ściany w trakcie rysowania */
  activeWall: number | null
  hoverWall: number | null
}

export const initial: Project = {
  step: 'import', plan: null, fileName: '', ceiling: 2.6, ear: 1.2, ruler: null, rulerCm: null,
  tv: null, tvInches: 65, listener: null, heading: 0, rotation: 0, layoutId: null, placements: {},
  symmetric: true, calibrated: true, view: 'heat',
  measures: [], showMeasures: true, walls: [],
}
const ui: Ui = { measuring: false, hoverMeasure: null, activeWall: null, hoverWall: null }

interface Actions {
  patch: (p: Partial<Project & Ui>) => void
  setPlan: (plan: ImportedPlan, fileName: string) => void
  openProject: (project: Project) => void
  setRuler: (ruler: Project['ruler'], cm?: number | null) => void
  setView: (tv: Point, listener: Point) => void
  selectLayout: (id: string) => void
  moveSpeaker: (id: string, fwd: number, right: number) => void
  resetSpeakers: () => void
  addWallPoint: (p: Point) => void
  undoWallPoint: () => void
  finishWall: () => void
  removeWall: (id: number) => void
  fitSpeakers: () => void
  addMeasure: (a: Anchor, b: Anchor) => void
  removeMeasure: (id: number) => void
  alignToTv: () => void
  restart: () => void
}

export const pxPerM = (p: Pick<Project, 'ruler' | 'rulerCm'>) => {
  if (!p.ruler || !p.rulerCm) return null
  const px = Math.hypot(p.ruler.b.x - p.ruler.a.x, p.ruler.b.y - p.ruler.a.y)
  return px > 0 ? px / (p.rulerCm / 100) : null
}
export const systemHeading = (p: Pick<Project, 'heading' | 'rotation'>) => rotateHeading(p.heading, p.rotation)

const tvDistance = (p: Project) => {
  const scale = pxPerM(p)
  return p.tv && p.listener && scale ? Math.hypot(p.tv.x - p.listener.x, p.tv.y - p.listener.y) / scale : 3
}
const withDefaults = (p: Project): Partial<Project> => {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  return layout ? { placements: fitted({ ...p, placements: defaultPlacements(layout, tvDistance(p)) }) } : {}
}
/** Ściany w układzie słuchacza [m]. */
export function wallSegments(p: Project): Segment[] {
  const scale = pxPerM(p)
  return p.listener && scale ? toSegments(p.walls, p.listener, systemHeading(p), scale) : []
}
const fitted = (p: Project) => {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  return layout ? fitToWalls(layout, p.placements, wallSegments(p), p.ceiling, p.ear, p.symmetric) : p.placements
}
/** Punkty widoczne ze słuchacza – na nich liczymy mapę. */
export const visibleFrom = (segs: Segment[]) => (fwd: number, right: number) => !isBlocked({ fwd, right }, segs)

export const useProject = create<Project & Ui & Actions>()((setState, getState) => ({
  ...initial,
  ...ui,
  patch: (p) => setState(p),
  setPlan: (plan, fileName) => {
    const { ceiling, ear, tvInches } = getState()
    setState({ ...initial, ...ui, ceiling, ear, tvInches, plan, fileName, step: 'height' })
  },
  openProject: (project) => setState({ ...project, ...ui }),
  // Zmiana skali unieważnia odległości w metrach, więc głośniki wracają do ustawienia zalecanego.
  setRuler: (ruler, cm) => {
    const s = { ...getState(), ruler, rulerCm: cm === undefined ? getState().rulerCm : cm }
    setState({ ruler, rulerCm: s.rulerCm, ...(pxPerM(s) ? withDefaults(s) : {}) })
  },
  setView: (tv, listener) => {
    const next = { ...getState(), tv, listener, rotation: 0, heading: Math.atan2(tv.y - listener.y, tv.x - listener.x) }
    setState({ tv, listener, rotation: 0, heading: next.heading, ...withDefaults(next) })
  },
  selectLayout: (layoutId) => setState({ layoutId, ...withDefaults({ ...getState(), layoutId }) }),
  moveSpeaker: (id, fwd, right) => {
    const s = getState()
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    if (!layout) return
    setState({ placements: movePlacement(layout, s.placements, id, fwd, right, heightAboveEars(s.ceiling, s.ear), s.symmetric) })
  },
  addWallPoint: (pt) => {
    const { walls, activeWall } = getState()
    if (activeWall !== null)
      return setState({ walls: walls.map((w) => (w.id === activeWall ? { ...w, points: [...w.points, pt] } : w)) })
    const id = Math.max(0, ...walls.map((w) => w.id)) + 1
    setState({ walls: [...walls, { id, points: [pt] }], activeWall: id })
  },
  undoWallPoint: () => {
    const { walls, activeWall } = getState()
    const next = walls.map((w) => (w.id === activeWall ? { ...w, points: w.points.slice(0, -1) } : w)).filter((w) => w.points.length)
    setState({ walls: next, activeWall: next.some((w) => w.id === activeWall) ? activeWall : null })
  },
  finishWall: () => setState((s) => ({ walls: s.walls.filter((w) => w.points.length > 1), activeWall: null })),
  removeWall: (id) => setState((s) => ({
    walls: s.walls.filter((w) => w.id !== id), hoverWall: null, activeWall: s.activeWall === id ? null : s.activeWall,
  })),
  fitSpeakers: () => setState((s) => ({ placements: fitted(s) })),
  addMeasure: (a, b) => {
    const s = getState()
    const id = Math.max(0, ...s.measures.map((m) => m.id)) + 1
    setState({ measures: [...s.measures, createMeasure(id, a, b, speakerPoints(s))] })
  },
  removeMeasure: (id) => setState((s) => ({ measures: s.measures.filter((m) => m.id !== id), hoverMeasure: null })),
  resetSpeakers: () => setState(withDefaults(getState())),
  alignToTv: () => {
    const { tv, listener } = getState()
    if (tv && listener) setState({ rotation: 0, heading: Math.atan2(tv.y - listener.y, tv.x - listener.x) })
  },
  restart: () => setState({ ...initial, ...ui }),
}))

export function sourcesOf(p: Project): Source[] {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  if (!layout) return []
  const h = heightAboveEars(p.ceiling, p.ear)
  return layout.speakers
    .filter((def) => p.placements[def.id])
    .map((def) => ({ def, pos: placementToLocal(p.placements[def.id], h) }))
}

/** Środki głośników w pikselach planu. */
export function speakerPoints(p: Project): SpeakerPoints {
  const scale = pxPerM(p)
  if (!p.listener || !scale) return {}
  return Object.fromEntries(sourcesOf(p).map((s) => [s.def.id, localToPlan(s.pos, p.listener!, systemHeading(p), scale)]))
}

// --- Autozapis: projekt zostaje wyłącznie w przeglądarce użytkownika ---
// Duży obraz planu trafia do IndexedDB tylko przy zmianie planu, a ustawienia do localStorage,
// który zapisuje się synchronicznie, więc odświeżenie karty nie gubi ostatniej zmiany.
const db = createStore('atmos-planer', 'project')
const KEY = 'current'
const SETTINGS_KEY = 'atmos-planer'
type Settings = Omit<Project, 'plan'>
/** planId wiąże ustawienia z obrazem, do którego należą */
type SavedPlan = Partial<Project> & { planId?: string }

export async function restoreProject() {
  let planId = ''
  try {
    const saved = await get<SavedPlan>(KEY, db)
    if (saved?.plan) {
      planId = saved.planId ?? ''
      const raw = localStorage.getItem(SETTINGS_KEY)
      const local = raw ? (JSON.parse(raw) as { planId: string; settings: Settings }) : null
      const settings = local && local.planId === planId ? local.settings : { step: 'height' as Step, ...saved }
      useProject.setState({ ...initial, ...settings, plan: saved.plan })
    }
  } catch (e) {
    console.warn('Nie udało się odczytać zapisanego projektu', e)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const saveSettings = () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    const s = useProject.getState()
    const settings = Object.fromEntries(Object.keys(initial).filter((k) => k !== 'plan').map((k) => [k, s[k as keyof Project]]))
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ planId, settings }))
    } catch (e) {
      console.warn('Autozapis nie powiódł się', e)
    }
  }
  useProject.subscribe((s, prev) => {
    if (s.plan !== prev.plan) {
      planId = crypto.randomUUID()
      const write = s.plan ? set(KEY, { plan: s.plan, fileName: s.fileName, planId }, db) : del(KEY, db)
      write.catch((e) => console.warn('Zapis planu nie powiódł się', e))
    }
    clearTimeout(timer)
    timer = setTimeout(saveSettings, 300)
  })
  window.addEventListener('pagehide', saveSettings)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSettings() })
}
