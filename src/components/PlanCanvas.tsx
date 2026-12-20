import { ActionIcon, Group, Paper, Stack, Text } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { IconMaximize, IconMinus, IconPlus } from '@tabler/icons-react'
import type Konva from 'konva'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Arrow, Circle, Group as KGroup, Label, Layer, Line, Rect, Shape, Stage, Tag, Text as KText } from 'react-konva'
import {
  heightAboveEars, localToPlan, placementToLocal, planToLocal, snapOrtho, toDeg, toRad, type Placements, type Point,
} from '../acoustics/geometry'
import { getLayout, type SpeakerDef } from '../acoustics/layouts'
import { computeGrid, createEvaluator, validContour, type Level, type Quality } from '../acoustics/model'
import { ENABLED, reflectionAt } from '../acoustics/reflection'
import { isBlocked, wallDistances } from '../acoustics/walls'
import { LEVEL_NAME, personName, type Person } from '../acoustics/seats'
import { LEVEL_COLOR, LEVEL_INK, paintGrid } from '../heatmap'
import { createMeasure, lengthM, pickAnchor, resolveMeasure, type Anchor, type WallLine } from '../measures'
import { pxPerM as pxPerMOf, sourcesOf, speakerPoints, systemHeading, tvLocal, useProject, visibleFrom, wallSegments } from '../store'
import { PartRows } from './Seats'

const INK = '#1a1a19'
const ACCENT = '#184f95'
const TOOL = '#c2410c'
const MEASURE = '#6d28d9'
const WALL = '#0f766e'
const BLOCKED = '#b91c1c'
/** Zasięg chwytania środka głośnika [px ekranu] */
const SNAP_PX = 22
const cm = (m: number) => `${Math.round(m * 100)} cm`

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
  const plan = p.plan!
  const scale = pxPerMOf(p)
  const heading = systemHeading(p)
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  const h = heightAboveEars(p.ceiling, p.ear)

  useEffect(() => {
    let live = true
    void createImageBitmap(plan.blob).then((b) => live && setImg(b))
    return () => { live = false }
  }, [plan.blob])
  useEffect(() => setPending(null), [p.step])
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

  const fit = useCallback(() => {
    if (!width || !height) return
    const s = Math.min(width / plan.width, height / plan.height) * 0.96
    setView({ scale: s, x: (width - plan.width * s) / 2, y: (height - plan.height * s) / 2 })
  }, [width, height, plan.width, plan.height])
  useEffect(fit, [fit])

  const zoomAt = (cx: number, cy: number, factor: number) =>
    setView((v) => {
      const s = Math.min(8, Math.max(0.05, v.scale * factor))
      return { scale: s, x: cx - ((cx - v.x) * s) / v.scale, y: cy - ((cy - v.y) * s) / v.scale }
    })

  const pointer = (): Point | null => stageRef.current?.getRelativePointerPosition() ?? null
  const drawing = p.step === 'scale' || p.step === 'tv' || p.step === 'walls'
  const design = p.step === 'design' && layout && p.listener && scale
  const measuring = Boolean(design) && p.measuring
  const u = 1 / view.scale // 1 px ekranu w jednostkach planu
  const spk = design ? speakerPoints(p) : {}
  const wallLines = measuring ? p.walls.flatMap((w) => w.points.slice(1).map((q, i): WallLine => [w.points[i], q])) : []
  const pick = (pt: Point) => pickAnchor(pt, spk, SNAP_PX * u, wallLines)
  const snapTo = (from: Point, to: Point) => snapOrtho(from, to, p.step === 'scale' ? 3 : 7)

  // --- Ściany ---
  const activeWall = p.walls.find((w) => w.id === p.activeWall)
  const wallEnd = activeWall?.points.at(-1)
  const wallVertices = p.walls.flatMap((w) => w.points)
  /** Chwyta istniejący narożnik, a poza nim prostuje do pionu i poziomu. */
  const wallPoint = (pt: Point): Point =>
    wallVertices.find((v) => Math.hypot(v.x - pt.x, v.y - pt.y) < 12 * u) ?? (wallEnd ? snapTo(wallEnd, pt) : pt)
  const { finishWall, undoWallPoint } = p
  useEffect(() => {
    if (p.step !== 'walls') return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'Escape') finishWall()
      if (e.key === 'Backspace') { e.preventDefault(); undoWallPoint() }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); finishWall() }
  }, [p.step, finishWall, undoWallPoint])

  const onClick = () => {
    const pt = pointer()
    if (!pt) return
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
      const q = wallPoint(pt)
      // Ponowne kliknięcie końca (także dwuklik) zamyka linię.
      if (wallEnd && Math.hypot(q.x - wallEnd.x, q.y - wallEnd.y) < 8 * u) return p.finishWall()
      const closes = activeWall && activeWall.points.length > 2 && q === activeWall.points[0]
      p.addWallPoint(q)
      if (closes) p.finishWall()
      return
    }
    if (!pending) return setPending(pt)
    const end = snapTo(pending, pt)
    if (Math.hypot(end.x - pending.x, end.y - pending.y) < 5) return
    if (p.step === 'scale') p.setRuler({ a: pending, b: end }, null)
    else p.setView(pending, end)
    setPending(null)
  }

  // --- Mapa jakości ---
  const sources = useMemo(() => sourcesOf(p), [p.layoutId, p.placements, p.ceiling, p.ear])
  const segments = useMemo(() => wallSegments(p), [p.walls, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const tv = useMemo(() => tvLocal(p), [p.tv, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const grid = useMemo(
    () => (layout && sources.length ? computeGrid(layout, sources, p.calibrated, visibleFrom(segments), tv) : null),
    [layout, sources, p.calibrated, segments, tv],
  )
  const raster = useMemo(() => (grid ? paintGrid(grid) : null), [grid])
  const contour = useMemo(() => (grid ? validContour(grid) : []), [grid])
  const evaluate = useMemo(
    () => (layout && sources.length ? createEvaluator(layout, sources, p.calibrated, tv) : null),
    [layout, sources, p.calibrated, tv],
  )

  let probe: Quality | null = null
  if (design && !measuring && cursor && !dragging && !active && evaluate && grid) {
    const l = planToLocal(cursor, p.listener!, heading, scale)
    const j = Math.round((l.fwd - grid.fwd0) / grid.step)
    const i = Math.round((l.right - grid.right0) / grid.step)
    if (i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && grid.inside[j * grid.cols + i]) probe = evaluate(l.fwd, l.right)
  }

  const activeDef = layout?.speakers.find((s) => s.id === active)
  const hoverAnchor = measuring && cursor ? pick(cursor) : null
  const snapped = hoverAnchor && 'speaker' in hoverAnchor ? spk[hoverAnchor.speaker] : null
  // Chwycona ściana lub narożnik: znacznik w miejscu, do którego miarka się przyklei.
  const wallSnap = hoverAnchor && 'point' in hoverAnchor && hoverAnchor.point !== cursor ? hoverAnchor.point : null
  const measurePreview = measureStart && hoverAnchor
    ? resolveMeasure(createMeasure(0, measureStart, hoverAnchor, spk), spk) : null
  const startPoint = measureStart && resolveMeasure({ id: 0, a: measureStart, b: measureStart, axis: null }, spk)?.a
  const preview = pending && cursor ? snapTo(pending, cursor) : null

  return (
    <div ref={ref} style={{ position: 'absolute', inset: 0, cursor: drawing || measuring ? 'crosshair' : 'grab' }}>
      {measuring && <Hint>{measureStart ? 'Kliknij koniec miarki. Esc anuluje' : 'Kliknij ścianę lub głośnik, od którego mierzysz. Esc kończy'}</Hint>}
      {drawing && <Hint>{hintFor(p.step, pending !== null || Boolean(activeWall))}</Hint>}
      {width > 0 && height > 0 && (
        <Stage
          ref={stageRef} width={width} height={height} scaleX={view.scale} scaleY={view.scale} x={view.x} y={view.y} draggable
          onDragMove={(e) => { if (e.target === e.target.getStage()) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })) }}
          onWheel={(e) => {
            e.evt.preventDefault()
            const c = stageRef.current!.getPointerPosition()!
            zoomAt(c.x, c.y, Math.exp(-e.evt.deltaY * 0.0012))
          }}
          onClick={onClick} onTap={onClick}
          onMouseMove={() => setCursor(pointer())} onMouseLeave={() => setCursor(null)}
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
                if (img) c.drawImage(img, 0, 0)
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
            {(p.step === 'walls' || p.step === 'design') && p.walls.map((w) => (
              <KGroup key={w.id} listening={false}>
                <Line points={w.points.flatMap((q) => [q.x, q.y])} stroke={WALL} strokeWidth={(p.hoverWall === w.id ? 6 : 3) * u} lineJoin="round" opacity={p.step === 'walls' ? 1 : 0.6} />
                {p.step === 'walls' && w.points.map((q, i) => <Circle key={i} {...q} radius={4 * u} fill="#fff" stroke={WALL} strokeWidth={2 * u} />)}
              </KGroup>
            ))}
            {p.step === 'walls' && cursor && (() => {
              const q = wallPoint(cursor)
              return (
                <KGroup listening={false}>
                  {wallEnd && <Line points={[wallEnd.x, wallEnd.y, q.x, q.y]} stroke={WALL} strokeWidth={2 * u} dash={[6 * u, 4 * u]} />}
                  <Circle {...q} radius={5 * u} fill={WALL} />
                </KGroup>
              )
            })()}
            {p.ruler && (p.step === 'scale') && <Ruler a={p.ruler.a} b={p.ruler.b} u={u} label={p.rulerCm ? `${p.rulerCm} cm` : '?'} />}
            {p.step === 'scale' && pending && preview && <Ruler a={pending} b={preview} u={u} />}
            {p.step === 'tv' && pending && (
              <>
                <Circle {...pending} radius={6 * u} fill={TOOL} />
                {preview && <Arrow points={[preview.x, preview.y, pending.x, pending.y]} stroke={TOOL} fill={TOOL} strokeWidth={2.5 * u} pointerLength={12 * u} pointerWidth={11 * u} />}
              </>
            )}
            {p.tv && p.listener && !(p.step === 'tv' && pending) && (p.step === 'tv' || p.step === 'walls' || p.step === 'design') && (
              <Tv
                at={p.tv} heading={p.heading} inches={p.tvInches} pxPerM={scale} u={u}
                draggable={p.step === 'design' && !measuring} onMove={(tv) => p.patch({ tv })} onActive={setDragging}
              />
            )}
            {p.step === 'tv' && p.tv && p.listener && !pending && (
              <>
                <Arrow points={[p.listener.x, p.listener.y, p.tv.x, p.tv.y]} stroke={TOOL} fill={TOOL} strokeWidth={2.5 * u} pointerLength={12 * u} pointerWidth={11 * u} />
                <Circle {...p.listener} radius={7 * u} fill="#fff" stroke={TOOL} strokeWidth={2.5 * u} />
              </>
            )}
            {design && (
              <KGroup>
                {activeDef && <Zone def={activeDef} placements={p.placements} origin={p.listener!} heading={heading} scale={scale} h={h} u={u} />}
                {sources.filter((s) => s.image).map((s) => {
                  // Punkt odbicia od sufitu dla głównego miejsca: tu sufit musi odbijać dźwięk (Dolby).
                  const a = localToPlan(s.pos, p.listener!, heading, scale)
                  const c = localToPlan(reflectionAt(s.pos, s.image!).ceilingPoint, p.listener!, heading, scale)
                  const on = active === s.def.id
                  return (
                    <KGroup key={`refl-${s.def.id}`} listening={false} opacity={on ? 1 : 0.55}>
                      <Line points={[a.x, a.y, c.x, c.y]} stroke={ACCENT} strokeWidth={(on ? 1.6 : 1) * u} dash={[3 * u, 3 * u]} />
                      <Line points={[c.x - 5 * u, c.y - 5 * u, c.x + 5 * u, c.y + 5 * u]} stroke={ACCENT} strokeWidth={1.8 * u} />
                      <Line points={[c.x - 5 * u, c.y + 5 * u, c.x + 5 * u, c.y - 5 * u]} stroke={ACCENT} strokeWidth={1.8 * u} />
                      {on && <KText text="odbicie od sufitu" x={c.x + 8 * u} y={c.y - 6 * u} fontSize={11 * u} fill={ACCENT} fontStyle="bold" />}
                    </KGroup>
                  )
                })}
                {sources.filter((s) => s.def.kind === 'bed').map((s) => {
                  const q = localToPlan(s.pos, p.listener!, heading, scale)
                  return <Line key={s.def.id} points={[p.listener!.x, p.listener!.y, q.x, q.y]} stroke={INK} opacity={0.45} strokeWidth={u} dash={[5 * u, 4 * u]} listening={false} />
                })}
                <Listener
                  at={p.listener!} heading={heading} u={u} locked={measuring}
                  onMove={p.moveListener}
                  onActive={(on) => setDragging(on)}
                />
                {p.showPeople && p.people.map((o) => {
                  const l = planToLocal(o.at, p.listener!, heading, scale)
                  return (
                    <PersonMark
                      key={o.id} person={o} u={u} locked={measuring} level={evaluate && !isBlocked(l, segments) ? evaluate(l.fwd, l.right).level : null}
                      onMove={(at) => p.updatePerson(o.id, { at })} onActive={setDragging}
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
                      key={s.def.id} def={s.def} at={pos} u={u} active={active === s.def.id} locked={measuring} fixed={fixed} blocked={isBlocked(s.pos, segments)}
                      toCenter={Math.atan2(p.listener!.y - pos.y, p.listener!.x - pos.x)}
                      onHover={(on) => { if (!dragging) setActive(on ? s.def.id : null) }}
                      onDrag={(on) => { setDragging(on); setActive(on ? s.def.id : null) }}
                      onMove={(pt) => {
                        // Nakładka blisko środka głośnika wskakuje na niego (jak miarka na środek głośnika).
                        const host = def.kind === 'reflected' ? spk[def.host] : undefined
                        const at = host && Math.hypot(pt.x - host.x, pt.y - host.y) < SNAP_PX * u ? host : pt
                        const l = planToLocal(at, p.listener!, heading, scale)
                        p.moveSpeaker(s.def.id, l.fwd, l.right)
                        // Zwracamy pozycję po ograniczeniach – znacznik nie wyjdzie poza zakres.
                        const next = useProject.getState().placements[s.def.id]
                        return localToPlan(placementToLocal(next, h), p.listener!, heading, scale)
                      }}
                    />
                  )
                })}
                {activeDef && sources.filter((s) => s.def.id === active && !isBlocked(s.pos, segments)).flatMap((s) =>
                  wallDistances(s.pos, segments).map((d, i) => (
                    <Ruler key={i} u={u} color={WALL} label={cm(d.distance)}
                      a={localToPlan(s.pos, p.listener!, heading, scale)} b={localToPlan(d.foot, p.listener!, heading, scale)} />
                  )))}
                {p.showMeasures && p.measures.map((m) => {
                  const r = resolveMeasure(m, spk)
                  return r && <Ruler key={m.id} {...r} u={u} color={MEASURE} bold={p.hoverMeasure === m.id} label={`${m.id}:  ${cm(lengthM(r, scale))}`} />
                })}
                {measuring && startPoint && <Circle {...startPoint} radius={5 * u} fill={MEASURE} listening={false} />}
                {measurePreview && <Ruler {...measurePreview} u={u} color={MEASURE} label={cm(lengthM(measurePreview, scale))} />}
                {wallSnap && <Circle {...((hoverAnchor && 'point' in hoverAnchor && hoverAnchor.wall && measurePreview?.b) || wallSnap)} radius={8 * u} stroke={MEASURE} strokeWidth={3 * u} listening={false} />}
                {snapped && <Circle {...snapped} radius={22 * u} stroke={MEASURE} strokeWidth={3 * u} listening={false} />}
              </KGroup>
            )}
          </Layer>
        </Stage>
      )}
      {probe && cursor && <Probe q={probe} x={cursor.x * view.scale + view.x} y={cursor.y * view.scale + view.y} w={width} h={height} />}
      {design && <Legend />}
      <ActionIcon.Group className="zoom">
        <ActionIcon variant="default" size="lg" aria-label="Pomniejsz" onClick={() => zoomAt(width / 2, height / 2, 1 / 1.3)}><IconMinus size={18} /></ActionIcon>
        <ActionIcon variant="default" size="lg" aria-label="Dopasuj do okna" onClick={fit}><IconMaximize size={18} /></ActionIcon>
        <ActionIcon variant="default" size="lg" aria-label="Powiększ" onClick={() => zoomAt(width / 2, height / 2, 1.3)}><IconPlus size={18} /></ActionIcon>
      </ActionIcon.Group>
    </div>
  )
}

const hintFor = (step: string, started: boolean) =>
  step === 'walls'
    ? started ? 'Kliknij kolejny narożnik. Esc kończy linię, Backspace cofa' : 'Kliknij początek ściany'
    : step === 'scale'
    ? started ? 'Kliknij koniec wymiaru' : 'Kliknij początek znanego wymiaru na planie'
    : started ? 'Kliknij miejsce, z którego oglądasz – strzałka wskaże telewizor' : 'Kliknij środek telewizora'

const Hint = ({ children }: { children: React.ReactNode }) => (
  <Paper className="hint" shadow="sm" withBorder><Text size="sm" fw={600}>{children}</Text></Paper>
)

function Ruler({ a, b, u, label, color = TOOL, bold }: { a: Point; b: Point; u: number; label?: string; color?: string; bold?: boolean }) {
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
        <Label x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - lift}>
          <Tag fill={color} cornerRadius={4 * u} pointerDirection="down" pointerWidth={8 * u} pointerHeight={5 * u} />
          <KText text={label} fontSize={13 * u} padding={5 * u} fill="#fff" fontStyle="bold" />
        </Label>
      )}
    </KGroup>
  )
}

function Tv({ at, heading, inches, pxPerM, u, draggable, onMove, onActive }: {
  at: Point; heading: number; inches: number; pxPerM: number | null; u: number
  draggable: boolean; onMove: (p: Point) => void; onActive: (on: boolean) => void
}) {
  const w = pxPerM ? inches * 0.0254 * (16 / Math.hypot(16, 9)) * pxPerM : 60 * u
  const t = 6 * u
  return (
    <KGroup
      name="tv" x={at.x} y={at.y} rotation={toDeg(heading)} listening={draggable} draggable={draggable}
      onMouseEnter={(e) => setCursorStyle(e, 'move')} onMouseLeave={(e) => setCursorStyle(e, '')}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      {/* Ekran jest cienki – szersze pole chwytu */}
      <Rect x={-8 * u} y={-w / 2 - 4 * u} width={36 * u} height={w + 8 * u} fill="transparent" />
      <Rect x={-t / 2} y={-w / 2} width={t} height={w} fill={INK} cornerRadius={2 * u} />
      <KText text="TV" x={9 * u} y={-6 * u} fontSize={12 * u} fontStyle="bold" fill={INK} />
    </KGroup>
  )
}

/** Dozwolony obszar wskazanego głośnika. */
function Zone({ def, placements, origin, heading, scale, h, u }: {
  def: SpeakerDef; placements: Placements; origin: Point; heading: number; scale: number; h: number; u: number
}) {
  const style = { fill: 'rgba(194,65,12,0.12)', stroke: TOOL, strokeWidth: 1.2 * u, dash: [6 * u, 4 * u], listening: false, closed: true }
  if (def.kind === 'reflected') {
    const host = placements[def.host]
    if (!host) return null
    return <Circle {...localToPlan(placementToLocal(host, h), origin, heading, scale)} radius={ENABLED.hostMax * scale} {...style} />
  }
  const LEN = 6 // m, tylko do rysowania
  let pts: { fwd: number; right: number }[]
  if (def.kind === 'bed') {
    const side = def.side || 1
    const arc = Array.from({ length: 9 }, (_, k) => toRad(side * (def.azimuth.min + ((def.azimuth.max - def.azimuth.min) * k) / 8)))
    pts = [{ fwd: 0, right: 0 }, ...arc.map((a) => ({ fwd: LEN * Math.cos(a), right: LEN * Math.sin(a) }))]
  } else if (def.kind === 'top') {
    const near = h / Math.tan(toRad(def.elevation.min))
    const far = h / Math.tan(toRad(def.elevation.max))
    const [a, b] = [0.2 * def.side, 4 * def.side]
    pts = [{ fwd: near, right: a }, { fwd: near, right: b }, { fwd: far, right: b }, { fwd: far, right: a }]
  } else return null
  return <Line {...style} points={pts.flatMap((l) => { const q = localToPlan(l, origin, heading, scale); return [q.x, q.y] })} />
}

function Listener({ at, heading, u, locked, onMove, onActive }: {
  locked: boolean; at: Point; heading: number; u: number; onMove: (p: Point) => void; onActive: (on: boolean) => void
}) {
  return (
    <KGroup
      name="listener" x={at.x} y={at.y} draggable={!locked}
      onMouseEnter={(e) => setCursorStyle(e, locked ? '' : 'move')} onMouseLeave={(e) => setCursorStyle(e, '')}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      <Circle radius={22 * u} fill="transparent" />
      <Arrow rotation={toDeg(heading)} points={[12 * u, 0, 36 * u, 0]} stroke={TOOL} fill={TOOL} strokeWidth={2.5 * u} pointerLength={9 * u} pointerWidth={9 * u} />
      <Circle radius={12 * u} fill="#fff" stroke={TOOL} strokeWidth={3 * u} />
      <Circle radius={4 * u} fill={TOOL} />
    </KGroup>
  )
}

function PersonMark({ person, level, u, locked, onMove, onActive }: {
  person: Person; level: Level | null; u: number; locked: boolean; onMove: (p: Point) => void; onActive: (on: boolean) => void
}) {
  const name = personName(person)
  return (
    <KGroup
      name={`person-${person.id}`} {...person.at} draggable={!locked}
      onMouseEnter={(e) => setCursorStyle(e, locked ? '' : 'move')} onMouseLeave={(e) => setCursorStyle(e, '')}
      onDragStart={() => onActive(true)} onDragEnd={() => onActive(false)}
      onDragMove={(e) => { e.cancelBubble = true; onMove({ x: e.target.x(), y: e.target.y() }) }}
    >
      <Circle radius={22 * u} fill="transparent" />
      <Circle radius={13 * u} fill={level ? LEVEL_COLOR[level] : '#fff'} stroke={TOOL} strokeWidth={2.5 * u} />
      <KText
        text={person.name.trim() ? [...name][0].toUpperCase() : String(person.id)} width={26 * u} height={26 * u} x={-13 * u} y={-13 * u}
        align="center" verticalAlign="middle" fontSize={13 * u} fontStyle="bold" fill={level ? LEVEL_INK[level] : INK}
      />
      <Label y={17 * u} listening={false}>
        <Tag fill="#fff" opacity={0.85} cornerRadius={3 * u} pointerDirection="up" pointerWidth={0} pointerHeight={0} />
        <KText text={name} fontSize={12 * u} padding={2 * u} fill={INK} fontStyle="bold" />
      </Label>
    </KGroup>
  )
}

function SpeakerMark({ def, at, u, active, locked, fixed = false, blocked, toCenter, onHover, onDrag, onMove }: {
  def: SpeakerDef; at: Point; u: number; active: boolean; locked: boolean; fixed?: boolean; blocked: boolean; toCenter: number
  onHover: (on: boolean) => void; onDrag: (on: boolean) => void; onMove: (p: Point) => Point
}) {
  const size = 30 * u
  const stroke = blocked ? BLOCKED : active ? TOOL : INK
  return (
    <KGroup
      name={`spk-${def.id}`} x={at.x} y={at.y} draggable={!locked && !fixed} listening={!fixed}
      onMouseEnter={(e) => { if (locked) return; setCursorStyle(e, 'move'); onHover(true) }}
      onMouseLeave={(e) => { setCursorStyle(e, ''); onHover(false) }}
      onDragStart={() => onDrag(true)} onDragEnd={() => onDrag(false)}
      onDragMove={(e) => { e.cancelBubble = true; e.target.position(onMove({ x: e.target.x(), y: e.target.y() })) }}
    >
      {def.kind === 'reflected' ? (
        <>
          <Circle radius={27 * u} fill="transparent" stroke={stroke} strokeWidth={2 * u} dash={[3 * u, 2.5 * u]} hitStrokeWidth={12 * u} />
          <Arrow points={[0, -24 * u, 0, -34 * u]} stroke={stroke} fill={stroke} strokeWidth={1.8 * u} pointerLength={4 * u} pointerWidth={5 * u} />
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
        <KText text={def.label} width={40 * u} x={-20 * u} y={29 * u} align="center" fontSize={10 * u} fontStyle="bold" fill={stroke} />
      ) : (
        <KText
          text={def.label} width={40 * u} height={size} x={-20 * u} y={-size / 2} align="center" verticalAlign="middle"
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
      <Text size="sm" fw={700}>{LEVEL_NAME[q.level]}</Text>
      <Text size="xs" c="dimmed" mb={4}>{q.margin > 0 ? 'W obszarze najdokładniejszego obrazu' : 'Poza obszarem najdokładniejszego obrazu'}</Text>
      <PartRows q={q} />
    </Paper>
  )
}

const Legend = () => (
  <Paper className="legend" withBorder shadow="xs">
    <Stack gap={4}>
      <Text size="xs" fw={600}>Jak tu słychać</Text>
      {([4, 3, 2, 1] as const).map((l) => (
        <Group key={l} gap={8} wrap="nowrap">
          <div className="swatch" style={{ background: LEVEL_COLOR[l] }} />
          <Text size="xs">{LEVEL_NAME[l]}</Text>
        </Group>
      ))}
      <Group gap={8} wrap="nowrap">
        <div style={{ width: 22, borderTop: `3px solid ${ACCENT}`, flex: 'none' }} />
        <Text size="xs">Najdokładniejszy obraz dźwięku</Text>
      </Group>
    </Stack>
  </Paper>
)
