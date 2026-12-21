import type Konva from 'konva'
import { useRef } from 'react'
import { Group, Line, Rect, Text } from 'react-konva'
import type { Point } from '../acoustics/geometry'
import type { Wall } from '../acoustics/walls'
import { dragSide, FURNITURE_MAX, FURNITURE_MIN, furnitureName, sideAxis, sideLine, SIDES, snapToWalls, type Furniture } from '../furniture'

export const FURNITURE_COLOR = '#475569'
const SNAP_PX = 8

/** Mebel na planie. mode: 'edit' – przesuwanie i rozciąganie za boki, 'move' – tylko przesuwanie, 'ghost' – sam dyskretny kształt. */
export function FurnitureShape({ f, mode, active, walls, scale, step, u, rot, setCursor, onHover, onChange, onDragStart }: {
  f: Furniture; mode: 'edit' | 'move' | 'ghost'; active: boolean; walls: Wall[]; scale: number
  /** Zaokrąglenie wymiaru przy rozciąganiu [px planu] */
  step: number
  u: number; rot: number
  setCursor: (e: Konva.KonvaEventObject<MouseEvent>, cursor: string) => void
  onHover: (on: boolean) => void; onChange: (next: Partial<Furniture>) => void; onDragStart: () => void
}) {
  /** Mebel sprzed rozciągania: przesunięcie boku liczymy zawsze od niego */
  const base = useRef<Furniture | null>(null)
  const ghost = mode === 'ghost'
  const leave = (e: Konva.KonvaEventObject<MouseEvent>) => { setCursor(e, ''); onHover(false) }
  // Szybki ruch wyprowadza mysz poza mebel, zanim Konva zacznie przeciąganie, więc wskazanie ustawiamy tu jeszcze raz.
  const start = () => { onDragStart(); onHover(true) }
  const end = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const q = e.target.getStage()?.getRelativePointerPosition()
    const over = q && Math.abs(q.x - f.at.x) <= f.width / 2 + 6 * u && Math.abs(q.y - f.at.y) <= f.depth / 2 + 6 * u
    if (!over) { setCursor(e, ''); onHover(false) }
  }
  const textWidth = Math.max(140 * u, rot % 180 ? f.depth : f.width)
  return (
    <>
      <Group
        name="furniture" x={f.at.x} y={f.at.y} draggable={!ghost} listening={!ghost} opacity={ghost ? 0.4 : 1}
        onMouseEnter={(e) => { setCursor(e, 'move'); onHover(true) }} onMouseLeave={leave}
        onDragStart={start} onDragEnd={end}
        onDragMove={(e) => {
          e.cancelBubble = true
          const at = snapToWalls({ ...f, at: { x: e.target.x(), y: e.target.y() } }, walls, SNAP_PX * u)
          e.target.position(at)
          onChange({ at })
        }}
      >
        <Rect
          x={-f.width / 2} y={-f.depth / 2} width={f.width} height={f.depth} cornerRadius={3 * u}
          fill={active ? 'rgba(71,85,105,0.24)' : 'rgba(71,85,105,0.13)'} stroke={FURNITURE_COLOR} strokeWidth={(ghost ? 1.2 : 2) * u}
        />
        {!ghost && (
          <Text text={furnitureName(f)} rotation={-rot} width={textWidth} height={18 * u} offsetX={textWidth / 2} offsetY={9 * u}
            align="center" verticalAlign="middle" fontSize={13 * u} fontStyle="bold" fill={FURNITURE_COLOR}
            stroke="rgba(255,255,255,0.85)" strokeWidth={3 * u} fillAfterStrokeEnabled lineJoin="round" listening={false} />
        )}
      </Group>
      {mode === 'edit' && SIDES.map((side) => {
        const [a, b] = sideLine(f, side)
        const axis = sideAxis(side)
        const horizontal = (axis === 'x') !== (rot % 180 !== 0)
        return (
          <Line
            key={side} name="furniture" points={[a.x, a.y, b.x, b.y]} stroke="transparent" strokeWidth={2 * u} hitStrokeWidth={12 * u} draggable
            onMouseEnter={(e) => { setCursor(e, horizontal ? 'ew-resize' : 'ns-resize'); onHover(true) }} onMouseLeave={leave}
            onDragStart={() => { base.current = f; start() }}
            onDragMove={(e) => {
              e.cancelBubble = true
              const by: Point = e.target.position()
              e.target.position({ x: 0, y: 0 })
              if (base.current) onChange(dragSide(base.current, side, by[axis], walls, SNAP_PX * u, step, FURNITURE_MIN * scale, FURNITURE_MAX * scale))
            }}
            onDragEnd={(e) => { e.target.position({ x: 0, y: 0 }); base.current = null; end(e) }}
          />
        )
      })}
    </>
  )
}
