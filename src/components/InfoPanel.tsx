import { Text } from '@mantine/core'
import type { ReactNode } from 'react'
import { getLayout, LAYOUTS } from '../acoustics/layouts'
import { wallLength } from '../acoustics/walls'
import { roomArea } from '../analysis'
import { pxPerM, useProject, type Step } from '../store'
import { DesignResults } from './DesignPanel'
import { Section } from './Section'

const m = (v: number, d = 2) => `${v.toLocaleString('pl', { minimumFractionDigits: d, maximumFractionDigits: d })} m`

/** Prawy panel: w kroku głośników wyniki, wcześniej zbierane dane pokoju i krótkie „dlaczego”. */
export function InfoPanel() {
  const step = useProject((s) => s.step)
  return (
    <div className="panel-inner">
      <div className="panel-scroll">
        <div className="panel-body">{step === 'design' ? <><RoomArea /><DesignResults /></> : <RoomFacts />}</div>
      </div>
    </div>
  )
}

const bedRange = (id: string, layoutId = LAYOUTS[0].id) => {
  const d = getLayout(layoutId)?.speakers.find((s) => s.id === id)
  return d?.kind === 'bed' ? `${d.azimuth.min}–${d.azimuth.max}°` : ''
}

const WHY: Partial<Record<Step, string>> = {
  scale: 'Wybierz najdłuższy wymiar opisany na planie, np. długość ściany. Krótki odcinek, jak szerokość drzwi, łatwo zaznaczyć o kilka procent za krótko.',
  tv: `Oś zestawu jest prostopadła do ściany z telewizorem, więc głośniki stoją symetrycznie względem ścian. Ściany pokoju muszą być na planie pionowe i poziome. Od niej liczymy kąty Dolby: przednie głośniki ${bedRange('L')}, surroundy ${bedRange('Ls')}, a w 7.1 boczne ${bedRange('Ls', '7.1.2')} i tylne ${bedRange('SBL', '7.1.2')}. Jeśli telewizor nie wisi na wprost kanapy, uwzględni to ocena dialogów.`,
  walls: 'Ściany pozwalają dosunąć głośniki do pokoju, ostrzec przed głośnikiem za ścianą i przyciąć mapę. Nie zmieniają oceny dźwięku. Wysokość sufitu wyznacza miejsce głośników sufitowych: Dolby zaleca, żeby wisiały co najmniej dwa razy wyżej niż uszy.',
}

const m2 = (v: number) => `${v.toLocaleString('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`

/** Krok głośników: powierzchnia, jeśli ściany zamykają pokój. */
function RoomArea() {
  const area = useProject(roomArea)
  return area !== null && <dl className="facts room-area"><Fact label="Powierzchnia pokoju">{m2(area)}</Fact></dl>
}

function RoomFacts() {
  const p = useProject()
  const scale = pxPerM(p)
  const dist = p.tv && p.listener && scale ? Math.hypot(p.tv.x - p.listener.x, p.tv.y - p.listener.y) / scale : null
  const walls = p.walls.filter((w) => w.points.length > 1)
  const wallsM = scale ? walls.reduce((sum, w) => sum + wallLength(w), 0) / scale : 0
  const area = roomArea(p)
  const layout = p.layoutId ? getLayout(p.layoutId) : undefined
  return (
    <Section title="Twój pokój">
      <dl className="facts">
        <Fact label="Rzut" current={p.step === 'import'}>{p.plan?.blank ? 'bez rzutu' : p.fileName || null}</Fact>
        <Fact label="Skala" current={p.step === 'scale'}>{p.plan?.blank ? 'kratka 1 m' : scale && p.rulerCm ? `wzorzec ${p.rulerCm.toLocaleString('pl')} cm` : null}</Fact>
        <Fact label="Ściany" current={p.step === 'walls'}>{walls.length ? `${walls.length} ${walls.length === 1 ? 'linia' : walls.length < 5 ? 'linie' : 'linii'}, ${m(wallsM, 1)}` : null}</Fact>
        {area !== null && <Fact label="Powierzchnia" current={p.step === 'walls'}>{m2(area)}</Fact>}
        <Fact label="Sufit" current={p.step === 'walls'}>{m(p.ceiling)}</Fact>
        <Fact label="Uszy" current={p.step === 'walls'}>{m(p.ear)}</Fact>
        <Fact label="Do telewizora" current={p.step === 'tv'}>{dist ? m(dist) : null}</Fact>
        <Fact label="Układ">{layout?.name.split(' – ')[0] ?? null}</Fact>
      </dl>
      {WHY[p.step] && (
        <aside className="why">
          <Text size="sm" fw={600}>Dlaczego to ważne</Text>
          <Text size="sm">{WHY[p.step]}</Text>
        </aside>
      )}
    </Section>
  )
}

const Fact = ({ label, current, children }: { label: string; current?: boolean; children: ReactNode }) => (
  <div className="fact" data-current={current || undefined} data-empty={children === null || undefined}>
    <dt>{label}</dt>
    <dd className="num">{children ?? '—'}</dd>
  </div>
)
