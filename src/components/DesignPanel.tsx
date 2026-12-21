import { ActionIcon, Button, Collapse, Group, NumberInput, SegmentedControl, Stack, Switch, Table, Text, UnstyledButton } from '@mantine/core'
import {
  IconAlertTriangle, IconChevronDown, IconInfoCircle, IconRestore, IconRotate2, IconRotateClockwise2, IconRuler2, IconTrash,
} from '@tabler/icons-react'
import { useMemo, useState, type ReactNode } from 'react'
import { getLayout, hasKind, LAYOUTS, MODE_NAME, MODES, playing, type Layout, type Mode } from '../acoustics/layouts'
import { ENABLED } from '../acoustics/reflection'
import { computeGrid, headingError, speakerReadouts, type Source } from '../acoustics/model'
import { isBlocked, wallDistances, type Segment } from '../acoustics/walls'
import { roomAxis } from '../acoustics/geometry'
import { designWarnings, type Warning } from '../analysis'
import { lengthM, resolveMeasure, type Anchor } from '../measures'
import { bySize, hasCenter } from '../acoustics/coverage'
import { CoverageSection, CoverageStrip } from './Coverage'
import { Seats } from './Seats'
import { Section } from './Section'
import { pxPerM, sourcesOf, speakerPoints, systemHeading, useProject, visibleFrom, wallSegments } from '../store'

const num = (v: number, d = 2) =>
  (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('pl', { minimumFractionDigits: d, maximumFractionDigits: d })


// ---------------------------------------------------------------- lewy panel: ustawienia

/** Od najmniejszego systemu, żeby kolejne kafelki pokazywały, co się zyskuje. */
const TILES = [...LAYOUTS].sort(bySize)

export function DesignConfig() {
  const p = useProject()
  const skewed = p.tv && p.listener && headingError(systemHeading(p), roomAxis(p.tv, p.listener)) > 0.5
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  return (
    <Stack gap={28}>
      <Section title="System">
        <div className="layouts" role="radiogroup" aria-label="System głośników">
          {TILES.map((l) => <LayoutTile key={l.id} layout={l} selected={l.id === p.layoutId} onSelect={() => p.switchLayout(l.id)} />)}
        </div>
      </Section>
      {layout && (
        <>
          <Section title="Czego słuchasz">
            <SegmentedControl
              fullWidth aria-label="Czego słuchasz" value={p.mode} onChange={(v) => p.patch({ mode: v as Mode })}
              data={MODES.map((m) => ({ value: m, label: MODE_NAME[m] }))}
            />
            <Text size="xs" c="dimmed" mt={6}>
              {p.mode === 'stereo'
                ? 'Grają tylko L, R i subwoofer, jak w trybie Stereo amplitunera. Oceniamy scenę między głośnikami, nie ekran.'
                : `${hasCenter(layout) ? 'Grają wszystkie głośniki. ' : ''}Ocena sprawdza też, czy głos słychać przy ekranie.`}
            </Text>
          </Section>
          <Section title="Ustawienie">
            <Stack gap="md">
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <div>
                  <Text size="sm" fw={500}>Obróć zestaw</Text>
                  <Text size="xs" c="dimmed">z telewizorem</Text>
                </div>
                <Group gap={6} wrap="nowrap">
                  <Button variant="default" size="xs" leftSection={<IconRotate2 size={16} />} aria-label="Obróć zestaw z telewizorem o −90°" onClick={() => p.rotateSystem(-2, true)}>−90°</Button>
                  <Button variant="default" size="xs" leftSection={<IconRotateClockwise2 size={16} />} aria-label="Obróć zestaw z telewizorem o +90°" onClick={() => p.rotateSystem(2, true)}>+90°</Button>
                </Group>
              </Group>
              {skewed && (
                <Stack gap={6}>
                  <Text size="xs" c="dimmed">Oś zestawu nie jest prostopadła do ściany z telewizorem, więc głośniki nie stoją symetrycznie względem ścian.</Text>
                  <Button variant="light" size="xs" className="align-start" onClick={p.alignToRoom}>Wyrównaj oś do ścian</Button>
                </Stack>
              )}
              <Switch label="Symetria lewa–prawa" description="Głośniki sufitowe trzymają też wspólną linię wzdłuż osi telewizora" checked={p.symmetric} onChange={(e) => p.patch({ symmetric: e.currentTarget.checked })} />
              <Switch
                label="Przyciągaj do wzorca" aria-label="Przyciągaj do wzorca" checked={p.angleSnap}
                description="Przy przeciąganiu: kąt w pobliżu ±2°, sufitowe także do linii L/R. Wyłącz, aby ustawić dokładniej; granice kąta nadal obowiązują."
                onChange={(e) => p.patch({ angleSnap: e.currentTarget.checked })}
              />
              <Text size="xs" c="dimmed">Linia wzorcowa wskazuje punkt startowy. Zacieniowany obszar obejmuje dopuszczalne odstępstwa kąta.</Text>
              {hasKind(layout, 'top') && <Text size="xs" c="dimmed">Sufitowe: pas dotyczy kąta w widoku z boku. Druga linia biegnie od przedniego L/R; przecięcie to pozycja wzorcowa. Dolby nie podaje tu liczbowej tolerancji odejścia w bok.</Text>}
              <Switch
                label="Telewizor razem z zestawem" description="Przeciąganie miejsca odsłuchu przesuwa też telewizor"
                checked={p.tvFollows} onChange={(e) => p.patch({ tvFollows: e.currentTarget.checked })}
              />
              <Switch
                label="Amplituner skalibrowany"
                description={`Opóźnienia i poziomy wyrównane w punkcie odsłuchu${p.mode === 'stereo' ? '. Tryby Direct i Pure Direct mogą wyłączać korekcję; sprawdź w instrukcji amplitunera.' : ''}`}
                checked={p.calibrated} onChange={(e) => p.patch({ calibrated: e.currentTarget.checked })}
              />
              <Switch
                label="Przesuwaj meble" disabled={!p.furniture.length} checked={p.movingFurniture}
                description={p.furniture.length ? 'Głośniki są wtedy zablokowane. Kształt mebla zmienisz w kroku Pokój.' : 'Meble dodasz w kroku Pokój.'}
                onChange={(e) => p.patch({ movingFurniture: e.currentTarget.checked, measuring: false, hoverFurniture: null })}
              />
              <Button variant="subtle" color="gray" leftSection={<IconRestore size={16} />} onClick={p.resetSpeakers} className="align-start">
                Przywróć ustawienie zalecane
              </Button>
            </Stack>
          </Section>
          {hasKind(layout, 'reflected') && <EnabledHeight />}
          <Measures />
        </>
      )}
    </Stack>
  )
}

function LayoutTile({ layout, selected, onSelect }: { layout: Layout; selected: boolean; onSelect: () => void }) {
  const [code, kind] = layout.name.split(' – ')
  return (
    <UnstyledButton className="layout-tile" role="radio" aria-checked={selected} data-selected={selected || undefined} onClick={onSelect}>
      <LayoutGlyph layout={layout} />
      <span className="layout-text">
        <span className="layout-code">{code}</span>
        <span className="layout-kind">{kind}</span>
        <CoverageStrip layout={layout} />
      </span>
    </UnstyledButton>
  )
}

/** Miniatura układu z góry: słuchacz w środku, głośniki ustawione według kątów idealnych Dolby. */
function LayoutGlyph({ layout }: { layout: Layout }) {
  const cx = 24, cy = 27, r = 17
  const at = (deg: number, rad = r) => ({ x: cx + rad * Math.sin((deg * Math.PI) / 180), y: cy - rad * Math.cos((deg * Math.PI) / 180) })
  const bed = Object.fromEntries(layout.speakers.flatMap((s) => (s.kind === 'bed' ? [[s.id, at(s.side * s.azimuth.ideal)]] : [])))
  return (
    <svg className="layout-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} className="g-ring" />
      {layout.speakers.map((s) => {
        if (s.kind === 'bed') return <rect key={s.id} x={bed[s.id].x - 3.5} y={bed[s.id].y - 3.5} width={7} height={7} rx={1.4} className="g-bed" />
        if (s.kind === 'top') {
          const fwd = 9 * Math.cos((s.elevation.ideal * Math.PI) / 180)
          return <circle key={s.id} cx={cx + s.side * 7.5} cy={cy - fwd} r={3.4} className="g-top" />
        }
        if (s.kind === 'reflected') {
          const h = bed[s.host]
          return <path key={s.id} d={`M${h.x} ${h.y - 9}l-3.2 4h6.4z`} className="g-up" />
        }
        return null
      })}
      <circle cx={cx} cy={cy} r={2.6} className="g-you" />
    </svg>
  )
}

/** Wysokość przetworników Atmos Enabled; Dolby: na wysokości uszu albo trochę wyżej, nie wyżej niż połowa ściany. */
function EnabledHeight() {
  const p = useProject()
  const mods = Object.values(p.placements).flatMap((x) => (x.kind === 'reflected' ? [x.up + p.ear] : []))
  if (!mods.length) return null
  const same = mods.every((m) => Math.abs(m - mods[0]) < 0.005)
  return (
    <Section title="Atmos Enabled">
      <Stack gap="md">
        <Switch
          label="Wbudowane w głośniki" checked={p.enabledIntegrated} onChange={(e) => p.setEnabledIntegrated(e.currentTarget.checked)}
          description={p.enabledIntegrated
            ? 'Przetwornik w górnej ściance głośnika. Wyłącz, jeśli masz osobne moduły nakładane.'
            : `Moduły nakładane: postaw na głośniku albo obok, najdalej ${num(ENABLED.hostMax, 1)} m od niego.`}
        />
        <NumberInput
          label="Wysokość przetwornika nad podłogą" suffix=" m" decimalSeparator="," decimalScale={2} step={0.05} min={0.3} max={p.ceiling - 0.3}
          description={`Dolby: na wysokości uszu (${num(p.ear)} m) albo trochę wyżej, najwyżej ${num(ENABLED.maxWallFraction * p.ceiling)} m (połowa ściany).${same ? '' : ' Głośniki stoją teraz na różnych wysokościach.'}`}
          value={Math.round(mods[0] * 100) / 100}
          onChange={(v) => typeof v === 'number' && v >= 0.3 && v <= p.ceiling - 0.3 && p.setModuleHeight(v)}
        />
        <Text size="xs" c="dimmed">
          Krzyżyk na planie to punkt odbicia od sufitu dla głównego miejsca. Sufit musi tam być płaski i twardy, bez paneli akustycznych.
          {!p.enabledIntegrated && ' Moduł przeciągasz za pierścień; blisko środka głośnika sam na niego wskakuje.'}
        </Text>
      </Stack>
    </Section>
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
    <Section
      title="Miarki"
      aside={rows.length > 0 && (
        <Switch size="xs" labelPosition="left" label="Na planie" checked={p.showMeasures}
          onChange={(e) => p.patch({ showMeasures: e.currentTarget.checked, ...(e.currentTarget.checked ? {} : { measuring: false }) })} />
      )}
    >
      <Stack gap="xs">
        {rows.length === 0 && (
          <Text size="xs" c="dimmed">Zmierz np. odległość głośnika od ściany. Miarka chwyta środek głośnika i podąża za nim, a przy zaznaczonych ścianach chwyta też ścianę i narożnik.</Text>
        )}
        {rows.length > 0 && (
          <div className="rows">
            {rows.map(({ m, cm }) => (
              <Group key={m.id} className="row" justify="space-between" wrap="nowrap"
                onMouseEnter={() => p.patch({ hoverMeasure: m.id })} onMouseLeave={() => p.patch({ hoverMeasure: null })}>
                <Text size="sm"><span className="row-key">{m.id}</span>{anchorName(m.a)} – {anchorName(m.b)}</Text>
                <Group gap={4} wrap="nowrap">
                  <Text size="sm" fw={600} className="num">{cm} cm</Text>
                  <ActionIcon variant="subtle" color="gray" aria-label={`Usuń miarkę ${m.id}`} onClick={() => p.removeMeasure(m.id)}><IconTrash size={16} /></ActionIcon>
                </Group>
              </Group>
            ))}
          </div>
        )}
        <Button
          variant={p.measuring ? 'filled' : 'default'} color={p.measuring ? 'violet' : undefined} leftSection={<IconRuler2 size={17} />}
          onClick={() => p.patch({ measuring: !p.measuring, showMeasures: true, movingFurniture: false })}
        >{p.measuring ? 'Zakończ mierzenie' : 'Dodaj miarkę'}</Button>
      </Stack>
    </Section>
  )
}

// ---------------------------------------------------------------- prawy panel: wyniki

export function DesignResults() {
  const p = useProject()
  const [receiverOpen, setReceiverOpen] = useState(false)
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  const sources = useMemo(() => sourcesOf(p), [p.layoutId, p.placements, p.ceiling, p.ear])
  const segments = useMemo(() => wallSegments(p), [p.walls, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const result = useMemo(() => {
    if (!layout || !sources.length) return null
    const readouts = speakerReadouts(sources)
    const on = playing(layout, sources, p.mode)
    return {
      grid: computeGrid(on.layout, on.sources, p.calibrated, visibleFrom(segments)),
      readouts,
      warnings: designWarnings(p, sources, segments, readouts),
    }
  }, [layout, sources, p.mode, p.calibrated, segments, p.tv, p.listener, p.heading, p.rotation, p.ceiling, p.ear, p.placements, p.people])

  if (!layout || !result) {
    return (
      <div className="empty">
        <Text fw={600}>Wybierz system głośników</Text>
        <Text size="sm" c="dimmed">Po lewej wybierz układ. Tu zobaczysz, jak słychać na każdym miejscu i co poprawić.</Text>
      </div>
    )
  }

  return (
    <Stack gap={28}>
      <Seats layout={layout} sources={sources} segments={segments} />
      {p.mode === 'film' && <CoverageSection layout={layout} />}

      <Section title={p.mode === 'stereo' ? 'Najdokładniejsza scena' : 'Najdokładniejszy obraz dźwięku'}>
        {result.grid.validWidth > 0 ? (
          <>
            <div className="figure">
              <span className="figure-value num">{num(result.grid.validWidth, 1)} × {num(result.grid.validDepth, 1)} m</span>
              <span className="figure-unit num">{num(result.grid.validArea, 1)} m²</span>
            </div>
            <Text size="sm" c="dimmed">{p.mode === 'stereo' ? 'Szerokość i głębokość obszaru w obwódce na planie. Tu wokal i instrumenty słychać najbliżej miejsc, w których umieszczono je w nagraniu. Dalej od osi wokal stopniowo przesuwa się do bliższego głośnika.' : `Szerokość i głębokość obszaru w obwódce na planie. Tu kierunki dźwięków są najbliższe zamierzonym. ${hasCenter(layout) ? 'Poza nim nadal słychać dźwięk przestrzenny.' : 'Bez głośnika centralnego to wąski pas na osi. Symulowany dźwięk przestrzenny też działa głównie tutaj.'}`}</Text>
          </>
        ) : (
          <Text size="sm">{find(result.warnings, 'center-off-axis')
            ? 'Główne miejsce nie spełnia kryteriów, bo głośnik centralny stoi ponad 10° od osi zestawu. To koszt trzymania dialogów przy ekranie, który nie wisi na wprost.'
            : 'Nawet główne miejsce nie spełnia kryteriów. Wyrównaj odległości głośników albo skalibruj amplituner.'}</Text>
        )}
      </Section>

      <Notes warnings={result.warnings} />

      <section className="section">
        <UnstyledButton className="section-head toggle" onClick={() => setReceiverOpen(!receiverOpen)} aria-expanded={receiverOpen}>
          <h3 className="section-title">Ustawienia amplitunera</h3>
          <IconChevronDown size={18} className="chevron" data-open={receiverOpen || undefined} />
        </UnstyledButton>
        {!receiverOpen && <Text size="sm" c="dimmed">Odległości, opóźnienia i poziomy na start dla każdego głośnika.</Text>}
        <Collapse expanded={receiverOpen}>
          <ReceiverTable layout={layout} readouts={result.readouts} sources={sources} segments={segments} />
        </Collapse>
      </section>
    </Stack>
  )
}

function ReceiverTable({ layout, readouts, sources, segments }: {
  layout: Layout; readouts: ReturnType<typeof speakerReadouts>; sources: Source[]; segments: Segment[]
}) {
  return (
    <>
      <Table fz="xs" verticalSpacing={5} horizontalSpacing={4} className="receiver">
        <Table.Thead>
          <Table.Tr><Table.Th /><Table.Th>Kąt</Table.Th><Table.Th title="Odległość od uszu">Odl.</Table.Th>{segments.length > 0 && <Table.Th>Ściana</Table.Th>}<Table.Th title="Opóźnienie">Opóźn.</Table.Th><Table.Th>Poziom</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {readouts.map((r) => (
            <Table.Tr key={r.def.id}>
              <Table.Td fw={700} title={r.def.name}>{r.def.label}</Table.Td>
              <Table.Td className="num" title={r.reflection ? 'Elewacja punktu odbicia od sufitu' : undefined}>
                {r.reflection && r.angle !== null ? <>{num(r.angle, 0)}°<div className="dim">odbicie</div></>
                  : r.angle === null || !r.range ? 'dowolny'
                  : <>{num(r.angle, 1)}°<div className="dim">wzorzec {r.idealAngle}°</div>{r.range[0] !== r.range[1] ? <div className="dim" title="Zakres obejmuje już dopuszczalne odstępstwa">zakres {r.range[0]}–{r.range[1]}°</div> : r.angle > 0.5 && <div className="dim">Dolby {r.range[0]}°</div>}</>}
                {r.topReference && <div className="dim" title={`Odległość w bok od linii przedniego ${r.topReference.referenceSpeaker}; brak liczbowej tolerancji Dolby`}>linia {r.topReference.referenceSpeaker}: {num(Math.abs(r.topReference.deviation) * 100, 1)} cm</div>}
              </Table.Td>
              <Table.Td className="num" title={r.reflection ? 'Droga głośnik → sufit → uszy' : undefined}>{num(r.distance)} m{r.reflection ? '*' : ''}</Table.Td>
              {segments.length > 0 && <Table.Td className="num">{wallCell(sources.find((s) => s.def.id === r.def.id)!, segments)}</Table.Td>}
              <Table.Td className="num">{r.def.kind === 'sub' ? '–' : `${num(r.delayMs, 1)} ms`}</Table.Td>
              <Table.Td className="num">{r.def.kind === 'sub' ? '–' : `${num(r.trimDb, 1)} dB`}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={6}>
        Pod aktualnym kątem: wzorzec planera i zakres obejmujący dopuszczalne odstępstwa.{hasKind(layout, 'top') && ' Sufitowe: kąt jest mierzony w widoku z boku; „linia L/R” podaje osobno odchylenie boczne od przedniego głośnika. Poprawny kąt nie potwierdza poprawnego rozstawu.'} Odległość liczona od uszu.{hasKind(layout, 'reflected') && ' * Atmos Enabled: droga przez sufit, taką wpisz w amplitunerze (Dolby). Kąt to elewacja punktu odbicia.'}{segments.length > 0 && ' Ściana: prostopadle do najbliższej; najedź na głośnik na planie, aby zobaczyć dwie.'} Opóźnienie i poziom to wartości startowe do amplitunera przy głośnikach o tej samej skuteczności.
      </Text>
      {layout.receiver && (
        <Text size="xs" c="dimmed" mt={6}>
          Rodzaj głośników górnych w amplitunerze: <b>{layout.receiver}</b> (nazwy Denon i Marantz). Po automatycznej kalibracji sprawdź odległość pary odbijającej:
          według Dolby bywa zmierzona błędnie, a wtedy tył rozmija się w czasie z głośnikami w suficie.
        </Text>
      )}
    </>
  )
}

const wallCell = (s: Source, segments: Segment[]) => {
  if (isBlocked(s.pos, segments)) return 'za ścianą'
  const d = wallDistances(s.pos, segments)[0]
  return d ? `${num(d.distance)} m` : '–'
}

type Tone = 'error' | 'warn' | 'info'
function Note({ tone, children, action }: { tone: Tone; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'info' ? IconInfoCircle : IconAlertTriangle
  return (
    <div className="note" data-tone={tone}>
      <Icon size={18} className="note-icon" />
      <div className="note-body">
        <Text size="sm">{children}</Text>
        {action}
      </div>
    </div>
  )
}

function Notes({ warnings }: { warnings: Warning[] }) {
  const p = useProject()
  const offTv = find(warnings, 'off-tv')
  const center = find(warnings, 'center-off-axis')
  const low = find(warnings, 'low-ceiling')
  const wide = find(warnings, 'tops-off-axis')
  const ceiling = find(warnings, 'enabled-ceiling')
  const nearSeat = find(warnings, 'enabled-near-seat')
  const high = find(warnings, 'enabled-too-high')
  const behind = find(warnings, 'behind-wall')
  const near = find(warnings, 'near-wall')
  const listener = find(warnings, 'listener-near-wall')
  const misaligned = find(warnings, 'tops-misaligned')
  const angle = find(warnings, 'stereo-angle')
  const uneven = find(warnings, 'stereo-asymmetry')
  const back = find(warnings, 'back-not-behind')
  const any = angle || uneven || back || offTv || center || low || wide || ceiling || nearSeat || high || behind || near || listener || misaligned
  return (
    <Section title="Uwagi">
      {!any && !p.walls.length && (
        <Note tone="info" action={<Button size="compact-sm" variant="light" mt={6} onClick={() => p.patch({ step: 'walls', measuring: false })}>Zaznacz ściany</Button>}>
          Zaznacz ściany, a program sprawdzi, czy głośniki mieszczą się w pokoju.
        </Note>
      )}
      {!any && p.walls.length > 0 && <Text size="sm" c="dimmed">Brak uwag do tego ustawienia.</Text>}
      <Stack gap="xs">
        {behind && (
          <Note tone="error" action={<Button size="compact-sm" variant="light" color="red" mt={6} onClick={p.fitSpeakers}>Dosuń do ścian</Button>}>
            Za ścianą: {behind.speakers.join(', ')}.
          </Note>
        )}
        {back && (
          <Note tone="warn">
            {back.speakers.join(', ')} nie stoją za miejscem: {back.seats.join(', ')}. Surroundy tylne powinny stać za ostatnim rzędem,
            żeby nikt nie słyszał tyłu z boku (RP22). Odsuń je do tyłu. Jeśli kanapa stoi przy tylnej ścianie, RP22 zaleca układ bez nich, np. 5.1.2.
          </Note>
        )}
        {angle && (
          <Note tone="info">
            L i R stoją pod kątem {num(angle.deg, 0)}° do siebie. Do muzyki normy zalecają 60°, czyli po 30° na stronę. To nadal zakres Dolby. Do filmu lepiej, gdy stoją blisko krawędzi ekranu, więc wybierz, co ważniejsze.
          </Note>
        )}
        {uneven && (
          <Note tone="info">
            L ma do ściany bocznej {num(uneven.left)} m, a R {num(uneven.right)} m. Odbicia są wtedy nierówne i mogą przesuwać scenę. Ocena tego nie liczy.
          </Note>
        )}
        {offTv && (
          <Note
            tone={offTv.deg <= 45 ? 'info' : 'warn'}
            action={offTv.deg > 45 && <Button size="compact-sm" variant="light" color="orange" mt={6} onClick={p.alignToRoom}>Ustaw oś w stronę telewizora</Button>}
          >
            {offTv.deg > 45
              ? `Zestaw jest odwrócony od telewizora o ${num(offTv.deg, 0)}°.`
              : `Telewizor jest ${num(offTv.deg, 0)}° w bok od osi zestawu.${center || !hasCenter(getLayout(p.layoutId!)!) ? '' : ' Jeśli głos słychać obok obrazu, przesuń głośnik centralny przed ekran.'}`}
          </Note>
        )}
        {center && (
          <Note tone="info">
            Głośnik centralny stoi {num(center.deg, 0)}° od osi zestawu, a Dolby podaje 0°. Przed ekranem trzyma dialogi przy obrazie, ale dźwięk przechodzi między L, C i R mniej równo.
          </Note>
        )}
        {high && <Note tone="warn">{high.speakers.join(', ')}: przetwornik wyżej niż połowa ściany ({num(high.maxHeight)} m). Dolby odradza takie ustawienie.</Note>}
        {low && <Note tone="warn">Sufit jest nisko. Dolby zaleca głośniki sufitowe co najmniej {num(low.minCeiling, 1)} m nad podłogą, czyli dwa razy wyżej niż uszy.</Note>}
        {ceiling && (
          <Note tone={ceiling.ceiling < ENABLED.ceilingMin || ceiling.ceiling > ENABLED.ceilingMax ? 'warn' : 'info'}>
            {ceiling.ceiling < ENABLED.ceilingMin ? `Dolby projektuje głośniki Atmos Enabled dla sufitów od ${num(ENABLED.ceilingMin, 1)} m.`
              : ceiling.ceiling > ENABLED.ceilingMax ? `Powyżej ${num(ENABLED.ceilingMax, 1)} m Dolby nie zaleca głośników Atmos Enabled. Rozważ głośniki w suficie.`
              : `Powyżej ${num(ENABLED.ceilingIdeal)} m dźwięk z głośników Atmos Enabled jest bardziej rozmyty (Dolby).`}
          </Note>
        )}
        {nearSeat && (
          <Note tone={nearSeat.distance < ENABLED.listenerMin ? 'warn' : 'info'}>
            {nearSeat.speakers.join(', ')}: {num(nearSeat.distance)} m od miejsca. Dolby zaleca co najmniej {num(ENABLED.listenerMin, 1)} m,
            a najlepiej {num(ENABLED.listenerIdeal, 1)} m, bo z bliska dźwięk prosto z głośnika zagłusza odbicie od sufitu.
          </Note>
        )}
        {misaligned && <Note tone="info">Na kartach Dolby głośniki sufitowe stoją w jednej linii z przednimi L i R. Tu odbiegają o ponad 30 cm. To próg uwagi planera, nie tolerancja Dolby.</Note>}
        {wide && <Note tone="info">{wide.speakers.join(', ')}: słuchacz jest ponad 45° od osi głośnika skierowanego w dół. Wybierz modele z regulowanym przetwornikiem i skieruj je na kanapę.</Note>}
        {(near || listener) && (
          <Note tone="info">
            {near && `Bliżej niż 1 m od ściany: ${near.speakers.join(', ')}. `}
            {listener && `Słuchacz ma do ściany ${num(listener.distance)} m. `}
            W studiach EBU zaleca co najmniej 1 m dla głośników i 1,5 m dla słuchacza. W salonie to wskazówka, nie wymóg.
          </Note>
        )}
      </Stack>
    </Section>
  )
}

const find = <C extends Warning['code']>(ws: Warning[], code: C) => ws.find((w): w is Extract<Warning, { code: C }> => w.code === code)
