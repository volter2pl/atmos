import { ActionIcon, Button, Group, NumberInput, Stack, Text, TextInput } from '@mantine/core'
import { IconArmchair, IconArrowLeft, IconArrowRight, IconTrash } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { wallLength } from '../acoustics/walls'
import { FURNITURE_MAX, FURNITURE_MIN, furnitureName, MAX_FURNITURE } from '../furniture'
import { NAME_LENGTH } from '../acoustics/seats'
import { pxPerM, useProject, type Step } from '../store'
import { DesignConfig } from './DesignPanel'
import { Section } from './Section'
import { STEP_INFO, useSteps } from './steps'

/** Lewy panel: tylko to, co trzeba ustawić w bieżącym kroku. */
export function ConfigPanel() {
  const { step, prev, next, go } = useSteps()
  const p = useProject()
  const info = STEP_INFO[step]
  const toNext = () => next && go(next)
  const canNext: Record<Step, boolean> = {
    import: true, scale: Boolean(p.ruler && p.rulerCm), walls: true, tv: Boolean(p.tv && p.listener), design: false,
  }
  const forms: Record<Step, ReactNode> = {
    import: <ReplacePlan />,
    scale: <ScaleForm next={toNext} />,
    walls: <RoomForm />,
    tv: <TvForm />,
    design: <DesignConfig />,
  }
  return (
    <div className="panel-inner">
      <div className="panel-scroll">
        <div className="panel-head">
          <h2 className="panel-title">{info.title}</h2>
          <Text className="panel-lead">{info.lead}</Text>
        </div>
        <div className="panel-body">{forms[step]}</div>
      </div>
      {next && (
        <div className="panel-foot">
          {prev && (
            <Button variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} onClick={() => go(prev)}>Wstecz</Button>
          )}
          <Button className="next" rightSection={<IconArrowRight size={16} />} disabled={!canNext[step]} onClick={toNext}>
            {step === 'walls' && !p.walls.length ? 'Dalej bez ścian' : `Dalej: ${STEP_INFO[next].label.toLowerCase()}`}
          </Button>
        </div>
      )}
    </div>
  )
}

function ReplacePlan() {
  const restart = useProject((s) => s.restart)
  return (
    <Stack gap="sm">
      <Text size="sm">Wczytanie nowego planu lub projektu usunie bieżący. Aby go zachować, najpierw kliknij „Eksportuj” na górze.</Text>
      <Button variant="light" color="red" onClick={restart}>Usuń i wczytaj nowy</Button>
    </Stack>
  )
}

function RoomForm() {
  return (
    <Stack gap={28}>
      <Section title="Ściany"><WallsForm /></Section>
      <Section title="Meble"><FurnitureForm /></Section>
      <Section title="Wysokości"><HeightForm /></Section>
    </Stack>
  )
}

function FurnitureForm() {
  const p = useProject()
  const scale = pxPerM(p)
  if (!scale) return null
  // Kolejność pól jak na ekranie: najpierw wymiar w poziomie, także po obróceniu widoku.
  const keys = p.viewRotation % 2 ? (['depth', 'width'] as const) : (['width', 'depth'] as const)
  return (
    <Stack gap="sm">
      {p.furniture.length > 0 && (
        <div className="rows">
          {p.furniture.map((f) => (
            <div key={f.id} className="row furniture-row" data-active={p.hoverFurniture === f.id || undefined}
              onMouseEnter={() => p.patch({ hoverFurniture: f.id })} onMouseLeave={() => p.patch({ hoverFurniture: null })}>
              <TextInput size="xs" aria-label={`Nazwa: ${furnitureName(f)}`} placeholder={`Mebel ${f.id}`} maxLength={NAME_LENGTH} value={f.name}
                onChange={(e) => p.updateFurniture(f.id, { name: e.currentTarget.value })} />
              {keys.map((k, i) => (
                <NumberInput key={k} size="xs" hideControls decimalScale={0} suffix=" cm" min={FURNITURE_MIN * 100} max={FURNITURE_MAX * 100}
                  aria-label={`${furnitureName(f)}: wymiar w ${i ? 'pionie' : 'poziomie'}`} title={i ? 'Wymiar w pionie' : 'Wymiar w poziomie'}
                  value={Math.round((f[k] / scale) * 100)}
                  onChange={(v) => typeof v === 'number' && v >= FURNITURE_MIN * 100 && v <= FURNITURE_MAX * 100 && v !== Math.round((f[k] / scale) * 100) && p.resizeFurniture(f.id, { [k]: v / 100 })} />
              ))}
              <ActionIcon variant="subtle" color="gray" aria-label={`Usuń: ${furnitureName(f)}`} onClick={() => p.removeFurniture(f.id)}><IconTrash size={16} /></ActionIcon>
            </div>
          ))}
        </div>
      )}
      <Button variant="default" leftSection={<IconArmchair size={17} />} disabled={p.furniture.length >= MAX_FURNITURE} onClick={() => { p.finishWall(); p.addFurniture() }}>Dodaj mebel</Button>
      <Text size="xs" c="dimmed">
        {p.furniture.length ? 'Przeciągnij mebel na planie, a za boki zmień jego wymiary.' : 'Zaznacz kanapę, szafkę albo stół, żeby widzieć, ile zostaje miejsca.'} Meble nie wpływają na oceny dźwięku.
      </Text>
    </Stack>
  )
}

function HeightForm() {
  const { ceiling, ear, patch } = useProject()
  return (
    <Stack gap="md">
      <NumberInput label="Wysokość sufitu" description="Od niej zależą kąty głośników sufitowych i odbicia od sufitu" suffix=" m" decimalSeparator="," decimalScale={2} step={0.05} min={1.8} max={8} value={ceiling}
        onChange={(v) => typeof v === 'number' && v >= 1.8 && v <= 8 && patch({ ceiling: v })} />
      <NumberInput label="Wysokość uszu siedzącej osoby" description="Dolby przyjmuje 1,2 m" suffix=" m" decimalSeparator="," decimalScale={2} step={0.05} min={0.6} max={1.6} value={ear}
        onChange={(v) => typeof v === 'number' && v >= 0.6 && v <= 1.6 && patch({ ear: v })} />
    </Stack>
  )
}

function ScaleForm({ next }: { next: () => void }) {
  const { ruler, rulerCm, setRuler } = useProject()
  if (!ruler) return <Waiting>Czekam na odcinek na planie.</Waiting>
  return (
    <NumberInput key={`${ruler.a.x}-${ruler.b.x}-${ruler.a.y}-${ruler.b.y}`} label="Długość zaznaczonego odcinka" suffix=" cm" decimalSeparator="," min={1} max={10000} autoFocus
      description="Kliknij na planie ponownie, aby zaznaczyć inny odcinek"
      value={rulerCm ?? ''} onChange={(v) => setRuler(ruler, typeof v === 'number' && v > 0 ? v : null)}
      onKeyDown={(e) => e.key === 'Enter' && rulerCm && next()} />
  )
}

function TvForm() {
  const p = useProject()
  return (
    <Stack gap="md">
      {!p.tv && <Waiting>Czekam na telewizor i miejsce na planie.</Waiting>}
      <NumberInput label="Przekątna telewizora" description="Tylko do narysowania ekranu na planie" suffix={'″'} min={20} max={200} value={p.tvInches}
        onChange={(v) => typeof v === 'number' && v >= 20 && p.patch({ tvInches: v })} />
    </Stack>
  )
}

function WallsForm() {
  const p = useProject()
  const scale = pxPerM(p)
  const lines = p.walls.filter((w) => w.points.length > 1)
  if (!scale || !lines.length) return <Waiting>Czekam na pierwszą ścianę. W przejściach zostaw przerwę.</Waiting>
  return (
    <div className="rows">
      {lines.map((w) => (
        <Group key={w.id} className="row" justify="space-between" wrap="nowrap"
          onMouseEnter={() => p.patch({ hoverWall: w.id })} onMouseLeave={() => p.patch({ hoverWall: null })}>
          <Text size="sm">Linia {w.id}</Text>
          <Group gap={4} wrap="nowrap">
            <Text size="sm" className="num">{(wallLength(w) / scale).toLocaleString('pl', { maximumFractionDigits: 2 })} m</Text>
            <ActionIcon variant="subtle" color="gray" aria-label={`Usuń linię ${w.id}`} onClick={() => p.removeWall(w.id)}><IconTrash size={16} /></ActionIcon>
          </Group>
        </Group>
      ))}
    </div>
  )
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <div className="waiting"><span className="pulse" aria-hidden="true" /><Text size="sm">{children}</Text></div>
)
