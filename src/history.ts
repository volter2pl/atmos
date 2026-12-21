import { create } from 'zustand'
import { clampStep, initial, useProject, type Project } from './store'

// Cofanie zmian projektu. Krok kreatora, obrót widoku i sam plan nie są cofane: nowy plan zaczyna historię od zera.
const SKIP = ['step', 'plan', 'fileName', 'viewRotation'] as const
type Snapshot = Omit<Project, (typeof SKIP)[number]>
const KEYS = Object.keys(initial).filter((k) => !(SKIP as readonly string[]).includes(k)) as (keyof Snapshot)[]
const LIMIT = 100
/** Zmiany następujące po sobie szybciej (przeciąganie, wpisywanie liczby) tworzą jeden krok historii. */
const QUIET_MS = 600

const snapshot = (s: Project) => Object.fromEntries(KEYS.map((k) => [k, s[k]])) as unknown as Snapshot

export const useHistory = create<{ past: Snapshot[]; future: Snapshot[] }>(() => ({ past: [], future: [] }))

let burst: ReturnType<typeof setTimeout> | undefined
let applying = false
const endBurst = () => {
  clearTimeout(burst)
  burst = undefined
}

useProject.subscribe((s, prev) => {
  if (applying) return
  if (s.plan !== prev.plan) {
    endBurst()
    return useHistory.setState({ past: [], future: [] })
  }
  if (!KEYS.some((k) => s[k] !== prev[k])) return
  if (burst === undefined) useHistory.setState((h) => ({ past: [...h.past.slice(1 - LIMIT), snapshot(prev)], future: [] }))
  else if (useHistory.getState().future.length) useHistory.setState({ future: [] })
  clearTimeout(burst)
  burst = setTimeout(endBurst, QUIET_MS)
})

function travel(from: 'past' | 'future') {
  const h = useHistory.getState()
  const target = h[from].at(-1)
  if (!target) return
  endBurst()
  const s = useProject.getState()
  const current = snapshot(s)
  applying = true
  try {
    useProject.setState({
      ...target, activeWall: null, hoverWall: null, hoverMeasure: null,
      step: clampStep({ ...s, ...target }),
    })
  } finally {
    applying = false
  }
  const rest = h[from].slice(0, -1)
  useHistory.setState(from === 'past' ? { past: rest, future: [...h.future, current] } : { future: rest, past: [...h.past, current] })
}

/** Akcja, która zawsze jest osobnym krokiem historii, nawet tuż po innej zmianie. */
const discrete = (action: () => void) => () => asOneStep(action)
/** Wykonuje zmiany jako jeden, osobny krok historii (używa tego m.in. API agentów). */
export function asOneStep<T>(action: () => T): T {
  endBurst()
  try {
    return action()
  } finally {
    endBurst()
  }
}

/** Wykonuje zmiany i wycofuje je bez śladu w historii; zwraca wynik akcji. */
export function withoutTrace<T>(action: () => T): T {
  const saved = useProject.getState()
  const h = useHistory.getState()
  endBurst()
  try {
    return action()
  } finally {
    applying = true
    try {
      useProject.setState(saved, true)
    } finally {
      applying = false
    }
    endBurst()
    useHistory.setState(h, true)
  }
}

export const revertToFile = discrete(() => useProject.getState().revertToFile())
export const undo = () => travel('past')
export const redo = () => travel('future')

/** Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y poza polami tekstowymi, które mają własne cofanie. */
export function bindUndoKeys() {
  const onKey = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    const t = e.target
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return
    const key = e.key.toLowerCase()
    if (key === 'z' && !e.shiftKey) undo()
    else if ((key === 'z' && e.shiftKey) || key === 'y') redo()
    else return
    e.preventDefault()
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}
