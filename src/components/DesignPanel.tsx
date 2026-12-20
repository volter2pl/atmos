import { ActionIcon, Alert, Button, Collapse, Group, Select, Stack, Switch, Table, Text, Title, UnstyledButton } from '@mantine/core'
import { IconAlertTriangle, IconChevronDown, IconInfoCircle, IconRotate2, IconRotateClockwise2, IconRuler2, IconTrash, IconWall } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { getLayout, LAYOUTS } from '../acoustics/layouts'
import { computeGrid, speakerReadouts, type Source } from '../acoustics/model'
import { isBlocked, wallDistances, type Segment } from '../acoustics/walls'
import { designWarnings, type Warning } from '../analysis'
import { lengthM, resolveMeasure, type Anchor } from '../measures'
import { Seats } from './Seats'
import { pxPerM, sourcesOf, speakerPoints, useProject, visibleFrom, wallSegments } from '../store'

const num = (v: number, d = 2) =>
  (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('pl', { minimumFractionDigits: d, maximumFractionDigits: d })

export function DesignPanel() {
  const p = useProject()
  const [speakersOpen, setSpeakersOpen] = useState(false)
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  const sources = useMemo(() => sourcesOf(p), [p.layoutId, p.placements, p.ceiling, p.ear])
  const segments = useMemo(() => wallSegments(p), [p.walls, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const result = useMemo(() => {
    if (!layout || !sources.length) return null
    const readouts = speakerReadouts(sources)
    return {
      grid: computeGrid(layout, sources, p.calibrated, visibleFrom(segments)),
      readouts,
      warnings: designWarnings(p, sources, segments, readouts),
    }
  }, [layout, sources, p.calibrated, segments, p.tv, p.listener, p.heading, p.rotation, p.ceiling, p.ear, p.placements])

  return (
    <Stack>
      <Select
        label="System głośników" placeholder="Wybierz system" allowDeselect={false}
        data={LAYOUTS.map((l) => ({ value: l.id, label: l.name }))} value={p.layoutId}
        onChange={(id) => id && p.selectLayout(id)} description={layout?.description}
      />
      {layout && result && (
        <>
          <Group grow>
            <Button variant="default" leftSection={<IconRotate2 size={18} />} onClick={() => p.patch({ rotation: (p.rotation + 7) % 8 })}>−45°</Button>
            <Button variant="default" leftSection={<IconRotateClockwise2 size={18} />} onClick={() => p.patch({ rotation: (p.rotation + 1) % 8 })}>+45°</Button>
          </Group>
          <Stack gap="xs">
            <Switch label="Symetria lewa–prawa" description="Głośniki sufitowe trzymają też wspólną linię wzdłuż osi telewizora" checked={p.symmetric} onChange={(e) => p.patch({ symmetric: e.currentTarget.checked })} />
            <Switch
              label="Telewizor razem z zestawem" description="Przeciąganie miejsca odsłuchu przesuwa też telewizor"
              checked={p.tvFollows} onChange={(e) => p.patch({ tvFollows: e.currentTarget.checked })}
            />
            <Switch
              label="Amplituner skalibrowany" description="Opóźnienia i poziomy wyrównane w punkcie odsłuchu"
              checked={p.calibrated} onChange={(e) => p.patch({ calibrated: e.currentTarget.checked })}
            />
          </Stack>

          <Seats layout={layout} sources={sources} segments={segments} />

          <div>
            <Title order={5}>Najdokładniejszy obraz dźwięku</Title>
            {result.grid.validWidth > 0 ? (
              <Text size="sm">
                Ok. <b>{num(result.grid.validWidth, 1)} m</b> szerokości i <b>{num(result.grid.validDepth, 1)} m</b> głębokości
                ({num(result.grid.validArea, 1)} m²). Tu kierunki dźwięków są najbliższe zamierzonym. Poza nim nadal słychać dźwięk przestrzenny.
              </Text>
            ) : (
              <Text size="sm">Nawet główne miejsce nie spełnia kryteriów. Wyrównaj odległości głośników albo skalibruj amplituner.</Text>
            )}
          </div>

          <Notes warnings={result.warnings} />
          <WallNotes warnings={result.warnings} />

          <Measures />

          <div>
            <UnstyledButton onClick={() => setSpeakersOpen(!speakersOpen)} aria-expanded={speakersOpen}>
              <Group gap={6} wrap="nowrap">
                <IconChevronDown size={16} style={{ transform: speakersOpen ? 'rotate(180deg)' : undefined }} />
                <Title order={5}>Głośniki</Title>
              </Group>
            </UnstyledButton>
            <Collapse expanded={speakersOpen}>
            <Table fz="xs" verticalSpacing={4} horizontalSpacing={6}>
              <Table.Thead>
                <Table.Tr><Table.Th /><Table.Th>Kąt (zakres)</Table.Th><Table.Th>Odległość</Table.Th>{segments.length > 0 && <Table.Th>Ściana</Table.Th>}<Table.Th>Opóźn.</Table.Th><Table.Th>Poziom</Table.Th></Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {result.readouts.map((r) => (
                  <Table.Tr key={r.def.id}>
                    <Table.Td fw={700} title={r.def.name}>{r.def.label}</Table.Td>
                    <Table.Td className="num">{r.angle === null || !r.range ? 'dowolny' : `${num(r.angle, 0)}° ${r.range[0] === r.range[1] ? '' : `(${r.range[0]}–${r.range[1]}°)`}`}</Table.Td>
                    <Table.Td className="num">{num(r.distance)} m</Table.Td>
                    {segments.length > 0 && <Table.Td className="num">{wallCell(sources.find((s) => s.def.id === r.def.id)!, segments)}</Table.Td>}
                    <Table.Td className="num">{r.def.kind === 'sub' ? '–' : `${num(r.delayMs, 1)} ms`}</Table.Td>
                    <Table.Td className="num">{r.def.kind === 'sub' ? '–' : `${num(r.trimDb, 1)} dB`}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Text size="xs" c="dimmed" mt={4}>
              Odległość liczona od uszu.{segments.length > 0 && ' Ściana: prostopadle do najbliższej; najedź na głośnik na planie, aby zobaczyć dwie.'} Opóźnienie i poziom to wartości startowe do amplitunera przy głośnikach o tej samej skuteczności.
            </Text>
            </Collapse>
          </div>
          <Button variant="default" onClick={p.resetSpeakers}>Przywróć ustawienie zalecane</Button>
        </>
      )}
    </Stack>
  )
}

const wallCell = (s: Source, segments: Segment[]) => {
  if (isBlocked(s.pos, segments)) return 'za ścianą'
  const d = wallDistances(s.pos, segments)[0]
  return d ? `${num(d.distance)} m` : '–'
}

function WallNotes({ warnings }: { warnings: Warning[] }) {
  const p = useProject()
  const behind = find(warnings, 'behind-wall')
  const near = find(warnings, 'near-wall')
  const listener = find(warnings, 'listener-near-wall')
  return (
    <Stack gap="xs">
      {behind && (
        <Alert color="red" icon={<IconAlertTriangle />} p="xs">
          <Text size="sm">Za ścianą: {behind.speakers.join(', ')}.</Text>
          <Button size="compact-sm" variant="light" color="red" mt={6} onClick={p.fitSpeakers}>Dosuń do ścian</Button>
        </Alert>
      )}
      {(near || listener) && (
        <Alert color="blue" icon={<IconInfoCircle />} p="xs">
          <Text size="sm">
            {near && `Bliżej niż 1 m od ściany: ${near.speakers.join(', ')}. `}
            {listener && `Słuchacz ma do ściany ${num(listener.distance)} m. `}
            W studiach EBU zaleca co najmniej 1 m dla głośników i 1,5 m dla słuchacza. W salonie to wskazówka, nie wymóg.
          </Text>
        </Alert>
      )}
      <Button variant="default" leftSection={<IconWall size={18} />} onClick={() => p.patch({ step: 'walls', measuring: false })}>
        {p.walls.length ? 'Zmień ściany' : 'Zaznacz ściany'}
      </Button>
    </Stack>
  )
}

const anchorName = (a: Anchor) => ('speaker' in a ? a.speaker : a.wall ? 'ściana' : 'punkt')

function Measures() {
  const p = useProject()
  const points = speakerPoints(p)
  const scale = pxPerM(p)
  const rows = p.measures.flatMap((m) => {
    const r = resolveMeasure(m, points)
    return r && scale ? [{ m, cm: Math.round(lengthM(r, scale) * 100) }] : []
  })
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Title order={5}>Miarki</Title>
        <Switch size="xs" labelPosition="left" label="Pokaż na planie" checked={p.showMeasures}
          onChange={(e) => p.patch({ showMeasures: e.currentTarget.checked, ...(e.currentTarget.checked ? {} : { measuring: false }) })} />
      </Group>
      <Button
        variant={p.measuring ? 'filled' : 'default'} leftSection={<IconRuler2 size={18} />}
        onClick={() => p.patch({ measuring: !p.measuring, showMeasures: true })}
      >{p.measuring ? 'Zakończ mierzenie' : 'Dodaj miarkę'}</Button>
      {rows.length === 0 && <Text size="xs" c="dimmed">Zmierz np. odległość głośnika od ściany. Miarka chwyta środek głośnika i podąża za nim, a przy zaznaczonych ścianach chwyta też ścianę i narożnik.</Text>}
      {rows.map(({ m, cm }) => (
        <Group key={m.id} justify="space-between" wrap="nowrap"
          onMouseEnter={() => p.patch({ hoverMeasure: m.id })} onMouseLeave={() => p.patch({ hoverMeasure: null })}>
          <Text size="sm"><b>{m.id}.</b> {anchorName(m.a)} – {anchorName(m.b)}: <span className="num">{cm} cm</span></Text>
          <ActionIcon variant="subtle" color="red" aria-label={`Usuń miarkę ${m.id}`} onClick={() => p.removeMeasure(m.id)}><IconTrash size={16} /></ActionIcon>
        </Group>
      ))}
    </Stack>
  )
}

function Notes({ warnings }: { warnings: Warning[] }) {
  const p = useProject()
  const offTv = find(warnings, 'off-tv')
  const low = find(warnings, 'low-ceiling')
  const wide = find(warnings, 'tops-off-axis')
  return (
    <Stack gap="xs">
      {offTv && (
        <Alert color="orange" icon={<IconAlertTriangle />} p="xs">
          <Text size="sm">Układ jest odwrócony od telewizora o {num(offTv.deg, 0)}°.</Text>
          <Button size="compact-sm" variant="light" color="orange" mt={6} onClick={p.alignToTv}>Skieruj na telewizor</Button>
        </Alert>
      )}
      {low && (
        <Alert color="orange" icon={<IconAlertTriangle />} p="xs">
          <Text size="sm">Sufit jest nisko. Dolby zaleca głośniki sufitowe co najmniej {num(low.minCeiling, 1)} m nad podłogą, czyli dwa razy wyżej niż uszy.</Text>
        </Alert>
      )}
      {find(warnings, 'tops-misaligned') && (
        <Alert color="blue" icon={<IconInfoCircle />} p="xs">
          <Text size="sm">Na kartach Dolby głośniki sufitowe stoją w jednej linii z przednimi L i R. Tu odbiegają o ponad 30 cm.</Text>
        </Alert>
      )}
      {wide && (
        <Alert color="blue" icon={<IconInfoCircle />} p="xs">
          <Text size="sm">{wide.speakers.join(', ')}: słuchacz jest ponad 45° od osi głośnika skierowanego w dół. Wybierz modele z regulowanym przetwornikiem i skieruj je na kanapę.</Text>
        </Alert>
      )}
    </Stack>
  )
}

const find = <C extends Warning['code']>(ws: Warning[], code: C) => ws.find((w): w is Extract<Warning, { code: C }> => w.code === code)
