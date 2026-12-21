import { ActionIcon, Group, Paper, Stack, Text, Tooltip } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { IconMaximize, IconMinus, IconPlus, IconRotate, IconRotateClockwise } from '@tabler/icons-react'
import type Konva from 'konva'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Arc, Arrow, Circle, Group as KGroup, Label, Layer, Line, Rect, Shape, Stage, Tag, Text as KText } from 'react-konva'
import {
  heightAboveEars, localToPlan, placementToLocal, planToLocal, reach, roomAxis, snapCenter, snapReference, snapOrtho, toDeg, toRad, topReferenceOf, type Placements, type Point,
} from '../acoustics/geometry'
import { getLayout, type SpeakerDef, type Layout, MODE_NAME, playing, plays } from '../acoustics/layouts'
import { computeGrid, createEvaluator, validContour, type Level, type Quality } from '../acoustics/model'
import { ENABLED, reflectionAt } from '../acoustics/reflection'
import { RING_GAP_DEG, seatRing, type SeatRing } from '../acoustics/ring'
import {
  alignCorner, closedRooms, isBlocked, pointToward, polygonArea, polygonLabelPoint, wallDistances, wallNormal, type Wall,
} from '../acoustics/walls'
import { tvWallDistances } from '../analysis'
import { furnitureGaps, sideLine } from '../furniture'
import { personName, type Person, levelNames, ratingOf } from '../acoustics/seats'
import { LEVEL_INK, paintGrid } from '../heatmap'
import { CATEGORY_NAME, coverageOf } from '../acoustics/coverage'
import { useLevelColors } from './useLevelColors'
import { asOneStep } from '../history'
import { createMeasure, lengthM, pickAnchor, resolveMeasure, type Anchor, type Measure, type WallLine } from '../measures'
import { pxPerM as pxPerMOf, sourcesOf, speakerPoints, systemHeading, tvLocal, useProject, visibleFrom, wallSegments } from '../store'
import { FURNITURE_COLOR, FurnitureShape } from './FurnitureShape'
import { PartRows } from './Seats'

const INK = '#1a1a19'
const ACCENT = '#184f95'
const TOOL = '#c2410c'
const MEASURE = '#6d28d9'
const WALL = '#0f766e'
const BLOCKED = '#b91c1c'
/** Zasięg chwytania środka głośnika [px ekranu] */
const SNAP_PX = 22
/** Zasięg przyciągania głośnika centralnego do osi i do telewizora [px ekranu] */
const CENTER_SNAP_PX = 10
/** Zaokrąglenie długości ściany rysowanej na pustym arkuszu [m] */
const SHEET_STEP = 0.05
/** Zaokrąglenie przy przeciąganiu ścian (na pustym arkuszu) i boków mebli [m]; większe byłoby widać jako skoki */
const DRAG_STEP = 0.01
const cm = (m: number) => `${Math.round(m * 100)} cm`
/** Obraca wektor o deg stopni (zgodnie z ruchem wskazówek zegara na ekranie, bo oś y idzie w dół). */
const turn = (v: Point, deg: number): Point => {
  const c = Math.cos(toRad(deg))
  const s = Math.sin(toRad(deg))
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}
const along = (from: Point, angle: number, len: number): Point => ({ x: from.x + Math.cos(angle) * len, y: from.y + Math.sin(angle) * len })

export function PlanCanvas() {
  const p = useProject()
  const { ref, width, height } = useElementSize()
  const stageRef = useRef<Konva.Stage>(null)
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const [pending, setPending] = useState<Point | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [measureStart, setMeasureStart] = useState<Anchor | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  /** Miejsce, wokół którego pokazujemy pierścień otoczenia: 0 = główne, inne = id osoby; tylko po najechaniu i przy przeciąganiu */
  const [ringSeat, setRingSeat] = useState<number | null>(null)
  const [tvHover, setTvHover] = useState(false)
  /** Ściana wskazana myszą i stan sprzed jej przeciągania */
  const [wallHover, setWallHover] = useState<string | null>(null)
  const [wallDrag, setWallDrag] = useState<{ walls: Wall[]; measures: Measure[]; from: Point } | null>(null)
  /** Długość ściany wpisywana z klawiatury [cm] */
  const [typed, setTyped] = useState('')
  const plan = p.plan!
  const scale = pxPerMOf(p)
  const heading = systemHeading(p)
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  const h = heightAboveEars(p.ceiling, p.ear)
  /** Obrót widoku [deg]; tylko ekran: napisy obracamy z powrotem, żeby zostały poziome. */
  const rot = p.viewRotation * 90

  useEffect(() => {
    let live = true
    void createImageBitmap(plan.blob).then((b) => live && setImg(b))
    return () => { live = false }
  }, [plan.blob])
  const { patch } = p
  useEffect(() => { setPending(null); setTvHover(false); setTyped(''); patch({ movingFurniture: false, hoverFurniture: null }) }, [p.step, patch])
  useEffect(() => {
    if (!p.measuring) return setMeasureStart(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (measureStart) setMeasureStart(null)
      else p.patch({ measuring: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [p.measuring, p.patch, measureStart])

  useEffect(() => {
    if (!pending) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPending(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending])

  const fit = useCallback(() => {
    if (!width || !height) return
    const box = planBox()
    const [pw, ph] = rot % 180 ? [box.h, box.w] : [box.w, box.h]
    const s = Math.min(width / pw, height / ph) * 0.96
    const c = turn({ x: (box.x + box.w / 2) * s, y: (box.y + box.h / 2) * s }, rot)
    setView({ scale: s, x: width / 2 - c.x, y: height / 2 - c.y })
  }, [width, height, plan, rot])
  useEffect(fit, [fit])

  const zoomAt = (cx: number, cy: number, factor: number) =>
    setView((v) => {
      const s = Math.min(8, Math.max(0.05, v.scale * factor))
      return { scale: s, x: cx - ((cx - v.x) * s) / v.scale, y: cy - ((cy - v.y) * s) / v.scale }
    })

  const pointer = (): Point | null => stageRef.current?.getRelativePointerPosition() ?? null
  const drawing = p.step === 'scale' || p.step === 'tv' || p.step === 'walls'
  const design = p.step === 'design' && layout && p.listener && scale
  const moving = p.step === 'design' && p.movingFurniture
  const measuring = Boolean(design) && p.measuring && !moving
  const u = 1 / view.scale // 1 px ekranu w jednostkach planu
  const spk = design ? speakerPoints(p) : {}
  const wallLines = measuring ? p.walls.flatMap((w) => w.points.slice(1).map((q, i): WallLine => [w.points[i], q])) : []
  const pick = (pt: Point) => pickAnchor(pt, spk, SNAP_PX * u, wallLines)
  const snapTo = (from: Point, to: Point) => snapOrtho(from, to, p.step === 'scale' ? 3 : 7)

  // --- Ściany ---
  const activeWall = p.walls.find((w) => w.id === p.activeWall)
  const wallEnd = activeWall?.points.at(-1)
  const wallVertices = p.walls.flatMap((w) => w.points)
  const sheetStep = plan.blank && scale ? SHEET_STEP * scale : null
  /** Chwyta istniejący narożnik, a poza nim prostuje do pionu i poziomu i wyrównuje do pozostałych narożników. */
  const wallSnapAt = (pt: Point): { point: Point; guides: Point[] } => {
    const corner = wallVertices.find((v) => Math.hypot(v.x - pt.x, v.y - pt.y) < 12 * u)
    if (corner) return { point: corner, guides: [] }
    const q = wallEnd ? snapTo(wallEnd, pt) : pt
    return alignCorner(q, wallEnd, wallVertices, 10 * u, sheetStep)
  }
  const typedCm = Number(typed.replace(',', '.')) || 0
  /** Koniec ściany o wpisanej długości, w kierunku wskazanym myszą; null, gdy brakuje długości lub kierunku. */
  const typedEnd = wallEnd && cursor && scale && typedCm > 0 ? pointToward(wallEnd, snapTo(wallEnd, cursor), (typedCm / 100) * scale) : null
  const addWall = (q: Point) => {
    setTyped('')
    const first = activeWall && activeWall.points.length > 2 ? activeWall.points[0] : null
    // Wpisane długości, które wracają do pierwszego narożnika, zamykają pokój mimo zaokrągleń.
    const closes = first !== null && Math.hypot(q.x - first.x, q.y - first.y) < 0.01 * (scale ?? 1)
    p.addWallPoint(closes ? first : q)
    if (closes) p.finishWall()
  }
  const { finishWall } = p
  useEffect(() => (p.step === 'walls' ? () => finishWall() : undefined), [p.step, finishWall])
  const onWallKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') return typed ? setTyped('') : finishWall()
    if (e.key === 'Backspace') {
      e.preventDefault()
      return typed ? setTyped(typed.slice(0, -1)) : p.undoWallPoint()
    }
    if (!wallEnd) return
    if (e.key === 'Enter' && typed) {
      e.preventDefault() // fokus mógł zostać na przycisku „Dalej”
      if (typedEnd) addWall(typedEnd)
      return
    }
    const next = typed + e.key.replace('.', ',')
    if (e.key.length === 1 && /^\d{1,4}(,\d?)?$/.test(next)) { e.preventDefault(); setTyped(next) }
  }
  const wallKey = useRef(onWallKey)
  useEffect(() => { wallKey.current = onWallKey })
  useEffect(() => {
    if (p.step !== 'walls') return
    const onKey = (e: KeyboardEvent) => wallKey.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [p.step])

  /** Przesunięcie ściany za myszą: tylko prostopadle, z chwytaniem linii innych narożników. */
  const dragWall = (id: number, index: number, by: Point, base: { walls: Wall[]; measures: Measure[] }) => {
    const pts = base.walls.find((w) => w.id === id)!.points
    const [a, b] = [pts[index], pts[index + 1]]
    const n = wallNormal(a, b)
    const along = (q: Point) => (q.x - a.x) * n.x + (q.y - a.y) * n.y
    let offset = by.x * n.x + by.y * n.y
    if (a.x === b.x || a.y === b.y) {
      const others = base.walls.flatMap((w) => w.points).filter((q) => Math.abs(along(q)) > 1e-6)
      offset = along(alignCorner({ x: a.x + n.x * offset, y: a.y + n.y * offset }, a, others, 8 * u, plan.blank && scale ? DRAG_STEP * scale : null).point)
    }
    p.moveWall(id, index, offset, base)
  }

  const onClick = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const pt = pointer()
    if (!pt) return
    // Klik w ustawiony telewizor lub miejsce to nieudane przeciągnięcie, a nie wskazywanie od nowa.
    // Mebel nie jest początkiem ściany; w trakcie rysowania linii klik przez niego przechodzi.
    if (e.target.name() === 'furniture' || e.target.findAncestor('.furniture')) return
    if (p.step === 'tv' && !pending && (e.target.findAncestor('.tv') || e.target.findAncestor('.listener'))) return
    if (measuring) {
      const anchor = pick(pt)
      if (!measureStart) return setMeasureStart(anchor)
      const r = resolveMeasure(createMeasure(0, measureStart, anchor, spk), spk)
      if (!r || Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y) < 5) return
      p.addMeasure(measureStart, anchor)
      return setMeasureStart(null)
    }
    if (!drawing) return
    if (p.step === 'walls') {
      // Klawisze mają trafiać do rysowania, a nie do pola albo przycisku w panelu.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (typedEnd) return addWall(typedEnd)
      const q = wallSnapAt(pt).point
      // Ponowne kliknięcie końca (także dwuklik) zamyka linię.
      if (wallEnd && Math.hypot(q.x - wallEnd.x, q.y - wallEnd.y) < 8 * u) { setTyped(''); return p.finishWall() }
      return addWall(q)
    }
    if (!pending) return setPending(pt)
    // Telewizor: miejsce zostaje tam, gdzie kliknięto; równolegle do ścian układa się sama oś (roomAxis).
    const end = p.step === 'tv' ? pt : snapTo(pending, pt)
    if (Math.hypot(end.x - pending.x, end.y - pending.y) < 5) return
    if (p.step === 'scale') p.setRuler({ a: pending, b: end }, null)
    else p.setView(pending, end)
    setPending(null)
  }

  // --- Mapa jakości ---
  const sources = useMemo(() => sourcesOf(p), [p.layoutId, p.placements, p.ceiling, p.ear])
  const on = useMemo(() => (layout ? playing(layout, sources, p.mode) : null), [layout, sources, p.mode])
  const segments = useMemo(() => wallSegments(p), [p.walls, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const tv = useMemo(() => tvLocal(p), [p.tv, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const grid = useMemo(
    () => (on?.sources.length ? computeGrid(on.layout, on.sources, p.calibrated, visibleFrom(segments), tv) : null),
    [on, p.calibrated, segments, tv],
  )
  const colors = useLevelColors()
  const raster = useMemo(() => (grid ? paintGrid(grid, colors) : null), [grid, colors])
  const contour = useMemo(() => (grid ? validContour(grid) : []), [grid])
  const evaluate = useMemo(
    () => (on?.sources.length ? createEvaluator(on.layout, on.sources, p.calibrated, tv) : null),
    [on, p.calibrated, tv],
  )

  let probe: Quality | null = null
  if (design && !measuring && cursor && !dragging && !active && !tvHover && ringSeat === null && p.hoverFurniture === null && evaluate && grid) {
    const l = planToLocal(cursor, p.listener!, heading, scale)
    const j = Math.round((l.fwd - grid.fwd0) / grid.step)
    const i = Math.round((l.right - grid.right0) / grid.step)
    if (i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && grid.inside[j * grid.cols + i]) probe = evaluate(l.fwd, l.right)
  }

  /** Wymiary od telewizora do ścian: po najechaniu i podczas przeciągania */
  const tvDistances = tvHover && !measuring && !pending && (p.step === 'tv' || p.step === 'design') ? tvWallDistances(p) : []
  /** Odległości wskazanego mebla od ścian; „0 cm” przy ścianie nic nie mówi */
  const hovered = scale && (moving || (p.step === 'walls' && !activeWall)) ? p.furniture.find((f) => f.id === p.hoverFurniture) : undefined
  const furnitureDistances = hovered ? furnitureGaps(hovered, p.walls).filter((g) => g.distance > 0.005 * scale!) : []
  /** Czy napis z powierzchnią w tym miejscu zachodziłby na mebel */
  const underFurniture = (q: Point) => {
    const [w, h] = rot % 180 ? [16 * u, 50 * u] : [50 * u, 16 * u]
    return p.furniture.some((f) => Math.abs(f.at.x - q.x) < f.width / 2 + w && Math.abs(f.at.y - q.y) < f.depth / 2 + h)
  }
  const activeDef = layout?.speakers.find((s) => s.id === active)
  const hoverAnchor = measuring && cursor ? pick(cursor) : null
  const snapped = hoverAnchor && 'speaker' in hoverAnchor ? spk[hoverAnchor.speaker] : null
  // Chwycona ściana lub narożnik: znacznik w miejscu, do którego miarka się przyklei.
  const wallSnap = hoverAnchor && 'point' in hoverAnchor && hoverAnchor.point !== cursor ? hoverAnchor.point : null
  const measurePreview = measureStart && hoverAnchor
    ? resolveMeasure(createMeasure(0, measureStart, hoverAnchor, spk), spk) : null
  const startPoint = measureStart && resolveMeasure({ id: 0, a: measureStart, b: measureStart, axis: null }, spk)?.a
  const preview = pending && cursor ? (p.step === 'tv' ? cursor : snapTo(pending, cursor)) : null
  const toScreen = (pt: Point) => {
    const q = turn({ x: pt.x * view.scale, y: pt.y * view.scale }, rot)
    return { x: q.x + view.x, y: q.y + view.y }
  }

  return (
    <div ref={ref} style={{ position: 'absolute', inset: 0, cursor: drawing || measuring ? 'crosshair' : 'grab' }}>
      {measuring && <Hint>{measureStart ? 'Kliknij koniec miarki. Esc anuluje' : 'Kliknij ścianę lub głośnik, od którego mierzysz. Esc kończy'}</Hint>}
      {moving && <Hint>Przeciągnij mebel. Kształt zmienisz w kroku Pokój</Hint>}
      {drawing && <Hint>{typed ? typedHint(typed, typedEnd !== null) : hintFor(p.step, pending !== null || Boolean(activeWall), plan.blank, p.step === 'walls' ? p.walls.length > 0 : Boolean(p.tv && p.listener))}</Hint>}
      {width > 0 && height > 0 && (
        <Stage
          ref={stageRef} width={width} height={height} scaleX={view.scale} scaleY={view.scale} x={view.x} y={view.y} rotation={rot} draggable
          onDragMove={(e) => { if (e.target === e.target.getStage()) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })) }}
          onWheel={(e) => {
            e.evt.preventDefault()
            const c = stageRef.current!.getPointerPosition()!
            zoomAt(c.x, c.y, Math.exp(-e.evt.deltaY * 0.0012))
          }}
          onClick={onClick} onTap={onClick}
          onMouseMove={() => setCursor(pointer())} onMouseLeave={() => { if (!typed) setCursor(null) }}
        >
          <Layer>
            <Shape
              listening={false}
              sceneFunc={(ctx) => {
                const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context
                c.imageSmoothingEnabled = true
                c.imageSmoothingQuality = 'high'
                c.fillStyle = '#fff'
                c.fillRect(0, 0, plan.width, plan.height)
                if (plan.blank) drawGrid(c, plan.width, plan.height, scale, u)
                else if (img) c.drawImage(img, 0, 0)
                if (!design || !grid || !raster) return
                c.save()
                c.translate(p.listener!.x, p.listener!.y)
                c.rotate(heading)
                c.scale(scale, scale) // oś x = fwd, oś y = right, jednostka = metr
                c.globalCompositeOperation = 'multiply' // rysunek planu zostaje czytelny
                const half = grid.step / 2
                // raster ma kolumny wzdłuż right, wiersze wzdłuż fwd – zamiana osi
                c.transform(0, 1, 1, 0, 0, 0)
                c.drawImage(raster, grid.right0 - half, grid.fwd0 - half, grid.cols * grid.step, grid.rows * grid.step)
                c.transform(0, 1, 1, 0, 0, 0)
                c.globalCompositeOperation = 'source-over'
                c.beginPath()
                for (const [f1, r1, f2, r2] of contour) { c.moveTo(f1, r1); c.lineTo(f2, r2) }
                c.strokeStyle = ACCENT
                c.lineWidth = (2 * u) / scale
                c.stroke()
                c.restore()
              }}
            />
          </Layer>
          <Layer>
            {(p.step === 'walls' || p.step === 'tv' || p.step === 'design') && p.walls.map((w) => (
              <KGroup key={w.id} listening={false}>
                <Line points={w.points.flatMap((q) => [q.x, q.y])} stroke={WALL} strokeWidth={(p.hoverWall === w.id ? 6 : 3) * u} lineJoin="round" opacity={p.step === 'walls' ? 1 : 0.6} />
                {p.step === 'walls' && w.points.map((q, i) => <Circle key={i} {...q} radius={4 * u} fill="#fff" stroke={WALL} strokeWidth={2 * u} />)}
              </KGroup>
            ))}
            {p.step === 'walls' && cursor && wallDrag === null && (activeWall || p.hoverFurniture === null) && (() => {
              const { point: q, guides } = typedEnd ? { point: typedEnd, guides: [] } : wallSnapAt(cursor)
              return (
                <KGroup listening={false}>
                  {guides.map((g, i) => <Line key={i} points={[g.x, g.y, q.x, q.y]} stroke={TOOL} strokeWidth={1.2 * u} dash={[3 * u, 4 * u]} />)}
                  {guides.map((g, i) => <Circle key={`c${i}`} {...g} radius={7 * u} stroke={TOOL} strokeWidth={1.5 * u} />)}
                  {wallEnd && <Line points={[wallEnd.x, wallEnd.y, q.x, q.y]} stroke={WALL} strokeWidth={2 * u} dash={[6 * u, 4 * u]} />}
                  <Circle {...q} radius={5 * u} fill={WALL} />
                  {wallEnd && scale && <WallLength a={wallEnd} b={q} scale={scale} u={u} rot={rot} live />}
                </KGroup>
              )
            })()}
            {/* Uchwyty ścian: przeciąganie przesuwa ścianę prostopadle, zwykły klik zaczyna na niej nową linię. */}
            {p.step === 'walls' && !activeWall && p.walls.flatMap((w) => w.points.slice(1).map((q, i) => {
              const a = w.points[i]
              const key = `${w.id}-${i}`
              const n = turn(wallNormal(a, q), rot)
              return (
                <Line
                  key={key} name={`wall-${key}`} points={[a.x, a.y, q.x, q.y]} stroke={WALL} strokeWidth={6 * u} opacity={wallHover === key ? 1 : 0} hitStrokeWidth={16 * u} draggable
                  onMouseEnter={(e) => { if (wallDrag) return; setWallHover(key); setCursorStyle(e, Math.abs(n.x) > Math.abs(n.y) ? 'ew-resize' : 'ns-resize') }}
                  onMouseLeave={(e) => { if (wallDrag) return; setWallHover(null); setCursorStyle(e, '') }}
                  onClick={(e) => { setWallHover(null); setCursorStyle(e, '') }}
                  onDragStart={() => { asOneStep(() => {}); /* przesunięcie cofa się osobno, nie razem z rysowaniem */ setWallHover(key); const from = pointer(); if (from) setWallDrag({ walls: p.walls, measures: p.measures, from }) }}
                  onDragMove={(e) => {
                    e.cancelBubble = true
                    // Przesunięcie z pozycji myszy: Konva nie ustawia uchwytu ponownie, gdy mysz stoi, więc po wyzerowaniu dałby 0.
                    e.target.position({ x: 0, y: 0 })
                    const q = pointer()
                    if (wallDrag && q) dragWall(w.id, i, { x: q.x - wallDrag.from.x, y: q.y - wallDrag.from.y }, wallDrag)
                  }}
                  onDragEnd={(e) => { e.target.position({ x: 0, y: 0 }); setWallDrag(null); setWallHover(null); setCursorStyle(e, '') }}
                />
              )
            }))}
            {/* Meble pod głośnikami i telewizorem; przy przesuwaniu mebli reszta planu przepuszcza mysz. */}
            {scale && p.step !== 'scale' && p.furniture.map((f) => (
              <FurnitureShape
                key={`f-${f.id}`} f={f} mode={p.step === 'walls' && !activeWall ? 'edit' : moving ? 'move' : 'ghost'}
                active={p.hoverFurniture === f.id} walls={p.walls} scale={scale} step={DRAG_STEP * scale} u={u} rot={rot} setCursor={setCursorStyle}
                onHover={(on) => p.patch({ hoverFurniture: on ? f.id : null })}
                onChange={(next) => p.updateFurniture(f.id, next)} onDragStart={() => asOneStep(() => {})}
              />
            ))}
            {p.ruler && (p.step === 'scale') && <Ruler a={p.ruler.a} b={p.ruler.b} u={u} rot={rot} label={p.rulerCm ? `${p.rulerCm} cm` : '?'} />}
            {p.step === 'scale' && pending && preview && <Ruler a={pending} b={preview} u={u} rot={rot} />}
            {p.step === 'tv' && pending && (
              <>
                <Circle {...pending} radius={6 * u} fill={TOOL} />
                {preview && <Axis listener={preview} tv={pending} heading={roomAxis(pending, preview)} u={u} rot={rot} />}
              </>
            )}
            {p.tv && p.listener && !(p.step === 'tv' && pending) && (p.step === 'tv' || p.step === 'walls' || p.step === 'design') && (
              <Tv
                at={p.tv} heading={p.heading} inches={p.tvInches} pxPerM={scale} u={u} rot={rot}
                draggable={(p.step === 'design' && !measuring && !moving) || p.step === 'tv'} onActive={setDragging}
                onMove={(tv) => (p.step === 'tv' ? p.moveView({ tv }) : p.patch({ tv }))}
                hoverable={!measuring && !moving && p.step !== 'walls'} onHover={(on) => { if (!dragging) setTvHover(on) }}
              />
            )}
            {p.step === 'tv' && p.tv && p.listener && !pending && (
              <>
                <Axis listener={p.listener} tv={p.tv} heading={heading} u={u} rot={rot} />
                <Listener at={p.listener} heading={heading} u={u} locked={false} arrow={false} onMove={(listener) => p.moveView({ listener })} onActive={setDragging} />
              </>
            )}
            {design && (
              <KGroup listening={!moving}>
                {activeDef && <Zone def={activeDef} placements={p.placements} origin={p.listener!} heading={heading} scale={scale} h={h} u={u} rot={rot} />}
                {/* Linie, do których przyciąga się głośnik centralny: oś zestawu i środek telewizora. */}
                {active === 'C' && [...new Set([0, tv?.right ?? 0])].map((right) => {
                  const [a, b] = [0, Math.max(1, tv?.fwd ?? 3)].map((fwd) => localToPlan({ fwd, right }, p.listener!, heading, scale))
                  return <Line key={right} points={[a.x, a.y, b.x, b.y]} stroke={ACCENT} strokeWidth={1.2 * u} dash={[4 * u, 4 * u]} listening={false} />
                })}
                {sources.filter((s) => s.image && plays(s.def.id, p.mode)).map((s) => {
                  // Punkt odbicia od sufitu dla głównego miejsca: tu sufit musi odbijać dźwięk (Dolby).
                  const a = localToPlan(s.pos, p.listener!, heading, scale)
                  const c = localToPlan(reflectionAt(s.pos, s.image!).ceilingPoint, p.listener!, heading, scale)
                  const on = active === s.def.id
                  return (
                    <KGroup key={`refl-${s.def.id}`} listening={false} opacity={on ? 1 : 0.55}>
                      <Line points={[a.x, a.y, c.x, c.y]} stroke={ACCENT} strokeWidth={(on ? 1.6 : 1) * u} dash={[3 * u, 3 * u]} />
                      <Line points={[c.x - 5 * u, c.y - 5 * u, c.x + 5 * u, c.y + 5 * u]} stroke={ACCENT} strokeWidth={1.8 * u} />
                      <Line points={[c.x - 5 * u, c.y + 5 * u, c.x + 5 * u, c.y - 5 * u]} stroke={ACCENT} strokeWidth={1.8 * u} />
                      {on && <KText text="odbicie od sufitu" {...offset(c, { x: 8 * u, y: -6 * u }, rot)} rotation={-rot} fontSize={11 * u} fill={ACCENT} fontStyle="bold" />}
                    </KGroup>
                  )
                })}
                {sources.filter((s) => s.def.kind === 'bed' && plays(s.def.id, p.mode)).map((s) => {
                  const q = localToPlan(s.pos, p.listener!, heading, scale)
                  return <Line key={s.def.id} points={[p.listener!.x, p.listener!.y, q.x, q.y]} stroke={INK} opacity={0.45} strokeWidth={u} dash={[5 * u, 4 * u]} listening={false} />
                })}
                {on && ringSeat !== null && !measuring && (() => {
                  // Pierścień otoczenia (RP22, parametr 5) dla miejsca pod myszą: osobna skala, mapa jej nie zawiera.
                  const at = ringSeat === 0 ? p.listener! : p.showPeople ? p.people.find((o) => o.id === ringSeat)?.at : undefined
                  if (!at) return null
                  const l = planToLocal(at, p.listener!, heading, scale)
                  const ring = isBlocked(l, segments) ? null : seatRing(on.layout, on.sources, l.fwd, l.right)
                  return ring && <RingMark at={at} ring={ring} heading={heading} u={u} rot={rot} />
                })()}
                <Listener
                  at={p.listener!} heading={heading} u={u} locked={measuring}
                  onMove={p.moveListener}
                  onActive={(on) => setDragging(on)}
                  onHover={(on) => setRingSeat(on ? 0 : null)}
                />
                {p.showPeople && p.people.map((o) => {
                  const l = planToLocal(o.at, p.listener!, heading, scale)
                  return (
                    <PersonMark
                      key={o.id} person={o} u={u} rot={rot} locked={measuring} level={evaluate && !isBlocked(l, segments) ? evaluate(l.fwd, l.right).level : null}
                      onMove={(at) => p.updatePerson(o.id, { at })} onActive={setDragging}
                      onHover={(on) => setRingSeat(on ? o.id : null)}
                    />
                  )
                })}
                {/* Moduły Atmos Enabled pod głośnikami: pierścień wokół głośnika chwyta moduł, środek – głośnik. */}
                {[...sources].sort((a, b) => Number(b.def.kind === 'reflected') - Number(a.def.kind === 'reflected')).map((s) => {
                  const pos = localToPlan(s.pos, p.listener!, heading, scale)
                  const def = s.def
                  // Przetwornik wbudowany w głośnik jest tylko oznaczeniem: chwytamy wtedy sam głośnik.
                  const fixed = def.kind === 'reflected' && p.enabledIntegrated
                  return (
                    <SpeakerMark
                      key={s.def.id} def={s.def} at={pos} u={u} rot={rot} active={active === s.def.id} locked={measuring} fixed={fixed} silent={!plays(def.id, p.mode)} blocked={isBlocked(s.pos, segments)}
                      toCenter={Math.atan2(p.listener!.y - pos.y, p.listener!.x - pos.x)}
                      onHover={(on) => { if (!dragging) setActive(on ? s.def.id : null) }}
                      onDrag={(on) => { setDragging(on); setActive(on ? s.def.id : null) }}
                      onMove={(pt) => {
                        // Nakładka blisko środka głośnika wskakuje na niego (jak miarka na środek głośnika).
                        const host = def.kind === 'reflected' ? spk[def.host] : undefined
                        const at = host && Math.hypot(pt.x - host.x, pt.y - host.y) < SNAP_PX * u ? host : pt
                        const l = planToLocal(at, p.listener!, heading, scale)
                        const right = def.id === 'C' && p.angleSnap ? snapCenter(l.right, tv && tv.right, (CENTER_SNAP_PX * u) / scale) : l.right
                        const target = p.angleSnap ? snapReference(def, p.placements, l.fwd, right, h, (CENTER_SNAP_PX * u) / scale) : { fwd: l.fwd, right }
                        p.moveSpeaker(s.def.id, target.fwd, target.right)
                        // Zwracamy pozycję po ograniczeniach – znacznik nie wyjdzie poza zakres.
                        const next = useProject.getState().placements[s.def.id]
                        return localToPlan(placementToLocal(next, h), p.listener!, heading, scale)
                      }}
                    />
                  )
                })}
                {activeDef && sources.filter((s) => s.def.id === active && !isBlocked(s.pos, segments)).flatMap((s) =>
                  wallDistances(s.pos, segments).map((d, i) => (
                    <Ruler key={i} u={u} rot={rot} color={WALL} label={cm(d.distance)}
                      a={localToPlan(s.pos, p.listener!, heading, scale)} b={localToPlan(d.foot, p.listener!, heading, scale)} />
                  )))}
                {p.showMeasures && p.measures.map((m) => {
                  const r = resolveMeasure(m, spk)
                  return r && <Ruler key={m.id} {...r} u={u} rot={rot} color={MEASURE} bold={p.hoverMeasure === m.id} label={`${m.id}:  ${cm(lengthM(r, scale))}`} />
                })}
                {measuring && startPoint && <Circle {...startPoint} radius={5 * u} fill={MEASURE} listening={false} />}
                {measurePreview && <Ruler {...measurePreview} u={u} rot={rot} color={MEASURE} label={cm(lengthM(measurePreview, scale))} />}
                {wallSnap && <Circle {...((hoverAnchor && 'point' in hoverAnchor && hoverAnchor.wall && measurePreview?.b) || wallSnap)} radius={8 * u} stroke={MEASURE} strokeWidth={3 * u} listening={false} />}
                {snapped && <Circle {...snapped} radius={22 * u} stroke={MEASURE} strokeWidth={3 * u} listening={false} />}
              </KGroup>
            )}
            {furnitureDistances.map((g) => <Ruler key={`gap-${g.side}`} u={u} rot={rot} color={WALL} label={cm(g.distance / scale!)} a={g.from} b={g.to} />)}
            {/* Wymiary na wierzchu, żeby telewizor i głośniki ich nie zasłaniały. */}
            {p.step === 'walls' && scale && p.walls.flatMap((w) => w.points.slice(1).map((q, i) => (
              <WallLength key={`${w.id}-${i}`} a={w.points[i]} b={q} scale={scale} u={u} rot={rot} />
            )))}
            {p.step === 'walls' && scale && !hovered && closedRooms(p.walls).map((room, i) => (
              <KText
                key={`area-${i}`} text={areaText(polygonArea(room) / scale ** 2)} {...polygonLabelPoint(room, underFurniture)} rotation={-rot} listening={false}
                width={160 * u} height={28 * u} offsetX={80 * u} offsetY={14 * u} align="center" verticalAlign="middle" fontSize={22 * u} fontStyle="bold" fill={WALL}
              />
            ))}
            {p.step === 'walls' && scale && p.furniture.filter((f) => !hovered || f === hovered).map((f) => {
              // Dwa sąsiednie boki wystarczą: przeciwległe są takie same.
              const [[a, b], [c, d]] = [sideLine(f, 'top'), sideLine(f, 'left')]
              return (
                <KGroup key={`size-${f.id}`} listening={false}>
                  <WallLength a={b} b={a} scale={scale} u={u} rot={rot} color={FURNITURE_COLOR} />
                  <WallLength a={c} b={d} scale={scale} u={u} rot={rot} color={FURNITURE_COLOR} />
                </KGroup>
              )
            })}
            {tvDistances.map((d, i) => (
              <Ruler key={`tv-${i}`} u={u} rot={rot} color={WALL} label={cm(d.distance)} a={p.tv!} b={localToPlan(d.foot, p.listener!, heading, scale!)} />
            ))}
          </Layer>
        </Stage>
      )}
      {probe && cursor && <Probe q={probe} {...toScreen(cursor)} w={width} h={height} />}
      {/* Legenda (250 px) i pasek przycisków (ok. 190 px) dzielą dolną krawędź; w wąskim planie legenda staje nad paskiem. */}
      {design && <Legend layout={playing(layout, [], p.mode).layout} raised={width < LEGEND_BESIDE_ZOOM_PX} />}
      <div className="zoom">
        <ActionIcon.Group>
          <Tooltip label="Obróć widok planu w lewo. Zestaw i oceny się nie zmieniają.">
            <ActionIcon variant="default" size="lg" aria-label="Obróć widok w lewo" onClick={() => p.rotateView(-1)}><IconRotate size={18} /></ActionIcon>
          </Tooltip>
          <Tooltip label="Obróć widok planu w prawo. Zestaw i oceny się nie zmieniają.">
            <ActionIcon variant="default" size="lg" aria-label="Obróć widok w prawo" onClick={() => p.rotateView(1)}><IconRotateClockwise size={18} /></ActionIcon>
          </Tooltip>
        </ActionIcon.Group>
        <ActionIcon.Group>
          <ActionIcon variant="default" size="lg" aria-label="Pomniejsz" onClick={() => zoomAt(width / 2, height / 2, 1 / 1.3)}><IconMinus size={18} /></ActionIcon>
          <ActionIcon variant="default" size="lg" aria-label="Dopasuj do okna" onClick={fit}><IconMaximize size={18} /></ActionIcon>
          <ActionIcon variant="default" size="lg" aria-label="Powiększ" onClick={() => zoomAt(width / 2, height / 2, 1.3)}><IconPlus size={18} /></ActionIcon>
        </ActionIcon.Group>
      </div>
    </div>
  )
}

/** Punkt przesunięty o wektor ustalony na ekranie (np. „nad”), niezależnie od obrotu widoku. */
const offset = (at: Point, screen: Point, rot: number) => {
  const d = turn(screen, -rot)
  return { x: at.x + d.x, y: at.y + d.y }
}

/** Krok „Telewizor”: oś zestawu (prostopadła do ściany z telewizorem) i cienka linia do telewizora, jeśli od niej odbiega. */
function Axis({ listener, tv, heading, u, rot }: { listener: Point; tv: Point; heading: number; u: number; rot: number }) {
  const len = Math.hypot(tv.x - listener.x, tv.y - listener.y)
  const end = along(listener, heading, len)
  const off = Math.abs(toDeg(Math.atan2(Math.sin(Math.atan2(tv.y - listener.y, tv.x - listener.x) - heading), Math.cos(Math.atan2(tv.y - listener.y, tv.x - listener.x) - heading)))) > 0.5
  return (
    <KGroup listening={false}>
      {off && <Line points={[listener.x, listener.y, tv.x, tv.y]} stroke={TOOL} strokeWidth={1.2 * u} dash={[5 * u, 4 * u]} opacity={0.7} />}
      <Arrow points={[listener.x, listener.y, end.x, end.y]} stroke={TOOL} fill={TOOL} strokeWidth={2.5 * u} pointerLength={12 * u} pointerWidth={11 * u} />
      {off && (
        <Label {...offset(along(listener, heading, len * 0.55), { x: 0, y: -14 * u }, rot)} rotation={-rot}>
          <Tag fill={TOOL} cornerRadius={4 * u} pointerDirection="down" pointerWidth={8 * u} pointerHeight={5 * u} />
          <KText text="oś zestawu" fontSize={12 * u} padding={4 * u} fill="#fff" fontStyle="bold" />
        </Label>
      )}
    </KGroup>
  )
}

/** Obszar pokazywany po „Dopasuj do okna” [px planu]: cały rzut, a na pustym arkuszu to, co już narysowano. */
function planBox() {
  const p = useProject.getState()
  const plan = p.plan!
  const k = pxPerMOf(p)
  if (!plan.blank || !k) return { x: 0, y: 0, w: plan.width, h: plan.height }
  const pts = [...p.walls.flatMap((w) => w.points), ...p.furniture.flatMap((f) => [...sideLine(f, 'left'), ...sideLine(f, 'right')]), ...(p.tv ? [p.tv] : []), ...(p.listener ? [p.listener] : [])]
  const center = { x: plan.width / 2, y: plan.height / 2 }
  // Bez ścian: wycinek 8 × 6 m, w którym mieści się typowy salon.
  if (!p.walls.length) pts.push({ x: center.x - 3 * k, y: center.y - 2 * k }, { x: center.x + 3 * k, y: center.y + 2 * k })
  const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)]
  const [x, y] = [Math.min(...xs) - k, Math.min(...ys) - k]
  return { x, y, w: Math.max(...xs) + k - x, h: Math.max(...ys) + k - y }
}

/** Kratka pustego arkusza: co 1 m, a w zbliżeniu także co 0,5 m. */
function drawGrid(c: CanvasRenderingContext2D, w: number, h: number, scale: number | null, u: number) {
  if (!scale) return
  const lines = (step: number, color: string) => {
    c.beginPath()
    for (let x = 0; x <= w; x += step) { c.moveTo(x, 0); c.lineTo(x, h) }
    for (let y = 0; y <= h; y += step) { c.moveTo(0, y); c.lineTo(w, y) }
    c.strokeStyle = color
    c.lineWidth = u
    c.stroke()
  }
  if (scale / 2 > 24 * u) lines(scale / 2, '#eef2f7')
  lines(scale, '#cfd9e6')
}

const areaText = (m2: number) => `${m2.toLocaleString('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`

const typedHint = (typed: string, ready: boolean) =>
  `Długość ściany: ${typed} cm. ${ready ? 'Enter wstawia, Esc kasuje' : 'Wskaż myszą kierunek'}`

const hintFor = (step: string, started: boolean, blank = false, placed = false) =>
  step === 'walls'
    ? started ? 'Kliknij narożnik lub wpisz długość w cm. Esc kończy' : placed ? 'Kliknij początek ściany albo przeciągnij istniejącą' : `Kliknij początek ściany${blank ? '. Kratka ma 1 m' : ''}`
    : step === 'scale'
    ? started ? 'Kliknij koniec wymiaru' : 'Kliknij początek znanego wymiaru na planie'
    : started ? 'Kliknij miejsce głowy widza – strzałka wskaże telewizor' : placed ? 'Przeciągnij telewizor lub miejsce albo kliknij od nowa' : 'Kliknij środek telewizora'

const Hint = ({ children }: { children: React.ReactNode }) => (
  <Paper className="hint" shadow="sm" withBorder><Text size="sm" fw={600}>{children}</Text></Paper>
)

function Ruler({ a, b, u, rot = 0, label, color = TOOL, bold }: { a: Point; b: Point; u: number; rot?: number; label?: string; color?: string; bold?: boolean }) {
  const w = (bold ? 4 : 2) * u
  // Krótki wymiar: etykieta nad głośnikiem, żeby go nie zasłaniała
  const lift = (Math.hypot(b.x - a.x, b.y - a.y) < 60 * u ? 24 : 8) * u
  const ang = toDeg(Math.atan2(b.y - a.y, b.x - a.x))
  const tick = (pt: Point) => <Line x={pt.x} y={pt.y} rotation={ang} points={[0, -9 * u, 0, 9 * u]} stroke={color} strokeWidth={w} />
  return (
    <KGroup listening={false}>
      <Line points={[a.x, a.y, b.x, b.y]} stroke={color} strokeWidth={w} />
      {tick(a)}{tick(b)}
      {label && (
        <Label {...offset({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: 0, y: -lift }, rot)} rotation={-rot}>
          <Tag fill={color} cornerRadius={4 * u} pointerDirection="down" pointerWidth={8 * u} pointerHeight={5 * u} />
          <KText text={label} fontSize={13 * u} padding={5 * u} fill="#fff" fontStyle="bold" />
        </Label>
      )}
    </KGroup>
  )
}

/** Długość odcinka ściany na środku linii; na bardzo krótkich odcinkach pojawia się po przybliżeniu. */
function WallLength({ a, b, scale, u, rot, live, color = WALL }: { a: Point; b: Point; scale: number; u: number; rot: number; live?: boolean; color?: string }) {
  const px = Math.hypot(b.x - a.x, b.y - a.y)
  if (px < (live ? 4 : 28) * u) return null
  const text = cm(px / scale)
  const w = (text.length * 7.4 + 12) * u
  const h = 20 * u
  // Krótki odcinek: etykieta obok linii, żeby nie zasłaniała narożników.
  const n = px < 76 * u ? 24 * u : 0
  const mid = { x: (a.x + b.x) / 2 - ((b.y - a.y) / px) * n * 1.4, y: (a.y + b.y) / 2 + ((b.x - a.x) / px) * n }
  return (
    <KGroup {...mid} rotation={-rot} listening={false}>
      <Rect x={-w / 2} y={-h / 2} width={w} height={h} fill={live ? color : '#fff'} stroke={color} strokeWidth={u} cornerRadius={4 * u} />
      <KText text={text} x={-w / 2} y={-h / 2} width={w} height={h} align="center" verticalAlign="middle" fontSize={13 * u} fontStyle="bold" fill={live ? '#fff' : color} />
    </KGroup>
  )
}

function Tv({ at, heading, inches, pxPerM, u, rot, draggable, hoverable, onMove, onActive, onHover }: {
  at: Point; heading: number; inches: number; pxPerM: number | null; u: number; rot: number
  draggable: boolean; hoverable: boolean; onMove: (p: Point) => void; onActive: (on: boolean) => void; onHover: (on: boolean) => void
}) {
  const w = pxPerM ? inches * 0.0254 * (16 / Math.hypot(16, 9)) * pxPerM : 60 * u
  const t = 6 * u
  return (
    <KGroup
      name="tv" x={at.x} y={at.y} rotation={toDeg(heading)} listening={draggable || hoverable} draggable={draggable}
      onMouseEnter={(e) => { if (draggable) setCursorStyle(e, 'move'); onHover(true) }} onMouseLeave={(e) => { setCursorStyle(e, ''); onHover(false) }}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      {/* Ekran jest cienki – szersze pole chwytu */}
      <Rect x={-8 * u} y={-w / 2 - 4 * u} width={36 * u} height={w + 8 * u} fill="transparent" />
      <Rect x={-t / 2} y={-w / 2} width={t} height={w} fill={INK} cornerRadius={2 * u} />
      <KText text="TV" x={16 * u} y={0} rotation={-rot - toDeg(heading)} width={24 * u} offsetX={12 * u} offsetY={6 * u} align="center" fontSize={12 * u} fontStyle="bold" fill={INK} />
    </KGroup>
  )
}

/** Dozwolony obszar wskazanego głośnika. */
function Zone({ def, placements, origin, heading, scale, h, u, rot }: {
  def: SpeakerDef; placements: Placements; origin: Point; heading: number; scale: number; h: number; u: number; rot: number
}) {
  const style = { fill: 'rgba(194,65,12,0.12)', stroke: TOOL, strokeWidth: 1.2 * u, dash: [6 * u, 4 * u], listening: false, closed: true }
  if (def.kind === 'reflected') {
    const host = placements[def.host]
    if (!host) return null
    return <Circle {...localToPlan(placementToLocal(host, h), origin, heading, scale)} radius={ENABLED.hostMax * scale} {...style} />
  }
  const LEN = 6 // m, tylko do rysowania
  const ref = topReferenceOf(def, placements, h)
  let pts: { fwd: number; right: number }[]
  if (def.kind === 'bed') {
    const side = def.side || 1
    const { min, max } = reach(def)
    const arc = Array.from({ length: 9 }, (_, k) => toRad(side * (min + ((max - min) * k) / 8)))
    pts = [{ fwd: 0, right: 0 }, ...arc.map((a) => ({ fwd: LEN * Math.cos(a), right: LEN * Math.sin(a) }))]
  } else if (def.kind === 'top') {
    const near = h / Math.tan(toRad(def.elevation.min))
    const far = h / Math.tan(toRad(def.elevation.max))
    const [a, b] = [0.2 * def.side, Math.max(4, Math.abs(ref?.right ?? 0) + 0.5) * def.side]
    pts = [{ fwd: near, right: a }, { fwd: near, right: b }, { fwd: far, right: b }, { fwd: far, right: a }]
  } else return null
  const project = (ls: { fwd: number; right: number }[]) => ls.flatMap((l) => {
    const q = localToPlan(l, origin, heading, scale)
    return [q.x, q.y]
  })
  const ideal = def.kind === 'bed' ? def.azimuth.ideal : def.elevation.ideal
  const reference = def.kind === 'bed'
    ? [{ fwd: 0, right: 0 }, { fwd: LEN * Math.cos(toRad(ideal)), right: LEN * Math.sin(toRad(ideal)) * (def.side || 1) }]
    : [{ fwd: h / Math.tan(toRad(ideal)), right: 0.2 * def.side }, { fwd: h / Math.tan(toRad(ideal)), right: Math.max(4, Math.abs(ref?.right ?? 0) + 0.5) * def.side }]
  const current = placementToLocal(placements[def.id], h)
  const label = localToPlan(def.kind === 'bed'
    ? { fwd: reference[1].fwd / 4, right: reference[1].right / 4 }
    : { fwd: reference[1].fwd, right: current.right + 0.15 * def.side }, origin, heading, scale)
  return <KGroup listening={false}>
    <Line {...style} points={project(pts)} />
    <Line points={project(reference)} stroke={TOOL} strokeWidth={2 * u} />
    <KText
      {...label} text={`${def.kind === 'top' ? 'boczny' : 'wzorzec'} ${ideal}°`} fontSize={11 * u} fill={TOOL} rotation={-rot}
      width={def.kind === 'top' ? 100 * u : undefined} align={def.kind === 'top' && def.side < 0 ? 'right' : 'left'}
      offsetX={def.kind === 'top' && def.side < 0 ? 100 * u : 0} offsetY={def.kind === 'top' ? 14 * u : 0}
    />
    {ref && <>
      <Line
        points={project([{ fwd: placementToLocal(placements[ref.referenceSpeaker], h).fwd, right: ref.right }, { fwd: Math.min(...pts.map((p) => p.fwd)) - 0.5, right: ref.right }])}
        stroke={TOOL} strokeWidth={2 * u}
      />
      <Circle name={`top-reference-${def.id}`} {...localToPlan(ref, origin, heading, scale)} radius={5 * u} fill="white" stroke={TOOL} strokeWidth={2 * u} />
      <KText {...localToPlan({ fwd: ref.fwd + 0.35, right: ref.right }, origin, heading, scale)} text={`linia ${ref.referenceSpeaker}`} fontSize={11 * u} fill={TOOL} rotation={-rot} />
    </>}
  </KGroup>
}

function Listener({ at, heading, u, locked, arrow = true, onMove, onActive, onHover }: {
  locked: boolean; arrow?: boolean; at: Point; heading: number; u: number; onMove: (p: Point) => void; onActive: (on: boolean) => void
  onHover?: (on: boolean) => void
}) {
  return (
    <KGroup
      name="listener" x={at.x} y={at.y} draggable={!locked}
      onMouseEnter={(e) => { setCursorStyle(e, locked ? '' : 'move'); onHover?.(true) }} onMouseLeave={(e) => { setCursorStyle(e, ''); onHover?.(false) }}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      <Circle radius={22 * u} fill="transparent" />
      {arrow && <Arrow rotation={toDeg(heading)} points={[12 * u, 0, 36 * u, 0]} stroke={TOOL} fill={TOOL} strokeWidth={2.5 * u} pointerLength={9 * u} pointerWidth={9 * u} />}
      <Circle radius={12 * u} fill="#fff" stroke={TOOL} strokeWidth={3 * u} />
      <Circle radius={4 * u} fill={TOOL} />
    </KGroup>
  )
}

/**
 * Pierścień otoczenia wokół miejsca: kreski w kierunkach głośników na wysokości uszu, a przerwy ponad 80° (RP22, parametr 5,
 * poziom 2) pogrubione na pomarańczowo. Liczba przy największej przerwie to jej kąt.
 */
function RingMark({ at, ring, heading, u, rot }: { at: Point; ring: SeatRing; heading: number; u: number; rot: number }) {
  const radius = 46 * u
  // Kąt na ekranie [°, zgodnie ze wskazówkami zegara od +x]: prawa strona słuchacza to obrót zgodny ze wskazówkami.
  const screen = (bearing: number) => toDeg(heading) + ring.facing + bearing
  const largest = ring.gaps.reduce((a, b) => (b.width > a.width ? b : a))
  const mid = toRad(screen((largest.from + largest.to) / 2))
  const label = { x: at.x + Math.cos(mid) * (radius + 16 * u), y: at.y + Math.sin(mid) * (radius + 16 * u) }
  return (
    <KGroup listening={false}>
      <Circle {...at} radius={radius} stroke={INK} strokeWidth={1.5 * u} opacity={0.35} />
      {ring.gaps.filter((g) => g.width > RING_GAP_DEG[2]).map((g) => (
        <Arc key={g.between.join('-')} {...at} innerRadius={radius - 2.5 * u} outerRadius={radius + 2.5 * u} rotation={screen(g.from)} angle={g.width} fill={TOOL} opacity={0.9} />
      ))}
      {ring.speakers.map((s) => {
        const a = toRad(screen(s.bearing))
        const [c, d] = [Math.cos(a), Math.sin(a)]
        return <Line key={s.id} points={[at.x + c * (radius - 6 * u), at.y + d * (radius - 6 * u), at.x + c * (radius + 6 * u), at.y + d * (radius + 6 * u)]} stroke={INK} strokeWidth={2.5 * u} lineCap="round" />
      })}
      <KText
        {...label} text={`${Math.round(largest.width)}°`} width={40 * u} offsetX={20 * u} offsetY={7 * u} align="center" rotation={-rot}
        fontSize={12 * u} fontStyle="bold" fill={largest.width > RING_GAP_DEG[2] ? TOOL : INK} stroke="#fff" strokeWidth={3 * u} fillAfterStrokeEnabled
      />
    </KGroup>
  )
}

function PersonMark({ person, level, u, rot, locked, onMove, onActive, onHover }: {
  person: Person; level: Level | null; u: number; rot: number; locked: boolean; onMove: (p: Point) => void; onActive: (on: boolean) => void
  onHover: (on: boolean) => void
}) {
  const name = personName(person)
  const colors = useLevelColors()
  return (
    <KGroup
      name={`person-${person.id}`} {...person.at} draggable={!locked}
      onMouseEnter={(e) => { setCursorStyle(e, locked ? '' : 'move'); onHover(true) }} onMouseLeave={(e) => { setCursorStyle(e, ''); onHover(false) }}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      <Circle radius={22 * u} fill="transparent" />
      <Circle radius={13 * u} fill={level ? colors[level] : '#fff'} stroke={TOOL} strokeWidth={2.5 * u} />
      <KText
        text={person.name.trim() ? [...name][0].toUpperCase() : String(person.id)} width={26 * u} height={26 * u} offsetX={13 * u} offsetY={13 * u} rotation={-rot}
        align="center" verticalAlign="middle" fontSize={13 * u} fontStyle="bold" fill={level ? LEVEL_INK[level] : INK}
      />
      <Label {...turn({ x: 0, y: 17 * u }, -rot)} rotation={-rot} listening={false}>
        <Tag fill="#fff" opacity={0.85} cornerRadius={3 * u} pointerDirection="up" pointerWidth={0} pointerHeight={0} />
        <KText text={name} fontSize={12 * u} padding={2 * u} fill={INK} fontStyle="bold" />
      </Label>
    </KGroup>
  )
}

function SpeakerMark({ def, at, u, rot, active, locked, fixed = false, silent, blocked, toCenter, onHover, onDrag, onMove }: {
  def: SpeakerDef; at: Point; u: number; rot: number; active: boolean; locked: boolean; fixed?: boolean; silent: boolean; blocked: boolean; toCenter: number
  onHover: (on: boolean) => void; onDrag: (on: boolean) => void; onMove: (p: Point) => Point
}) {
  const size = 30 * u
  const stroke = blocked ? BLOCKED : active ? TOOL : INK
  return (
    <KGroup
      name={`spk-${def.id}`} x={at.x} y={at.y} draggable={!locked && !fixed} listening={!fixed} opacity={silent && !active ? 0.3 : 1}
      onMouseEnter={(e) => { if (locked) return; setCursorStyle(e, 'move'); onHover(true) }}
      onMouseLeave={(e) => { setCursorStyle(e, ''); onHover(false) }}
      onDragStart={() => onDrag(true)} onDragEnd={() => onDrag(false)}
      onDragMove={(e) => { e.cancelBubble = true; e.target.position(onMove({ x: e.target.x(), y: e.target.y() })) }}
    >
      {def.kind === 'reflected' ? (
        <>
          <Circle radius={27 * u} fill="transparent" stroke={stroke} strokeWidth={2 * u} dash={[3 * u, 2.5 * u]} hitStrokeWidth={12 * u} />
          <Arrow rotation={-rot} points={[0, -24 * u, 0, -34 * u]} stroke={stroke} fill={stroke} strokeWidth={1.8 * u} pointerLength={4 * u} pointerWidth={5 * u} />
        </>
      ) : def.kind === 'top' ? (
        <>
          <Rect x={-size / 2} y={-size / 2} width={size} height={size} fill="#fff" stroke={stroke} strokeWidth={1.5 * u} dash={[4 * u, 3 * u]} cornerRadius={3 * u} />
          <Circle radius={12.5 * u} stroke={stroke} strokeWidth={1.5 * u} />
        </>
      ) : def.kind === 'bed' ? (
        <Rect rotation={toDeg(toCenter)} offsetX={size / 2} offsetY={size / 2} width={size} height={size} fill={stroke} cornerRadius={4 * u} />
      ) : (
        <Circle radius={size / 2} fill="#fff" stroke={stroke} strokeWidth={3 * u} />
      )}
      {def.kind === 'reflected' ? (
        <KText text={def.label} width={40 * u} {...turn({ x: 0, y: 34 * u }, -rot)} offsetX={20 * u} offsetY={5 * u} rotation={-rot} align="center" fontSize={10 * u} fontStyle="bold" fill={stroke} />
      ) : (
        <KText
          text={def.label} width={40 * u} height={size} offsetX={20 * u} offsetY={size / 2} rotation={-rot} align="center" verticalAlign="middle"
          fontSize={(def.kind === 'top' ? 10 : 13) * u} fontStyle="bold" fill={def.kind === 'bed' ? '#fff' : INK}
        />
      )}
    </KGroup>
  )
}

const setCursorStyle = (e: Konva.KonvaEventObject<MouseEvent>, c: string) => {
  const el = e.target.getStage()?.container()
  if (el) el.style.cursor = c
}

function Probe({ q, x, y, w, h }: { q: Quality; x: number; y: number; w: number; h: number }) {
  return (
    <Paper className="tip" shadow="md" withBorder style={{ left: x + 270 > w ? x - 266 : x + 16, top: Math.min(y + 16, h - 160) }}>
      <Text size="sm" fw={700}>{ratingOf(q)}</Text>
      <Text size="xs" c="dimmed" mb={4}>{q.margin > 0 ? 'W obszarze' : 'Poza obszarem'} {q.parts.stage ? 'najdokładniejszej sceny' : 'najdokładniejszego obrazu dźwięku'}</Text>
      <PartRows q={q} />
    </Paper>
  )
}

/** Szerokość planu, od której legenda mieści się obok przycisków powiększenia: 16 + 250 + 12 + 190 + 16 px. */
const LEGEND_BESIDE_ZOOM_PX = 490

function Legend({ layout, raised }: { layout: Layout; raised: boolean }) {
  const colors = useLevelColors()
  return <Paper className="legend" withBorder shadow="xs" style={raised ? { bottom: 64 } : undefined}>
    <Stack gap={4}>
      <Text size="xs" fw={600}>{MODE_NAME[layout.stereo ? 'stereo' : 'film']}</Text>
      <Text size="xs" fw={600}>Jak tu słychać w {layout.name.split(' – ')[0]}</Text>
      <Text size="xs" c="dimmed">{layout.stereo ? 'Gdzie słychać wokal, a nie czy muzyka brzmi dobrze' : `Skala dla systemów: ${CATEGORY_NAME[coverageOf(layout).category]}`}</Text>
      {([4, 3, 2, 1] as const).map((l) => (
        <Group key={l} gap={8} wrap="nowrap">
          <div className="swatch" style={{ background: colors[l] }} />
          <Text size="xs">{levelNames(layout.stereo)[l]}</Text>
        </Group>
      ))}
      <Group gap={8} wrap="nowrap">
        <div style={{ width: 22, borderTop: `3px solid ${ACCENT}`, flex: 'none' }} />
        <Text size="xs">{layout.stereo ? 'Najdokładniejsza scena' : 'Najdokładniejszy obraz dźwięku'}</Text>
      </Group>
      {!layout.stereo && <>
        <Text size="xs" c="dimmed" mt={2}>Po najechaniu na osobę: otoczenie z jej miejsca</Text>
        <Group gap={8} wrap="nowrap">
          <svg width={22} height={14} viewBox="0 0 22 14" style={{ flex: 'none' }} aria-hidden>
            <path d="M3 12 A9 9 0 0 1 19 12" fill="none" stroke={INK} strokeOpacity={0.35} strokeWidth={1.5} />
            {[[11, 1, 11, 6], [4, 5, 7.5, 7.5], [18, 5, 14.5, 7.5]].map(([x1, y1, x2, y2]) => <line key={x1} x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={2} strokeLinecap="round" />)}
          </svg>
          <Text size="xs">Kreska: kierunek głośnika</Text>
        </Group>
        <Group gap={8} wrap="nowrap">
          <svg width={22} height={14} viewBox="0 0 22 14" style={{ flex: 'none' }} aria-hidden>
            <path d="M3 12 A9 9 0 0 1 19 12" fill="none" stroke={TOOL} strokeWidth={4} />
          </svg>
          <Text size="xs">Łuk: ponad 80° bez głośnika</Text>
        </Group>
      </>}
    </Stack>
  </Paper>
}
