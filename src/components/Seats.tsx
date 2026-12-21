import { ActionIcon, Button, Collapse, Group, Switch, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { MODE_NAME, playing, type Layout } from '../acoustics/layouts'
import { SHIFT_NOTICE_MS, type Level, type Part, type PartId, type Quality, type Source } from '../acoustics/model'
import { LEVEL_NAME, levelNames, NAME_LENGTH, PART_NAME, PARTS, ratingOf, reason } from '../acoustics/seats'
import type { Segment } from '../acoustics/walls'
import { seatResults, type SeatResult } from '../analysis'
import { MAX_PEOPLE, useProject } from '../store'
import { Section } from './Section'
import { useLevelColors } from './useLevelColors'

/** Cztery słupki jak zasięg: tyle zapalonych, ile wynosi poziom, w kolorze tego poziomu z mapy. */
export function LevelMeter({ level, size = 'sm', label }: { level: Level | null; size?: 'sm' | 'lg'; label?: string }) {
  const colors = useLevelColors()
  return <span className="meter" data-size={size} role="img" aria-label={level ? label ?? LEVEL_NAME[level] : 'Bez oceny'}>
    {([1, 2, 3, 4] as const).map((k) => (
      <span key={k} className="meter-bar" data-on={level !== null && k <= level ? '' : undefined}
        style={level !== null && k <= level ? { background: colors[level] } : undefined} />
    ))}
  </span>
}

const partValue = (id: PartId, part: Part) =>
  `${part.value.toLocaleString('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${id === 'dialog' || id === 'stage' ? '°' : ' dB'}`

export const PartRows = ({ q }: { q: Quality }) => (
  <div className="parts">
    {PARTS.map((id) => {
      const part = q.parts[id]
      return part && (
        <div key={id} className="part">
          <LevelMeter level={part.level} label={levelNames(id === 'stage')[part.level]} />
          <Text size="xs" className="part-name">{PART_NAME[id]}</Text>
          <Text size="xs" className="part-value">{part.level === 1 ? 'Bliski głośnik' : levelNames(id === 'stage')[part.level]} <span className="num dim">{partValue(id, part)}</span></Text>
        </div>
      )
    })}
  </div>
)

/** Oceny głównego miejsca i dodanych osób, od najsłabszej. */
export function Seats({ layout, sources, segments }: { layout: Layout; sources: Source[]; segments: Segment[] }) {
  const p = useProject()
  const [open, setOpen] = useState<number | null>(null)
  const rows = useMemo(
    () => { const on = playing(layout, sources, p.mode); return seatResults(p, on.layout, on.sources, segments) },
    [layout, sources, segments, p.mode, p.calibrated, p.people, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm, p.tv],
  )
  const main = rows.find((r) => r.id === 0)
  const others = rows.filter((r) => r.id !== 0)
  const stereo = p.mode === 'stereo'
  const system = layout.name.split(' – ')[0]
  const toggle = (id: number) => setOpen(open === id ? null : id)

  return (
    <Section
      title="Jak słychać"
      aside={p.people.length > 0 && (
        <Switch size="xs" labelPosition="left" label="Osoby na planie" checked={p.showPeople}
          onChange={(e) => p.patch({ showPeople: e.currentTarget.checked })} />
      )}
    >
      {main && <MainSeat seat={main} scale={stereo ? MODE_NAME.stereo : `${MODE_NAME.film}, na skali ${system}`} open={open === 0} onToggle={() => toggle(0)} />}
      {others.length > 0 && (
        <div className="seat-list">
          {others.map((s) => <SeatRow key={s.id} seat={s} open={open === s.id} onToggle={() => toggle(s.id)} />)}
        </div>
      )}
      <Button
        variant="default" fullWidth mt="sm" leftSection={<IconUserPlus size={17} />} disabled={p.people.length >= MAX_PEOPLE}
        onClick={() => { p.addPerson(); p.patch({ showPeople: true }) }}
      >Dodaj osobę</Button>
      <Text size="xs" c="dimmed" mt={6}>
        {p.people.length > 0 ? 'Przeciągnij osobę na planie tam, gdzie siedzi. ' : 'Dodaj domowników, aby sprawdzić ich miejsca. '}
        Liczymy tylko geometrię, bez basu i odbić.{' '}
        {stereo
          ? 'Pokazujemy, gdzie słychać wokal, a nie czy muzyka brzmi dobrze. Z boku nadal posłuchasz z przyjemnością, tylko scena się przesunie. Unikaj miejsc, w których dominuje bliski głośnik.'
          : `Ocena dotyczy filmów i gier. „Bardzo dobrze” znaczy: tak dobrze, jak potrafi ${system}, a nie tak samo jak w większym systemie.`}
      </Text>
    </Section>
  )
}

function MainSeat({ seat, scale, open, onToggle }: { seat: SeatResult; scale: string; open: boolean; onToggle: () => void }) {
  const { q, hint, blocked } = seat
  return (
    <div className="seat-hero">
      <div className="seat-hero-top">
        <LevelMeter level={blocked ? null : q.level} size="lg" label={ratingOf(q)} />
        <div>
          <div className="seat-hero-name">Główne miejsce · {scale}</div>
          <div className="seat-hero-level">{blocked ? 'Za ścianą' : ratingOf(q)}</div>
        </div>
      </div>
      <Text size="sm">{blocked ? 'To miejsce jest za ścianą, więc go nie oceniamy.' : reason(q)}</Text>
      {hint && <Text size="sm" className="hint-text">{hint}</Text>}
      {!blocked && <Details q={q} open={open} onToggle={onToggle} />}
    </div>
  )
}

function SeatRow({ seat, open, onToggle }: { seat: SeatResult; open: boolean; onToggle: () => void }) {
  const p = useProject()
  const { id, name, q, hint, blocked } = seat
  return (
    <div className="seat" data-open={open || undefined}>
      <div className="seat-head">
        <UnstyledButton className="seat-toggle" onClick={onToggle} aria-expanded={open}>
          <LevelMeter level={blocked ? null : q.level} label={ratingOf(q)} />
          <span className="seat-name">{name}</span>
          <span className="seat-level">{blocked ? 'za ścianą' : ratingOf(q)}</span>
          <IconChevronDown size={16} className="chevron" data-open={open || undefined} />
        </UnstyledButton>
      </div>
      {!blocked && q.level < 4 && <Text size="sm" className="seat-reason">{reason(q)}</Text>}
      {hint && <Text size="sm" className="hint-text">{hint}</Text>}
      <Collapse expanded={open}>
        <div className="seat-more">
          <Group gap="xs" align="end" wrap="nowrap">
            <TextInput
              size="xs" style={{ flex: 1 }} label="Imię" maxLength={NAME_LENGTH} placeholder={`Osoba ${id}`}
              value={p.people.find((o) => o.id === id)?.name ?? ''} onChange={(e) => p.updatePerson(id, { name: e.currentTarget.value })}
            />
            <ActionIcon variant="subtle" color="red" size="lg" aria-label={`Usuń: ${name}`} onClick={() => p.removePerson(id)}><IconTrash size={17} /></ActionIcon>
          </Group>
          {!blocked && <PartRows q={q} />}
          {!blocked && q.level < 4 && q.frontDelayMs >= SHIFT_NOTICE_MS && (
            <Text size="xs" c="dimmed">Część dźwięków z przodu słychać z bliższego głośnika.</Text>
          )}
        </div>
      </Collapse>
    </div>
  )
}

function Details({ q, open, onToggle }: { q: Quality; open: boolean; onToggle: () => void }) {
  return (
    <>
      <UnstyledButton className="more-link" onClick={onToggle} aria-expanded={open}>
        {open ? 'Ukryj szczegóły' : 'Szczegóły oceny'}
        <IconChevronDown size={14} className="chevron" data-open={open || undefined} />
      </UnstyledButton>
      <Collapse expanded={open}>
        <PartRows q={q} />
        {q.level < 4 && q.frontDelayMs >= SHIFT_NOTICE_MS && (
          <Text size="xs" c="dimmed" mt={4}>Część dźwięków z przodu słychać z bliższego głośnika.</Text>
        )}
      </Collapse>
    </>
  )
}
