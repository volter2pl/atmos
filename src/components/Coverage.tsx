import { Text } from '@mantine/core'
import { AREA_NAME, AREAS, coverageOf, GRADE_NAME, rp22Text, type Grade } from '../acoustics/coverage'
import type { Layout } from '../acoustics/layouts'
import { Section } from './Section'

const code = (layout: Layout) => layout.name.split(' – ')[0]

const Pips = ({ grade }: { grade: Grade }) => (
  <span className="pips" role="img" aria-label={GRADE_NAME[grade]}>
    {[1, 2].map((k) => <span key={k} className="pip" data-on={k <= grade || undefined} />)}
  </span>
)

/** Zasięg systemu na kafelku wyboru: widać go w chwili przełączania. */
export function CoverageStrip({ layout }: { layout: Layout }) {
  const { areas } = coverageOf(layout)
  return (
    <span className="cover-strip">
      {AREAS.map((id) => <span key={id} className="cover-item" data-none={!areas[id].grade || undefined}>{AREA_NAME[id]} <Pips grade={areas[id].grade} /></span>)}
    </span>
  )
}

/** Co daje sam system, niezależnie od ustawienia: druga skala obok „Jak słychać”. */
export function CoverageSection({ layout }: { layout: Layout }) {
  const c = coverageOf(layout)
  return (
    <Section title={`Co daje system ${code(layout)}`}>
      <div className="cover">
        {AREAS.map((id) => (
          <div key={id} className="cover-row">
            <Pips grade={c.areas[id].grade} />
            <Text size="sm"><b>{AREA_NAME[id]}.</b> {c.areas[id].text}</Text>
          </div>
        ))}
      </div>
      <Text size="xs" c="dimmed" mt={8}>{rp22Text(c)} Tego nie zmieni przesuwanie głośników, tylko inny system.</Text>
    </Section>
  )
}
