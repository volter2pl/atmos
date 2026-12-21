import { SegmentedControl } from '@mantine/core'
import { useEffect, useState } from 'react'
import { ConfigPanel } from './components/ConfigPanel'
import { InfoPanel } from './components/InfoPanel'
import { PlanCanvas } from './components/PlanCanvas'
import { AiResult } from './components/AiResult'
import { TopBar } from './components/TopBar'
import { Welcome } from './components/Welcome'
import { bindUndoKeys } from './history'
import { useProject } from './store'

/**
 * Układ: u góry kroki projektu, po lewej ustawienia bieżącego kroku, w środku plan, po prawej wyniki.
 * Na wąskim ekranie panele boczne są pod planem i przełącza się je zakładkami.
 */
export function App() {
  const hasPlan = useProject((s) => s.plan !== null)
  const design = useProject((s) => s.step === 'design')
  const [tab, setTab] = useState<'config' | 'info'>('config')
  useEffect(bindUndoKeys, [])

  return (
    <div className="app" data-welcome={!hasPlan || undefined} data-tab={tab}>
      <TopBar />
      {hasPlan ? (
        <>
          <aside className="panel panel-config" aria-label="Ustawienia"><ConfigPanel /></aside>
          <main className="stage"><PlanCanvas /></main>
          <aside className="panel panel-info" aria-label={design ? 'Wyniki' : 'Twój pokój'}><InfoPanel /></aside>
          <div className="mobile-tabs">
            <SegmentedControl
              fullWidth value={tab} onChange={(v) => setTab(v as 'config' | 'info')}
              data={[{ value: 'config', label: 'Ustawienia' }, { value: 'info', label: design ? 'Wyniki' : 'Twój pokój' }]}
            />
          </div>
        </>
      ) : <Welcome />}
      <AiResult />
    </div>
  )
}
