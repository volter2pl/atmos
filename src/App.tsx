import { PlanCanvas } from './components/PlanCanvas'
import { Sidebar } from './components/Sidebar'
import { ImportPlan } from './components/ImportPlan'
import { useProject } from './store'

export function App() {
  const hasPlan = useProject((s) => s.plan !== null)
  return (
    <div className="app">
      <aside className="side"><Sidebar /></aside>
      <main className="stage">{hasPlan ? <PlanCanvas /> : <ImportPlan />}</main>
    </div>
  )
}
