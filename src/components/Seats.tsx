import { ActionIcon, Badge, Button, Collapse, Group, Stack, Switch, Text, TextInput, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { planToLocal } from '../acoustics/geometry'
import type { Layout } from '../acoustics/layouts'
import { createEvaluator, SHIFT_NOTICE_MS, type Level, type Part, type PartId, type Quality, type Source } from '../acoustics/model'
import { LEVEL_NAME, NAME_LENGTH, PART_NAME, PARTS, personName, reason, suggestion } from '../acoustics/seats'
import { isBlocked, type Segment } from '../acoustics/walls'
import { LEVEL_COLOR, LEVEL_INK } from '../heatmap'
import { MAX_PEOPLE, pxPerM, systemHeading, tvLocal, useProject } from '../store'

export const LevelBadge = ({ level }: { level: Level }) => (
  <Badge variant="filled" tt="none" style={{ background: LEVEL_COLOR[level], color: LEVEL_INK[level], flex: 'none' }}>{LEVEL_NAME[level]}</Badge>
)

const partValue = (id: PartId, part: Part) =>
  `${part.value.toLocaleString('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${id === 'dialog' ? '°' : ' dB'}`

export const PartRows = ({ q }: { q: Quality }) => (
  <>
    {PARTS.map((id) => {
      const part = q.parts[id]
      return part && (
        <Group key={id} justify="space-between" wrap="nowrap" gap="xs" align="baseline">
          <Text size="xs">{PART_NAME[id]}</Text>
          <Text size="xs" ta="right">{part.level === 1 ? 'Bliski głośnik' : LEVEL_NAME[part.level]} <span className="num">({partValue(id, part)})</span></Text>
        </Group>
      )
    })}
  </>
)

/** Oceny głównego miejsca i dodanych osób, od najsłabszej. */
export function Seats({ layout, sources, segments }: { layout: Layout; sources: Source[]; segments: Segment[] }) {
  const p = useProject()
  const [open, setOpen] = useState<number | null>(null)
  const scale = pxPerM(p)
  const heading = systemHeading(p)
  const tv = useMemo(() => tvLocal(p), [p.tv, p.listener, p.heading, p.rotation, p.ruler, p.rulerCm])
  const rows = useMemo(() => {
    if (!p.listener || !scale) return []
    const evaluate = createEvaluator(layout, sources, p.calibrated, tv)
    const seats = [
      { id: 0, name: 'Główne miejsce', at: { fwd: 0, right: 0 } },
      ...p.people.map((o) => ({ id: o.id, name: personName(o), at: planToLocal(o.at, p.listener!, heading, scale) })),
    ]
    return seats.map((s) => {
      const blocked = isBlocked(s.at, segments)
      return {
        ...s, blocked, q: evaluate(s.at.fwd, s.at.right),
        hint: blocked ? null : suggestion({ layout, sources, calibrated: p.calibrated, tv, segments }, s.at.fwd, s.at.right),
      }
    }).sort((a, b) => Number(a.blocked) - Number(b.blocked) || a.q.level - b.q.level)
  }, [layout, sources, segments, p.calibrated, p.people, p.listener, heading, scale, tv])

  return (
    <Stack gap="xs">
      <Group justify="space-between" wrap="nowrap">
        <Title order={5}>Jak słychać na miejscach</Title>
        {p.people.length > 0 && (
          <Switch size="xs" labelPosition="left" label="Pokaż na planie" checked={p.showPeople}
            onChange={(e) => p.patch({ showPeople: e.currentTarget.checked })} />
        )}
      </Group>
      {rows.map(({ id, name, q, hint, blocked }) => (
        <div key={id} className="seat">
          <Group justify="space-between" wrap="nowrap" gap="xs">
            <UnstyledButton onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id} style={{ flex: 1, minWidth: 0 }}>
              <Group gap={6} wrap="nowrap">
                <IconChevronDown size={16} style={{ flex: 'none', transform: open === id ? 'rotate(180deg)' : undefined }} />
                <Text size="sm" fw={600} truncate>{name}</Text>
              </Group>
            </UnstyledButton>
            {!blocked && <LevelBadge level={q.level} />}
            {id > 0 && <ActionIcon variant="subtle" color="red" aria-label={`Usuń: ${name}`} onClick={() => p.removePerson(id)}><IconTrash size={16} /></ActionIcon>}
          </Group>
          <Text size="sm">{blocked ? 'To miejsce jest za ścianą, więc go nie oceniamy.' : reason(q)}</Text>
          {hint && <Text size="sm" fw={600}>{hint}</Text>}
          <Collapse expanded={open === id}>
            <Stack gap={4} mt={6}>
              {id > 0 && (
                <TextInput
                  size="xs" label="Imię (opcjonalnie)" description="Zapisuje się też w eksportowanym projekcie" maxLength={NAME_LENGTH} placeholder={`Osoba ${id}`}
                  value={p.people.find((o) => o.id === id)?.name ?? ''} onChange={(e) => p.updatePerson(id, { name: e.currentTarget.value })}
                />
              )}
              {!blocked && <PartRows q={q} />}
              {!blocked && q.level < 4 && q.frontDelayMs >= SHIFT_NOTICE_MS && (
                <Text size="xs" c="dimmed">Część dźwięków z przodu słychać z bliższego głośnika.</Text>
              )}
            </Stack>
          </Collapse>
        </div>
      ))}
      <Button variant="default" leftSection={<IconUserPlus size={18} />} disabled={p.people.length >= MAX_PEOPLE} onClick={() => { p.addPerson(); p.patch({ showPeople: true }) }}>Dodaj osobę</Button>
      <Text size="xs" c="dimmed">
        {p.people.length > 0 ? 'Przeciągnij osobę na planie tam, gdzie siedzi. ' : 'Dodaj domowników, aby sprawdzić ich miejsca. '}
        Liczymy tylko geometrię, bez basu i odbić.
      </Text>
    </Stack>
  )
}
