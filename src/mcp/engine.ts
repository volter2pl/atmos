import { createApi, AtmosError, type Env } from '../agent/api'
import { settingsOf, useProject, type Project } from '../store'

/**
 * Silnik serwera MCP: wykonuje polecenia API agentów (src/agent/api.ts) na wskazanym projekcie i oddaje nowy projekt.
 * Nie ma własnych obliczeń ani drugiego opisu poleceń.
 *
 * Stan aplikacji (useProject) jest jeden na proces, a serwer obsługuje wiele osób. Dlatego cały dostęp do niego jest w isolated():
 * działa synchronicznie, wczytuje projekt i po sobie sprząta, więc żądania nie widzą nawzajem swoich danych.
 */

/** Polecenia zmieniające projekt */
export const CHANGES = [
  'plan.blank', 'room.set', 'tv.set', 'tv.move', 'tv.size', 'listener.move',
  'walls.add', 'walls.remove', 'walls.move', 'walls.clear',
  'furniture.add', 'furniture.move', 'furniture.resize', 'furniture.rename', 'furniture.remove',
  'layout.select', 'layout.rotate', 'layout.alignToTv', 'layout.alignToRoom',
  'speakers.move', 'speakers.place', 'speakers.height', 'speakers.reset', 'speakers.fit', 'speakers.snap', 'speakers.alignTop', 'options.set',
  'people.add', 'people.move', 'people.rename', 'people.remove', 'measures.add', 'measures.remove',
]
/** Polecenia, które tylko czytają; ich wynik wraca do agenta w całości */
export const QUERIES = [
  'status', 'state', 'convert', 'distance', 'walls.list', 'walls.distances', 'furniture.list', 'layouts', 'speakers.list',
  'options.get', 'people.list', 'measures.list', 'evaluate', 'probe', 'map',
]
/** Reszta poleceń API nie ma sensu w MCP: pliki, historia, interfejs i funkcje jako argumenty zastępują narzędzia. */
const ALLOWED = new Set([...CHANGES, ...QUERIES])

/** Więcej narożników ścian nie ma żaden pokój, a czas obliczeń rośnie z ich liczbą. */
const MAX_WALL_POINTS = 400

const env: Env = {
  kind: 'node',
  openProject: () => { throw new AtmosError('Niedostępne przez MCP.') },
  saveProject: () => { throw new AtmosError('Niedostępne przez MCP.') },
}
const atmos = createApi(env)
export const apiHelp = (topic?: string) => String(atmos.help(topic))

export interface Command {
  command: string
  args?: unknown[]
}

/** Błąd, który agent może naprawić sam; message idzie wprost do niego. */
export class CommandError extends Error {}

const checkSize = (p: Project) => {
  if (p.walls.reduce((sum, w) => sum + w.points.length, 0) > MAX_WALL_POINTS) throw new CommandError(`Za dużo ścian: najwyżej ${MAX_WALL_POINTS} narożników w projekcie.`)
}

/** null = nowy projekt na pustym arkuszu 20 × 20 m. */
function isolated<T>(project: Project | null, action: () => T): T {
  if (project) checkSize(project)
  const s = useProject.getState()
  if (project) s.openProject(project)
  else {
    s.restart()
    s.startBlank()
  }
  try {
    return action()
  } finally {
    s.restart()
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Zmiany zwracają zwykle całą listę głośników; agentowi wystarczy, co zostało przycięte i jakie id powstało. */
function brief(res: unknown): unknown {
  if (Array.isArray(res) && res.every((x) => isObj(x) && 'clamped' in x)) return res
  if (!isObj(res)) return undefined
  if ('clamped' in res) {
    const { speaker, ...rest } = res
    return { at: isObj(speaker) ? speaker.at : undefined, ...rest }
  }
  return 'id' in res ? { id: res.id } : undefined
}

function call({ command, args = [] }: Command): unknown {
  const name = command.replace(/^atmos\./, '')
  if (!ALLOWED.has(name)) throw new CommandError(`Nieznane polecenie "${command}". Dostępne: ${[...ALLOWED].join(', ')}.`)
  const fn = name.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], atmos) as (...a: unknown[]) => unknown
  try {
    const res = fn(...args)
    checkSize(useProject.getState())
    return QUERIES.includes(name) ? res : brief(res)
  } catch (e) {
    // Także TypeError: argumenty pisze agent, więc zły kształt danych to jego błąd do poprawienia, a nie awaria serwera.
    throw new CommandError(`${name}: ${e instanceof Error ? e.message : String(e)}`)
  }
}

export interface Outcome {
  project: Project
  results: { command: string; result: unknown }[]
}

/** Wykonuje polecenia po kolei i zwraca zmieniony projekt; wejściowy zostaje nietknięty. */
export function run(project: Project | null, commands: Command[] = [], deadline = Infinity): Outcome {
  return isolated(project, () => {
    const results: Outcome['results'] = []
    for (const c of commands) {
      if (Date.now() > deadline) throw new CommandError('Przekroczono czas obliczeń. Podziel zadanie na mniejsze wywołania.')
      const result = call(c)
      if (result !== undefined) results.push({ command: c.command, result })
    }
    const s = useProject.getState()
    return { project: { ...settingsOf(s), plan: s.plan }, results }
  })
}

/** Jedno polecenie odczytu na projekcie. */
export const ask = <T = any>(project: Project, command: string, ...args: unknown[]) =>
  run(project, [{ command, args }]).results[0].result as T

export const compare = (project: Project, ids?: string[]) => isolated(project, () => {
  try {
    return atmos.compare(ids)
  } catch (e) {
    throw new CommandError(e instanceof Error ? e.message : String(e))
  }
})
