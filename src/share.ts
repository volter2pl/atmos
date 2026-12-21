import { blankPlan } from './blankPlan'
import { asOneStep } from './history'
import type { ImportedPlan } from './planImport'
import { parseProject, serializeWithoutImage } from './projectFile'
import { clampStep, settingsOf, useProject, type Project } from './store'

/**
 * Wymiana projektu z serwerem MCP (docs/mcp.md): wysyłamy ustawienia bez obrazu planu, a wynik agenta wraca linkiem #ai=KOD.
 * Nic nie wychodzi z przeglądarki bez kliknięcia użytkownika.
 */

/** Adres serwera MCP ustawiany przy budowaniu; bez niego planer pokazuje tylko wersję lokalną. */
export const MCP_URL = ((import.meta.env.VITE_MCP_URL as string | undefined) ?? '').trim().replace(/\/+$/, '').replace(/\/mcp$/, '')

/** Kod, pod którym wysłano otwarty projekt; po nim poznajemy, że wynik do niego należy */
const LINK_KEY = 'atmos-planer-ai'
const readLinks = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LINK_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Nowy plan to inny projekt, więc wyniki dla poprzedniego już do niego nie pasują. Wywołaj po restoreProject(). */
export function watchShared() {
  useProject.subscribe((s, prev) => {
    if (s.plan !== prev.plan) localStorage.removeItem(LINK_KEY)
  })
}

async function request(path: string, init?: RequestInit): Promise<any> {
  if (!MCP_URL) throw new Error('Ten planer nie ma ustawionego serwera MCP.')
  let res: Response
  try {
    res = await fetch(`${MCP_URL}${path}`, init)
  } catch {
    throw new Error('Nie udało się połączyć z serwerem. Sprawdź internet i spróbuj ponownie.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : `Serwer odpowiedział błędem ${res.status}.`)
  return data
}

export async function shareProject(p: Project): Promise<{ code: string; expires: string }> {
  const { code, expires } = await request('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: serializeWithoutImage(p) })
  // Plan mógł się zmienić w trakcie wysyłania.
  if (useProject.getState().plan === p.plan) localStorage.setItem(LINK_KEY, JSON.stringify([...readLinks(), code].slice(-20)))
  return { code, expires }
}

export interface AiResult {
  project: Project
  /** Wynik powstał z otwartego projektu: zmieniamy tylko ustawienia, a rzut zostaje */
  matches: boolean
}

export async function fetchResult(code: string): Promise<AiResult> {
  if (!/^[a-z0-9]{1,40}$/.test(code)) throw new Error('Nieprawidłowy kod wyniku.')
  const { root, project: raw } = await request(`/api/projects/${code}`)
  const project = parseProject(JSON.stringify(raw))
  const plan = useProject.getState().plan
  return { project, matches: Boolean(plan && readLinks().includes(root) && plan.width === project.plan!.width && plan.height === project.plan!.height) }
}

export async function applyResult({ project, matches }: AiResult) {
  const s = useProject.getState()
  if (matches) {
    const { fileName: _name, viewRotation: _view, step: _step, ...settings } = settingsOf(project)
    asOneStep(() => s.patch({ ...settings, step: clampStep({ ...s, ...settings, step: 'design' }), measuring: false, activeWall: null }))
    return
  }
  const plan = project.plan!.blank ? blankPlan() : await whitePlan(project.plan!)
  s.openProject({ ...project, plan, fileName: 'Projekt z AI' })
}

/** Biały obraz o wymiarach planu: rzut został w innej przeglądarce, a pozycje są w jego pikselach. */
async function whitePlan({ width, height }: ImportedPlan): Promise<ImportedPlan> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Ten projekt ma za duży plan, żeby go tu otworzyć.')
  return { blob, width, height, pages: 1 }
}
