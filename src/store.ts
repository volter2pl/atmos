import { createStore, get, set } from 'idb-keyval'
import { create } from 'zustand'
import {
  defaultPlacements, heightAboveEars, localToPlan, movePlacement, placementToLocal, type Placements, type Point,
} from './acoustics/geometry'
import { getLayout } from './acoustics/layouts'
import { rotateHeading, type Source } from './acoustics/model'
import { createMeasure, type Anchor, type Measure, type SpeakerPoints } from './measures'
import type { ImportedPlan } from './planImport'

export type Step = 'import' | 'height' | 'scale' | 'tv' | 'design'
export const STEPS: Step[] = ['import', 'height', 'scale', 'tv', 'design']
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
}

/** Stan chwilowy, bez zapisu */
interface Ui {
  measuring: boolean
  hoverMeasure: number | null
}

const initial: Project = {
  step: 'import', plan: null, fileName: '', ceiling: 2.6, ear: 1.2, ruler: null, rulerCm: null,
  tv: null, tvInches: 65, listener: null, heading: 0, rotation: 0, layoutId: null, placements: {},
  symmetric: true, calibrated: true, view: 'heat',
  measures: [], showMeasures: true,
}
const ui: Ui = { measuring: false, hoverMeasure: null }

interface Actions {
  patch: (p: Partial<Project & Ui>) => void
  setPlan: (plan: ImportedPlan, fileName: string) => void
  setRuler: (ruler: Project['ruler'], cm?: number | null) => void
  setView: (tv: Point, listener: Point) => void
  selectLayout: (id: string) => void
  moveSpeaker: (id: string, fwd: number, right: number) => void
  resetSpeakers: () => void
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
  return layout ? { placements: defaultPlacements(layout, tvDistance(p)) } : {}
}

export const useProject = create<Project & Ui & Actions>()((setState, getState) => ({
  ...initial,
  ...ui,
  patch: (p) => setState(p),
  setPlan: (plan, fileName) => {
    const { ceiling, ear, tvInches } = getState()
    setState({ ...initial, ...ui, ceiling, ear, tvInches, plan, fileName, step: 'height' })
  },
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

// --- Autozapis w IndexedDB: projekt zostaje wyłącznie w przeglądarce użytkownika ---
const db = createStore('atmos-planer', 'project')
const KEY = 'current'

export async function restoreProject() {
  try {
    const saved = await get<Project>(KEY, db)
    if (saved?.plan) useProject.setState({ ...initial, ...saved })
  } catch (e) {
    console.warn('Nie udało się odczytać zapisanego projektu', e)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  useProject.subscribe((s) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const data = Object.fromEntries(Object.keys(initial).map((k) => [k, s[k as keyof Project]]))
      set(KEY, data, db).catch((e) => console.warn('Autozapis nie powiódł się', e))
    }, 400)
  })
}
