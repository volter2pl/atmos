import { createStore, del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import {
  carryPlacements, defaultPlacements, heightAboveEars, localToPlan, movePlacement, parkPlacements, planToLocal, roomAxis, setModuleHeight, snapModules, toDeg, toRad, wrapDeg, type Placements, type Point,
} from './acoustics/geometry'
import { getLayout, type Mode } from './acoustics/layouts'
import { PERSON_SPACING, type Person } from './acoustics/seats'
import { headingError, rotateHeading, toSources, type Source } from './acoustics/model'
import { FURNITURE_MAX, FURNITURE_MIN, FURNITURE_NEW, MAX_FURNITURE, resizeFurniture, type Furniture } from './furniture'
import { closedRooms, fitToWalls, isBlocked, moveWallSegment, polygonArea, polygonLabelPoint, toSegments, type Segment, type Wall } from './acoustics/walls'
import { carryMeasures, createMeasure, type Anchor, type Measure, type SpeakerPoints } from './measures'
import { BLANK_SCALE, blankPlan } from './blankPlan'
import type { ImportedPlan } from './planImport'

export type Step = 'import' | 'scale' | 'walls' | 'tv' | 'design'
export const STEPS: Step[] = ['import', 'scale', 'walls', 'tv', 'design']
/** Kroki bieżącego projektu: pusty arkusz ma gotową skalę. */
export const stepsOf = (p: Pick<Project, 'plan'>) => (p.plan?.blank ? STEPS.filter((s) => s !== 'scale') : STEPS)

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
  /** Przyciąganie do kąta wzorcowego tylko podczas przeciągania myszą; API zachowuje precyzję. */
  angleSnap: boolean
  /** Przesuwanie miejsca odsłuchu przesuwa też telewizor */
  tvFollows: boolean
  calibrated: boolean
  /** Film i gry albo muzyka stereo: które głośniki grają i co oceniamy; nie przesuwa głośników */
  mode: Mode
  /** Atmos Enabled wbudowane w głośniki: przetwornik zawsze na swoim głośniku; wyłączone = moduły nakładane, do 0,9 m obok */
  enabledIntegrated: boolean
  measures: Measure[]
  showMeasures: boolean
  /** Dodatkowe osoby widoczne na planie */
  showPeople: boolean
  walls: Wall[]
  furniture: Furniture[]
  /** Dodatkowe osoby; pozycje w px planu, niezależne od głównego miejsca */
  people: Person[]
  /** Obrót widoku rzutu w ćwiartkach (0–3, zgodnie z ruchem wskazówek zegara). Tylko widok: nie zmienia pozycji ani ocen. */
  viewRotation: number
}

/** Stan chwilowy, bez zapisu */
interface Ui {
  measuring: boolean
  hoverMeasure: number | null
  /** Linia ściany w trakcie rysowania */
  activeWall: number | null
  hoverWall: number | null
  /** Mebel wskazany na planie lub na liście: pokazuje odległości od ścian */
  hoverFurniture: number | null
  /** Krok głośników: przeciąganie mebli zamiast głośników */
  movingFurniture: boolean
  /** Ostatnie ustawienie głośników, których nie ma w bieżącym układzie (parkPlacements): wracają razem ze swoim systemem */
  parked: Placements
  /** Ustawienia z ostatnio wczytanego lub wyeksportowanego pliku, do których można wrócić */
  fileState: Settings | null
}

export const initial: Project = {
  step: 'import', plan: null, fileName: '', ceiling: 2.6, ear: 1.2, ruler: null, rulerCm: null,
  tv: null, tvInches: 65, listener: null, heading: 0, rotation: 0, layoutId: null, placements: {},
  symmetric: true, angleSnap: true, tvFollows: false, calibrated: true, mode: 'film', enabledIntegrated: true,
  measures: [], showMeasures: true, showPeople: true, walls: [], furniture: [], people: [], viewRotation: 0,
}
const transient = { measuring: false, hoverMeasure: null, activeWall: null, hoverWall: null, hoverFurniture: null, movingFurniture: false, parked: {} } satisfies Partial<Ui>
const ui: Ui = { ...transient, fileState: null }

export type Settings = Omit<Project, 'plan'>
const SETTINGS_KEYS = Object.keys(initial).filter((k) => k !== 'plan') as (keyof Settings)[]
export const settingsOf = (p: Project): Settings =>
  Object.fromEntries(SETTINGS_KEYS.map((k) => [k, p[k]])) as unknown as Settings
/** Ustawienia samego widoku: zapisują się w pliku, ale nie są zmianą projektu (nie liczą się do „różni się od pliku”). */
const VIEW_KEYS: (keyof Settings)[] = ['step', 'viewRotation']
/** Czy ustawienia różnią się od zapisanych w pliku; krok kreatora i obrót widoku się nie liczą. */
export const differsFromFile = (p: Project & Ui) =>
  p.fileState !== null && SETTINGS_KEYS.some((k) => !VIEW_KEYS.includes(k) && JSON.stringify(p[k]) !== JSON.stringify(p.fileState![k]))

/** Najdalszy krok, dla którego są już dane; bieżący krok nie może go wyprzedzać. */
export function clampStep(p: Project): Step {
  const last: Step = !p.plan ? 'import' : pxPerM(p) === null ? 'scale' : !p.tv || !p.listener ? 'tv' : 'design'
  // 'height' to osobny krok wysokości ze starszych projektów; dziś wysokość jest w kroku pokoju.
  const wanted: Step = (p.step as string) === 'height' || (p.step === 'scale' && p.plan?.blank) ? 'walls' : p.step
  return STEPS[Math.min(STEPS.indexOf(wanted), STEPS.indexOf(last))]
}

interface Actions {
  patch: (p: Partial<Project & Ui>) => void
  setPlan: (plan: ImportedPlan, fileName: string) => void
  /** Nowy projekt bez rzutu: pusty arkusz z gotową skalą, od razu do rysowania ścian */
  startBlank: () => void
  openProject: (project: Project) => void
  /** Wraca do stanu z ostatnio wczytanego lub wyeksportowanego pliku (widok zostaje obrócony jak był) */
  revertToFile: () => void
  /** Obraca widok rzutu o kroki × 90° (dodatnie = zgodnie z ruchem wskazówek zegara) */
  rotateView: (steps: number) => void
  markExported: () => void
  setRuler: (ruler: Project['ruler'], cm?: number | null) => void
  /** axis 'room' (domyślnie): oś w pionie albo poziomie rzutu; 'tv': dokładnie na telewizor */
  setView: (tv: Point, listener: Point, axis?: 'room' | 'tv') => void
  /** Poprawia telewizor lub miejsce w kroku telewizora: oś idąca równo z rzutem przestawia się za telewizorem, głośniki zostają jak były */
  moveView: (next: { tv?: Point; listener?: Point }) => void
  moveListener: (listener: Point) => void
  /** Obraca zestaw o kroki × 45°; withTv: telewizor obraca się razem z nim wokół miejsca odsłuchu, więc oceny dialogów się nie zmieniają */
  rotateSystem: (steps: number, withTv: boolean) => void
  /** Wybiera układ w ustawieniu zalecanym */
  selectLayout: (id: string) => void
  /** Zmienia układ i zachowuje ustawienie głośników; ustawienie zalecane dostają tylko te, które jeszcze nie stały */
  switchLayout: (id: string) => void
  moveSpeaker: (id: string, fwd: number, right: number) => void
  /** Wysokość przetwornika Atmos Enabled nad podłogą [m]; id = null – wszystkie moduły */
  setModuleHeight: (height: number, id?: string | null) => void
  /** Przełącza głośniki wbudowane / moduły nakładane; wbudowane wracają na swoje głośniki */
  setEnabledIntegrated: (on: boolean) => void
  resetSpeakers: () => void
  addWallPoint: (p: Point) => void
  undoWallPoint: () => void
  finishWall: () => void
  removeWall: (id: number) => void
  /** Przesuwa odcinek ściany prostopadle o offset [px]; base = stan sprzed przeciągania */
  moveWall: (id: number, index: number, offset: number, base?: Pick<Project, 'walls' | 'measures'>) => void
  /** Nowy mebel 1 × 1 m; bez punktu w środku pokoju */
  addFurniture: (at?: Point) => void
  updateFurniture: (id: number, f: Partial<Omit<Furniture, 'id'>>) => void
  /** Wymiary [m]; bok stojący przy ścianie przy niej zostaje */
  resizeFurniture: (id: number, size: { width?: number; depth?: number }) => void
  removeFurniture: (id: number) => void
  fitSpeakers: () => void
  addMeasure: (a: Anchor, b: Anchor) => void
  removeMeasure: (id: number) => void
  addPerson: () => void
  updatePerson: (id: number, p: Partial<Omit<Person, 'id'>>) => void
  removePerson: (id: number) => void
  alignToTv: () => void
  /** Oś układu z powrotem w pionie albo poziomie rzutu, w stronę telewizora; głośniki zachowują ustawienie względem miejsca */
  alignToRoom: () => void
  restart: () => void
}

export const MAX_PEOPLE = 12

export const pxPerM = (p: Pick<Project, 'ruler' | 'rulerCm'>) => {
  if (!p.ruler || !p.rulerCm) return null
  const px = Math.hypot(p.ruler.b.x - p.ruler.a.x, p.ruler.b.y - p.ruler.a.y)
  return px > 0 ? px / (p.rulerCm / 100) : null
}
export const systemHeading = (p: Pick<Project, 'heading' | 'rotation'>) => rotateHeading(p.heading, p.rotation)

const tvDistance = (p: Project) => {
  const tv = tvLocal(p)
  if (!tv) return 3
  // Telewizor z boku osi: liczy się odległość od ściany z ekranem, inaczej centralny stanąłby za nią.
  // Układ odwrócony od telewizora (45° i więcej) bierze zwykłą odległość.
  return Math.abs(toDeg(Math.atan2(tv.right, tv.fwd))) < 44.5 ? tv.fwd : Math.hypot(tv.fwd, tv.right)
}
/** Ustawienie zalecane dla wybranego układu, dosunięte do ścian; null bez układu. */
export const recommendedPlacements = (p: Project): Placements | null => {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  return layout ? fitted({ ...p, placements: defaultPlacements(layout, tvDistance(p)) }) : null
}
/** Powrót do ustawienia zalecanego zapomina też odłożone głośniki innych układów. */
const withDefaults = (p: Project): Partial<Project & Ui> => {
  const placements = recommendedPlacements(p)
  return placements ? { placements, parked: {} } : {}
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
/** Środek telewizora w układzie słuchacza [m]. */
export function tvLocal(p: Project) {
  const scale = pxPerM(p)
  return p.tv && p.listener && scale ? planToLocal(p.tv, p.listener, systemHeading(p), scale) : null
}
/** Środek największego zamkniętego pokoju, a bez niego – narysowanych ścian lub planu. */
function roomCenter(p: Project): Point {
  const rooms = closedRooms(p.walls).sort((a, b) => polygonArea(b) - polygonArea(a))
  if (rooms.length) return polygonLabelPoint(rooms[0])
  const pts = p.walls.flatMap((w) => w.points)
  if (!pts.length) return { x: (p.plan?.width ?? 0) / 2, y: (p.plan?.height ?? 0) / 2 }
  const mid = (vs: number[]) => (Math.min(...vs) + Math.max(...vs)) / 2
  return { x: mid(pts.map((q) => q.x)), y: mid(pts.map((q) => q.y)) }
}
/** Punkty widoczne ze słuchacza – na nich liczymy mapę. */
export const visibleFrom = (segs: Segment[]) => (fwd: number, right: number) => !isBlocked({ fwd, right }, segs)

export const useProject = create<Project & Ui & Actions>()((setState, getState) => ({
  ...initial,
  ...ui,
  patch: (p) => setState(p),
  setPlan: (plan, fileName) => {
    const { ceiling, ear, tvInches } = getState()
    setState({ ...initial, ...ui, ceiling, ear, tvInches, plan, fileName, ...(plan.blank ? { ...BLANK_SCALE, step: 'walls' } : { step: 'scale' }) })
  },
  startBlank: () => getState().setPlan(blankPlan(), ''),
  openProject: (project) => setState({ ...project, ...ui, fileState: settingsOf(project) }),
  revertToFile: () => {
    const { fileState, plan } = getState()
    if (fileState) setState({ ...fileState, ...transient, step: clampStep({ ...fileState, plan }), viewRotation: getState().viewRotation })
  },
  rotateView: (steps) => setState((s) => ({ viewRotation: (((s.viewRotation + Math.round(steps)) % 4) + 4) % 4 })),
  markExported: () => setState((s) => ({ fileState: settingsOf(s) })),
  // Zmiana skali unieważnia odległości w metrach, więc głośniki wracają do ustawienia zalecanego.
  setRuler: (ruler, cm) => {
    const s = { ...getState(), ruler, rulerCm: cm === undefined ? getState().rulerCm : cm }
    setState({ ruler, rulerCm: s.rulerCm, ...(pxPerM(s) ? withDefaults(s) : {}) })
  },
  // Oś zestawu jest prostopadła do ściany z telewizorem (pion albo poziom rzutu), nie po linii miejsce–telewizor:
  // telewizor trochę z boku kanapy nie przekrzywia układu względem ścian.
  setView: (tv, listener, axis = 'room') => {
    const heading = axis === 'tv' ? Math.atan2(tv.y - listener.y, tv.x - listener.x) : roomAxis(tv, listener)
    const next = { ...getState(), tv, listener, rotation: 0, heading }
    setState({ tv, listener, rotation: 0, heading: next.heading, ...withDefaults(next) })
  },
  moveView: (next) => {
    const s = getState()
    if (!s.tv || !s.listener) return
    const [tv, listener] = [next.tv ?? s.tv, next.listener ?? s.listener]
    // Oś ustawioną świadomie inaczej (dokładnie na telewizor) zostawiamy.
    const follows = headingError(s.heading, roomAxis(s.tv, s.listener)) < 0.5
    setState({ tv, listener, ...(follows ? { heading: roomAxis(tv, listener) } : {}) })
  },
  // Głośniki są w układzie słuchacza, więc jadą z nim same; telewizor tylko na życzenie.
  moveListener: (listener) => {
    const { tv, listener: prev, tvFollows } = getState()
    const follow = tvFollows && tv && prev
    setState({ listener, ...(follow ? { tv: { x: tv.x + listener.x - prev.x, y: tv.y + listener.y - prev.y } } : {}) })
  },
  rotateSystem: (steps, withTv) => {
    const { tv, listener, heading, rotation } = getState()
    if (!withTv || !tv || !listener) return setState({ rotation: (((rotation + steps) % 8) + 8) % 8 })
    // Obrót sztywny: rotation (odchylenie zestawu od osi telewizora) zostaje, obraca się oś i sam telewizor.
    const l = planToLocal(tv, listener, 0, 1)
    setState({ heading: toRad(wrapDeg(toDeg(heading) + 45 * steps)), tv: localToPlan(l, listener, toRad(45 * steps), 1) })
  },
  selectLayout: (layoutId) => setState({ layoutId, ...withDefaults({ ...getState(), layoutId }) }),
  switchLayout: (layoutId) => {
    const s = getState()
    const [from, to] = [s.layoutId ? getLayout(s.layoutId) : undefined, getLayout(layoutId)]
    if (!to || from === to) return
    if (!from) return s.selectLayout(layoutId)
    const h = heightAboveEars(s.ceiling, s.ear)
    const parked = parkPlacements(from, s.placements, s.parked, h)
    const next = { ...s, layoutId }
    const { placements, added } = carryPlacements(to, s.placements, parked, recommendedPlacements(next)!, h, s.symmetric, recommendedPlacements(s)!)
    // Do ścian dosuwamy tylko nowe głośniki; pozostałych użytkownik nie prosił ruszać.
    const inRoom = fitted({ ...next, placements })
    for (const id of added) placements[id] = inRoom[id]
    setState({ layoutId, parked, placements: s.enabledIntegrated ? snapModules(to, placements, h) : placements })
  },
  moveSpeaker: (id, fwd, right) => {
    const s = getState()
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    if (!layout) return
    // Przetwornika wbudowanego w głośnik nie da się odsunąć – jedzie z głośnikiem.
    if (s.enabledIntegrated && layout.speakers.find((d) => d.id === id)?.kind === 'reflected') return
    setState({ placements: movePlacement(layout, s.placements, id, fwd, right, heightAboveEars(s.ceiling, s.ear), s.symmetric) })
  },
  setModuleHeight: (height, id = null) => {
    const s = getState()
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    if (layout) setState({ placements: setModuleHeight(layout, s.placements, height - s.ear, id, s.symmetric) })
  },
  setEnabledIntegrated: (on) => {
    const s = getState()
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    setState({ enabledIntegrated: on, ...(on && layout ? { placements: snapModules(layout, s.placements, heightAboveEars(s.ceiling, s.ear)) } : {}) })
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
  moveWall: (id, index, offset, base = getState()) => {
    const walls = moveWallSegment(base.walls, id, index, offset)
    setState({ walls, measures: carryMeasures(base.measures, base.walls, walls) })
  },
  addFurniture: (at) => {
    const s = getState()
    const scale = pxPerM(s)
    if (!scale || s.furniture.length >= MAX_FURNITURE) return
    let spot = at ?? roomCenter(s)
    // Kolejne meble nie wchodzą dokładnie na siebie.
    while (!at && s.furniture.some((f) => Math.hypot(f.at.x - spot.x, f.at.y - spot.y) < 0.1 * scale)) spot = { x: spot.x + 0.3 * scale, y: spot.y + 0.3 * scale }
    const id = Math.max(0, ...s.furniture.map((f) => f.id)) + 1
    setState({ furniture: [...s.furniture, { id, name: '', at: spot, width: FURNITURE_NEW * scale, depth: FURNITURE_NEW * scale }] })
  },
  updateFurniture: (id, next) => setState((s) => ({ furniture: s.furniture.map((f) => (f.id === id ? { ...f, ...next } : f)) })),
  resizeFurniture: (id, size) => {
    const s = getState()
    const scale = pxPerM(s)
    if (!scale) return
    const px = Object.fromEntries(Object.entries(size).map(([k, v]) => [k, Math.min(FURNITURE_MAX, Math.max(FURNITURE_MIN, v)) * scale]))
    setState({ furniture: s.furniture.map((f) => (f.id === id ? resizeFurniture(f, px, s.walls, 0.01 * scale) : f)) })
  },
  removeFurniture: (id) => setState((s) => ({ furniture: s.furniture.filter((f) => f.id !== id), hoverFurniture: null })),
  fitSpeakers: () => setState((s) => ({ placements: fitted(s) })),
  addMeasure: (a, b) => {
    const s = getState()
    const id = Math.max(0, ...s.measures.map((m) => m.id)) + 1
    setState({ measures: [...s.measures, createMeasure(id, a, b, speakerPoints(s))] })
  },
  removeMeasure: (id) => setState((s) => ({ measures: s.measures.filter((m) => m.id !== id), hoverMeasure: null })),
  // Kolejne osoby siadają na przemian po obu stronach głównego miejsca, na pierwszym wolnym.
  addPerson: () => {
    const s = getState()
    const scale = pxPerM(s)
    if (!s.listener || !scale || s.people.length >= MAX_PEOPLE) return
    const spots = Array.from({ length: 2 * MAX_PEOPLE + 2 }, (_, i) => (i % 2 ? -1 : 1) * PERSON_SPACING * (Math.floor(i / 2) + 1))
      .map((right) => localToPlan({ fwd: 0, right }, s.listener!, systemHeading(s), scale))
    const free = (q: Point) => s.people.every((o) => Math.hypot(o.at.x - q.x, o.at.y - q.y) > (PERSON_SPACING / 2) * scale)
    const id = Math.max(0, ...s.people.map((o) => o.id)) + 1
    setState({ people: [...s.people, { id, name: '', at: spots.find(free) ?? spots[0] }] })
  },
  updatePerson: (id, next) => setState((s) => ({ people: s.people.map((o) => (o.id === id ? { ...o, ...next } : o)) })),
  removePerson: (id) => setState((s) => ({ people: s.people.filter((o) => o.id !== id) })),
  resetSpeakers: () => setState(withDefaults(getState())),
  alignToTv: () => {
    const { tv, listener } = getState()
    if (tv && listener) setState({ rotation: 0, heading: Math.atan2(tv.y - listener.y, tv.x - listener.x) })
  },
  alignToRoom: () => {
    const { tv, listener } = getState()
    if (tv && listener) setState({ rotation: 0, heading: roomAxis(tv, listener) })
  },
  restart: () => setState({ ...initial, ...ui }),
}))

export function sourcesOf(p: Project): Source[] {
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  if (!layout) return []
  return toSources(layout, p.placements, heightAboveEars(p.ceiling, p.ear))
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
const FILE_STATE_KEY = 'fileState'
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
      const settings = local && local.planId === planId ? local.settings : { step: 'scale' as Step, ...saved }
      const file = await get<{ planId: string; settings: Settings }>(FILE_STATE_KEY, db).catch(() => undefined)
      const project: Project = { ...initial, ...settings, plan: saved.plan }
      useProject.setState({ ...project, step: clampStep(project), // Stan zapisany przez starszą wersję nie ma nowszych pól; ich brak to nie zmiana względem pliku.
        fileState: file?.planId === planId ? { ...settingsOf(initial), ...file.settings } : null })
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
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ planId, settings: settingsOf(s) }))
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
    if (s.fileState !== prev.fileState) {
      const write = s.fileState ? set(FILE_STATE_KEY, { planId, settings: s.fileState }, db) : del(FILE_STATE_KEY, db)
      write.catch((e) => console.warn('Zapis stanu pliku nie powiódł się', e))
    }
    clearTimeout(timer)
    timer = setTimeout(saveSettings, 300)
  })
  window.addEventListener('pagehide', saveSettings)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSettings() })
}
