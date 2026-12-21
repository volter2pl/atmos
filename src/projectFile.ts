import { constrain, defaultPlacements, heightAboveEars, placementToLocal, snapModules, type Placement, type Placements, type Point } from './acoustics/geometry'
import { getLayout, MODES } from './acoustics/layouts'
import { NAME_LENGTH, type Person } from './acoustics/seats'
import type { Wall } from './acoustics/walls'
import { BLANK_SCALE } from './blankPlan'
import { MAX_FURNITURE, type Furniture } from './furniture'
import type { Anchor, Measure, WallLine } from './measures'
import { clampStep, initial, MAX_PEOPLE, settingsOf, STEPS, type Project } from './store'

/**
 * Plik projektu: JSON z ustawieniami i obrazem planu, więc wystarcza do odtworzenia projektu na innym komputerze.
 * Zawartość pliku jest niezaufana – przy wczytaniu każde pole jest sprawdzane.
 */
const FORMAT = 'atmos-planer'
const VERSION = 1
export const PROJECT_SUFFIX = '.atmos.json'
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

export class ProjectFileError extends Error {}

export async function serializeProject(p: Project): Promise<string> {
  if (!p.plan) throw new ProjectFileError('Brak planu do wyeksportowania.')
  const settings = Object.fromEntries(Object.keys(initial).filter((k) => k !== 'plan').map((k) => [k, p[k as keyof Project]]))
  const { blob, width, height, blank } = p.plan
  const plan = { type: blob.type, width, height, data: toBase64(new Uint8Array(await blob.arrayBuffer())), ...(blank ? { blank } : {}) }
  return JSON.stringify({ format: FORMAT, version: VERSION, settings, plan })
}

/** Projekt bez obrazu planu i nazwy pliku: tyle dostaje serwer dla agentów. Czyta go też parseProject. */
export function serializeWithoutImage(p: Project): string {
  if (!p.plan) throw new ProjectFileError('Brak planu do wysłania.')
  const { width, height, blank } = p.plan
  return JSON.stringify({
    format: FORMAT, version: VERSION, settings: { ...settingsOf(p), fileName: '' },
    plan: { type: 'image/png', width, height, data: '', ...(blank ? { blank } : {}) },
  })
}

export const projectFileName = (planName: string) =>
  `${planName.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_') || 'projekt'}${PROJECT_SUFFIX}`

export function parseProject(text: string): Project {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ProjectFileError('To nie jest plik projektu Atmos Planer.')
  }
  const file = obj(raw)
  if (file?.format !== FORMAT) throw new ProjectFileError('To nie jest plik projektu Atmos Planer.')
  if (typeof file.version !== 'number' || file.version > VERSION)
    throw new ProjectFileError('Ten projekt zapisano w nowszej wersji aplikacji. Odśwież stronę i spróbuj ponownie.')
  const s = obj(file.settings)
  const img = obj(file.plan)
  const width = num(img?.width, 1, 20000)
  const height = num(img?.height, 1, 20000)
  if (!s || !img || !width || !height || typeof img.data !== 'string' || !IMAGE_TYPES.includes(img.type as string))
    throw new ProjectFileError('Plik projektu jest uszkodzony.')
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = fromBase64(img.data)
  } catch {
    throw new ProjectFileError('Plik projektu jest uszkodzony.')
  }

  const ruler = obj(s.ruler)
  const [a, b] = [point(ruler?.a), point(ruler?.b)]
  const blank = img.blank === true
  const p: Project = {
    ...initial,
    plan: { blob: new Blob([bytes], { type: img.type as string }), width, height, pages: 1, ...(blank ? { blank } : {}) },
    fileName: typeof s.fileName === 'string' ? s.fileName.slice(0, 200) : '',
    ceiling: num(s.ceiling, 1.8, 8) ?? initial.ceiling,
    ear: num(s.ear, 0.6, 1.6) ?? initial.ear,
    ruler: a && b ? { a, b } : null,
    rulerCm: num(s.rulerCm, 0.1, 10000),
    // Pusty arkusz ma stałą skalę i nie ma kroku, w którym dałoby się ją poprawić.
    ...(blank ? BLANK_SCALE : {}),
    tv: point(s.tv),
    tvInches: num(s.tvInches, 20, 200) ?? initial.tvInches,
    listener: point(s.listener),
    heading: num(s.heading, -100, 100) ?? 0,
    rotation: (((Math.round(num(s.rotation, -8, 8) ?? 0) % 8) + 8) % 8),
    viewRotation: (((Math.round(num(s.viewRotation, -4, 4) ?? 0) % 4) + 4) % 4),
    symmetric: bool(s.symmetric, initial.symmetric),
    angleSnap: bool(s.angleSnap, initial.angleSnap),
    tvFollows: bool(s.tvFollows, initial.tvFollows),
    calibrated: bool(s.calibrated, initial.calibrated),
    // Starsze pliki nie mają trybu: to projekty ocenione dla filmu.
    mode: MODES.find((m) => m === s.mode) ?? initial.mode,
    enabledIntegrated: bool(s.enabledIntegrated, initial.enabledIntegrated),
    showMeasures: bool(s.showMeasures, true),
    showPeople: bool(s.showPeople, true),
    walls: list(s.walls).flatMap(wall),
    furniture: list(s.furniture).flatMap(furniture).filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i).slice(0, MAX_FURNITURE),
    measures: list(s.measures).flatMap(measure),
    people: list(s.people).flatMap(person).filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i).slice(0, MAX_PEOPLE),
  }
  const layout = typeof s.layoutId === 'string' ? getLayout(s.layoutId) : undefined
  if (layout) {
    p.layoutId = layout.id
    const h = heightAboveEars(p.ceiling, p.ear)
    const saved = obj(s.placements) ?? {}
    const fallback = defaultPlacements(layout, 3)
    const placements: Placements = {}
    for (const def of layout.speakers) {
      const pl = placement(saved[def.id], def.kind) ?? fallback[def.id]
      const l = placementToLocal(pl, h)
      // Także plik z zewnątrz nie może wyprowadzić głośnika poza kąty Dolby.
      placements[def.id] = constrain(def, l.fwd, l.right, h, { ...placements, [def.id]: pl })
    }
    // Także plik z zewnątrz nie odsunie przetwornika wbudowanego od jego głośnika.
    p.placements = p.enabledIntegrated ? snapModules(layout, placements, h) : placements
  }
  // Nie wpuszczamy do kroku, dla którego brakuje danych.
  const step = s.step === 'height' ? 'walls' : STEPS.find((x) => x === s.step)
  p.step = clampStep({ ...p, step: !step || step === 'import' ? 'design' : step })
  return p
}

const obj = (v: unknown) => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null

function point(v: unknown): Point | null {
  const o = obj(v)
  const x = num(o?.x, -1e5, 1e5)
  const y = num(o?.y, -1e5, 1e5)
  return x === null || y === null ? null : { x, y }
}
function wall(v: unknown): Wall[] {
  const o = obj(v)
  const id = num(o?.id, 1, 1e6)
  const points = list(o?.points).map(point)
  return id !== null && points.length > 1 && points.every((q) => q !== null) ? [{ id, points: points as Point[] }] : []
}
function furniture(v: unknown): Furniture[] {
  const o = obj(v)
  const id = num(o?.id, 1, 1e6)
  const at = point(o?.at)
  const [width, depth] = [num(o?.width, 1e-3, 1e5), num(o?.depth, 1e-3, 1e5)]
  return id !== null && at && width && depth ? [{ id, name: typeof o?.name === 'string' ? o.name.slice(0, NAME_LENGTH) : '', at, width, depth }] : []
}
function person(v: unknown): Person[] {
  const o = obj(v)
  const id = num(o?.id, 1, 1e6)
  const at = point(o?.at)
  return id !== null && at ? [{ id, name: typeof o?.name === 'string' ? o.name.slice(0, NAME_LENGTH) : '', at }] : []
}
function anchor(v: unknown): Anchor | null {
  const o = obj(v)
  if (!o) return null
  if (typeof o.speaker === 'string') return { speaker: o.speaker }
  const pt = point(o.point)
  const line = list(o.wall).map(point)
  if (!pt) return null
  return line.length === 2 && line[0] && line[1] ? { point: pt, wall: line as WallLine } : { point: pt }
}
function measure(v: unknown): Measure[] {
  const o = obj(v)
  const id = num(o?.id, 1, 1e6)
  const [a, b] = [anchor(o?.a), anchor(o?.b)]
  const axis = o?.axis === 'h' || o?.axis === 'v' || o?.axis === 'wall' ? o.axis : null
  return id !== null && a && b ? [{ id, a, b, axis }] : []
}
function placement(v: unknown, kind: Placement['kind']): Placement | null {
  const o = obj(v)
  if (!o || o.kind !== kind) return null
  const n = (k: string) => num(o[k], -360, 360)
  if (kind === 'bed') {
    const [azimuth, distance] = [n('azimuth'), n('distance')]
    return azimuth !== null && distance !== null ? { kind, azimuth, distance } : null
  }
  if (kind === 'top') {
    const [elevation, lateral] = [num(o.elevation, 1, 179), n('lateral')]
    return elevation !== null && lateral !== null ? { kind, elevation, lateral } : null
  }
  const [fwd, right] = [n('fwd'), n('right')]
  if (kind === 'reflected') {
    const up = num(o.up, -3, 5)
    return fwd !== null && right !== null && up !== null ? { kind, fwd, right, up } : null
  }
  return fwd !== null && right !== null ? { kind, fwd, right } : null
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
function fromBase64(text: string) {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export async function downloadProject(p: Project) {
  const url = URL.createObjectURL(new Blob([await serializeProject(p)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = projectFileName(p.fileName)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function readProjectFile(file: File): Promise<Project> {
  const p = parseProject(await file.text())
  try {
    const bmp = await createImageBitmap(p.plan!.blob)
    p.plan = { ...p.plan!, width: bmp.width, height: bmp.height }
    bmp.close()
  } catch {
    throw new ProjectFileError('Nie udało się odczytać planu zapisanego w projekcie.')
  }
  return p
}
