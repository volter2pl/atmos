import { Accordion, ActionIcon, Anchor, Button, Group, NumberInput, Stack, Text, ThemeIcon, Title, Tooltip } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconArrowBackUp, IconArrowForwardUp, IconDownload, IconFilePlus, IconHelpCircle, IconRestore, IconTrash } from '@tabler/icons-react'
import { useEffect, useState, type ReactNode } from 'react'
import { wallLength } from '../acoustics/walls'
import { downloadProject } from '../projectFile'
import { bindUndoKeys, redo, revertToFile, undo, useHistory } from '../history'
import { differsFromFile, pxPerM, STEPS, useProject, type Step } from '../store'
import { DesignPanel } from './DesignPanel'
import { HelpModal } from './HelpModal'

export function Sidebar() {
  const p = useProject()
  const placed = p.tv !== null && p.listener !== null
  const [help, { open, close }] = useDisclosure(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const canUndo = useHistory((h) => h.past.length > 0)
  const canRedo = useHistory((h) => h.future.length > 0)
  const dirty = useProject(differsFromFile)
  useEffect(bindUndoKeys, [])
  const exportProject = async () => {
    setExporting(true)
    setExportError(false)
    try {
      await downloadProject(useProject.getState())
      useProject.getState().markExported()
    } catch (e) {
      console.error(e)
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }
  const scale = pxPerM(p)
  const ready: Record<Step, boolean> = {
    import: true,
    height: p.plan !== null,
    scale: p.plan !== null,
    tv: scale !== null,
    walls: scale !== null && placed,
    design: scale !== null && placed,
  }
  const go = (step: Step) => ready[step] && p.patch({ step })

  const steps: { id: Step; label: string; summary: string; form?: ReactNode }[] = [
    { id: 'import', label: 'Plan', summary: p.fileName || 'Wczytaj PDF, obraz lub projekt', form: p.plan ? <ReplacePlan /> : undefined },
    { id: 'height', label: 'Wysokość pomieszczenia', summary: p.plan ? `${p.ceiling.toLocaleString('pl')} m` : 'Podaj w metrach', form: <HeightForm next={() => go('scale')} /> },
    { id: 'scale', label: 'Skala', summary: scale ? `Wzorzec: ${p.rulerCm} cm` : 'Zaznacz znany wymiar', form: <ScaleForm next={() => go('tv')} /> },
    { id: 'tv', label: 'Telewizor i kierunek patrzenia', summary: p.tv ? 'Wskazane' : 'Wskaż na planie', form: <TvForm next={() => go('walls')} /> },
    { id: 'walls', label: 'Ściany', summary: p.walls.length ? `Linie: ${p.walls.length}` : 'Opcjonalnie', form: <WallsForm next={() => go('design')} /> },
    { id: 'design', label: 'Układ głośników', summary: 'Wybierz system i dopasuj' },
  ]

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3}>Atmos Planer</Title>
        <Group gap={4}>
          {p.plan && (
            <Tooltip label="Zapisz plan, układ i ustawienia do pliku">
              <Button size="compact-sm" variant="light" leftSection={<IconDownload size={16} />} loading={exporting} onClick={() => void exportProject()}>Eksportuj</Button>
            </Tooltip>
          )}
          <Tooltip label="Jak to liczymy"><ActionIcon variant="subtle" aria-label="Jak to liczymy" onClick={open}><IconHelpCircle size={20} /></ActionIcon></Tooltip>
          {p.plan && (
            <Tooltip label="Nowy plan lub projekt">
              <ActionIcon
                variant="subtle" color="gray" aria-label="Nowy plan lub projekt"
                onClick={() => p.patch({ step: 'import' })}
              ><IconFilePlus size={20} /></ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>
      {p.plan && (
        <Group gap={4}>
          <Tooltip label="Cofnij (Ctrl+Z)">
            <ActionIcon variant="default" aria-label="Cofnij" disabled={!canUndo} onClick={undo}><IconArrowBackUp size={18} /></ActionIcon>
          </Tooltip>
          <Tooltip label="Ponów (Ctrl+Shift+Z)">
            <ActionIcon variant="default" aria-label="Ponów" disabled={!canRedo} onClick={redo}><IconArrowForwardUp size={18} /></ActionIcon>
          </Tooltip>
          {dirty && (
            <Tooltip label="Odrzuć zmiany od ostatniego wczytania lub eksportu pliku. Można to cofnąć.">
              <Button size="compact-sm" variant="subtle" color="gray" leftSection={<IconRestore size={16} />} onClick={revertToFile}>Przywróć z pliku</Button>
            </Tooltip>
          )}
        </Group>
      )}
      {exportError && <Text size="sm" c="red">Nie udało się wyeksportować projektu. Spróbuj ponownie.</Text>}
      <HelpModal opened={help} onClose={close} />

      {p.step === 'design' ? (
        <>
          <Text size="sm" c="dimmed">
            {p.fileName} · sufit {p.ceiling.toLocaleString('pl')} m.{' '}
            <Anchor component="button" size="sm" onClick={() => go('height')}>Zmień dane pomieszczenia</Anchor>
          </Text>
          <DesignPanel />
        </>
      ) : (
        <Accordion value={p.step} onChange={(v) => v && go(v as Step)} variant="separated">
          {steps.map((s, i) => (
            <Accordion.Item key={s.id} value={s.id}>
              <Accordion.Control
                disabled={!ready[s.id]}
                icon={<ThemeIcon radius="xl" size="md" variant={STEPS.indexOf(p.step) >= i ? 'filled' : 'light'}>{i + 1}</ThemeIcon>}
              >
                <Text size="sm" fw={600}>{s.label}</Text>
                <Text size="xs" c="dimmed">{s.summary}</Text>
              </Accordion.Control>
              {s.form && <Accordion.Panel>{s.form}</Accordion.Panel>}
            </Accordion.Item>
          ))}
        </Accordion>
      )}
    </Stack>
  )
}

function ReplacePlan() {
  const { patch, restart } = useProject()
  return (
    <Stack gap="xs">
      <Text size="sm">Wczytanie nowego planu lub projektu usunie bieżący. Aby go zachować, najpierw kliknij „Eksportuj”.</Text>
      <Group gap="xs">
        <Button size="xs" color="red" onClick={restart}>Usuń i wczytaj nowy</Button>
        <Button size="xs" variant="default" onClick={() => patch({ step: 'height' })}>Zostaw obecny</Button>
      </Group>
    </Stack>
  )
}

function HeightForm({ next }: { next: () => void }) {
  const { ceiling, ear, patch } = useProject()
  return (
    <Stack gap="xs">
      <NumberInput label="Wysokość pomieszczenia" suffix=" m" decimalSeparator="," decimalScale={2} step={0.05} min={1.8} max={8} value={ceiling}
        onChange={(v) => typeof v === 'number' && v >= 1.8 && v <= 8 && patch({ ceiling: v })} />
      <NumberInput label="Wysokość uszu siedzącej osoby" description="Dolby przyjmuje 1,2 m" suffix=" m" decimalSeparator="," decimalScale={2} step={0.05} min={0.6} max={1.6} value={ear}
        onChange={(v) => typeof v === 'number' && v >= 0.6 && v <= 1.6 && patch({ ear: v })} />
      <Button onClick={next}>Dalej</Button>
    </Stack>
  )
}

function ScaleForm({ next }: { next: () => void }) {
  const { ruler, rulerCm, setRuler } = useProject()
  return (
    <Stack gap="xs">
      <Text size="sm">Zaznacz na planie początek i koniec znanego wymiaru. Im dłuższy odcinek, tym dokładniejsza skala.</Text>
      {ruler && (
        <NumberInput key={`${ruler.a.x}-${ruler.b.x}-${ruler.a.y}-${ruler.b.y}`} label="Długość tego odcinka" suffix=" cm" decimalSeparator="," min={1} max={10000} autoFocus
          value={rulerCm ?? ''} onChange={(v) => setRuler(ruler, typeof v === 'number' && v > 0 ? v : null)}
          onKeyDown={(e) => e.key === 'Enter' && rulerCm && next()} />
      )}
      <Button onClick={next} disabled={!ruler || !rulerCm}>Dalej</Button>
    </Stack>
  )
}

function WallsForm({ next }: { next: () => void }) {
  const p = useProject()
  const scale = pxPerM(p)
  return (
    <Stack gap="xs">
      <Text size="sm">
        Klikaj kolejne narożniki ścian wokół miejsca odsłuchu. Linia nie musi się zamykać: w przejściach i przy otwartej części zostaw przerwę.
      </Text>
      {scale && p.walls.filter((w) => w.points.length > 1).map((w) => (
        <Group key={w.id} justify="space-between" wrap="nowrap"
          onMouseEnter={() => p.patch({ hoverWall: w.id })} onMouseLeave={() => p.patch({ hoverWall: null })}>
          <Text size="sm"><b>Linia {w.id}</b>: {(wallLength(w) / scale).toLocaleString('pl', { maximumFractionDigits: 1 })} m</Text>
          <ActionIcon variant="subtle" color="red" aria-label={`Usuń linię ${w.id}`} onClick={() => p.removeWall(w.id)}><IconTrash size={16} /></ActionIcon>
        </Group>
      ))}
      <Button onClick={next}>{p.walls.length ? 'Dalej' : 'Pomiń'}</Button>
    </Stack>
  )
}

function TvForm({ next }: { next: () => void }) {
  const p = useProject()
  const scale = pxPerM(p)
  const dist = p.tv && p.listener && scale ? Math.hypot(p.tv.x - p.listener.x, p.tv.y - p.listener.y) / scale : null
  return (
    <Stack gap="xs">
      <Text size="sm">Kliknij środek telewizora, potem miejsce, z którego oglądasz. Kolejne kliknięcia zaznaczą od nowa.</Text>
      <NumberInput label="Przekątna telewizora" description="Tylko do narysowania ekranu na planie" suffix={'″'} min={20} max={200} value={p.tvInches}
        onChange={(v) => typeof v === 'number' && v >= 20 && p.patch({ tvInches: v })} />
      {dist && <Text size="sm">Odległość od telewizora: <b>{dist.toLocaleString('pl', { maximumFractionDigits: 2 })} m</b></Text>}
      <Button onClick={next} disabled={!dist}>Dalej</Button>
    </Stack>
  )
}
