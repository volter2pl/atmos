import { ActionIcon, Button, Tooltip } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconArrowBackUp, IconArrowForwardUp, IconCheck, IconDownload, IconHelpCircle, IconRestore, IconSparkles } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { redo, revertToFile, undo, useHistory } from '../history'
import { downloadProject } from '../projectFile'
import { differsFromFile, useProject } from '../store'
import { AiModal } from './AiModal'
import { HelpModal } from './HelpModal'
import { STEP_INFO, useSteps } from './steps'

export function TopBar() {
  const hasPlan = useProject((s) => s.plan !== null)
  const [help, { open, close }] = useDisclosure(false)
  const [ai, aiModal] = useDisclosure(false)
  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        <span className="brand-name">Atmos Planer</span>
      </div>
      <Stepper />
      <div className="topbar-actions">
        {hasPlan && <ProjectActions />}
        <Tooltip label="Zaplanuj z AI: ChatGPT albo agent w terminalu">
          <ActionIcon variant="subtle" color="gray" size="lg" className="on-dark" aria-label="Zaplanuj z AI" onClick={aiModal.open}>
            <IconSparkles size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Jak to liczymy">
          <ActionIcon variant="subtle" color="gray" size="lg" className="on-dark" aria-label="Jak to liczymy" onClick={open}>
            <IconHelpCircle size={20} />
          </ActionIcon>
        </Tooltip>
      </div>
      <AiModal opened={ai} onClose={aiModal.close} />
      <HelpModal opened={help} onClose={close} />
    </header>
  )
}

function Stepper() {
  const { step, steps, index, ready, done, go } = useSteps()
  const nav = useRef<HTMLElement>(null)
  // Na wąskim ekranie pasek się przewija: bieżący krok ma być widoczny.
  useEffect(() => {
    const el = nav.current
    const current = el?.querySelector<HTMLElement>('[aria-current="step"]')
    if (el && current && el.scrollWidth > el.clientWidth) el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2
  }, [step])
  return (
    <nav className="stepper" aria-label="Kroki projektu" ref={nav}>
      <ol>
        {steps.map((id, i) => {
          const state = id === step ? 'current' : done[id] ? 'done' : i < index ? 'skipped' : 'todo'
          return (
            <li key={id} data-state={state}>
              <button type="button" className="step" disabled={!ready[id]} aria-current={id === step ? 'step' : undefined} onClick={() => go(id)}>
                <span className="step-dot">{state === 'done' ? <IconCheck size={13} stroke={3} /> : i + 1}</span>
                <span className="step-label">{STEP_INFO[id].label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function ProjectActions() {
  const canUndo = useHistory((h) => h.past.length > 0)
  const canRedo = useHistory((h) => h.future.length > 0)
  const dirty = useProject(differsFromFile)
  const [exporting, setExporting] = useState(false)
  const [failed, setFailed] = useState(false)
  const exportProject = async () => {
    setExporting(true)
    setFailed(false)
    try {
      await downloadProject(useProject.getState())
      useProject.getState().markExported()
    } catch (e) {
      console.error(e)
      setFailed(true)
    } finally {
      setExporting(false)
    }
  }
  return (
    <>
      <Tooltip label="Cofnij (Ctrl+Z)">
        <ActionIcon variant="subtle" color="gray" size="lg" className="on-dark" aria-label="Cofnij" disabled={!canUndo} onClick={undo}>
          <IconArrowBackUp size={20} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Ponów (Ctrl+Shift+Z)">
        <ActionIcon variant="subtle" color="gray" size="lg" className="on-dark" aria-label="Ponów" disabled={!canRedo} onClick={redo}>
          <IconArrowForwardUp size={20} />
        </ActionIcon>
      </Tooltip>
      {dirty && (
        <Tooltip label="Odrzuć zmiany od ostatniego wczytania lub eksportu pliku. Można to cofnąć." multiline w={240}>
          <ActionIcon variant="subtle" color="gray" size="lg" className="on-dark" aria-label="Przywróć z pliku" onClick={revertToFile}>
            <IconRestore size={20} />
          </ActionIcon>
        </Tooltip>
      )}
      <Tooltip label={failed ? 'Nie udało się wyeksportować projektu. Spróbuj ponownie.' : 'Zapisz plan, układ i ustawienia do pliku'} opened={failed || undefined} color={failed ? 'red' : undefined}>
        <Button
          size="sm" variant="white" color="dark" className="export" leftSection={<IconDownload size={16} />}
          loading={exporting} onClick={() => void exportProject()}
        >Eksportuj</Button>
      </Tooltip>
    </>
  )
}

/** Znak: miejsce odsłuchu i fale, wokół głośniki. */
const Logo = () => (
  <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#2370cd" />
    <path d="M10.5 19.5a5.5 5.5 0 0 1 11 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    <path d="M7.5 19.5a8.5 8.5 0 0 1 17 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
    <circle cx="16" cy="20" r="2.2" fill="#fff" />
    <g fill="#a9cff8"><circle cx="9" cy="10" r="1.6" /><circle cx="16" cy="7.5" r="1.6" /><circle cx="23" cy="10" r="1.6" /></g>
  </svg>
)
