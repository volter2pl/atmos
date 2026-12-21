import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { redo, revertToFile, undo, useHistory } from './history'
import { differsFromFile, initial, useProject, type Project } from './store'

const project = (): Project => ({ ...initial, plan: { blob: new Blob(), width: 100, height: 100, pages: 1 }, step: 'height', ceiling: 2.5 })

describe('historia zmian', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useProject.getState().openProject(project())
  })
  afterEach(() => vi.useRealTimers())

  it('cofa i ponawia, łącząc szybkie zmiany w jeden krok', () => {
    const { patch } = useProject.getState()
    patch({ ceiling: 2.7 })
    patch({ ceiling: 2.8 })
    vi.advanceTimersByTime(1000)
    patch({ ear: 1.1 })
    expect(useHistory.getState().past).toHaveLength(2)
    undo()
    expect(useProject.getState()).toMatchObject({ ceiling: 2.8, ear: 1.2 })
    undo()
    expect(useProject.getState().ceiling).toBe(2.5)
    redo()
    expect(useProject.getState().ceiling).toBe(2.8)
  })

  it('nowa zmiana po cofnięciu kasuje ponawianie, a krok kreatora nie jest zmianą', () => {
    const { patch } = useProject.getState()
    patch({ step: 'scale' })
    expect(useHistory.getState().past).toHaveLength(0)
    patch({ ceiling: 3 })
    undo()
    patch({ ceiling: 3.1 })
    expect(useHistory.getState().future).toHaveLength(0)
  })

  it('przywraca stan z pliku', () => {
    useProject.getState().patch({ ceiling: 3, step: 'scale' })
    expect(differsFromFile(useProject.getState())).toBe(true)
    revertToFile()
    expect(useProject.getState()).toMatchObject({ ceiling: 2.5, step: 'height' })
    expect(differsFromFile(useProject.getState())).toBe(false)
    undo()
    expect(useProject.getState().ceiling).toBe(3)
  })

  it('obrót widoku nie jest krokiem historii ani zmianą względem pliku', () => {
    const s = useProject.getState()
    s.rotateView(1)
    vi.advanceTimersByTime(1000)
    expect(useHistory.getState().past).toHaveLength(0)
    expect(differsFromFile(useProject.getState())).toBe(false)
    s.patch({ ceiling: 2.9 })
    vi.advanceTimersByTime(1000)
    undo()
    expect(useProject.getState()).toMatchObject({ ceiling: 2.5, viewRotation: 1 })
    useProject.getState().patch({ ceiling: 3 })
    revertToFile()
    expect(useProject.getState()).toMatchObject({ ceiling: 2.5, viewRotation: 1 })
    s.rotateView(-2)
    expect(useProject.getState().viewRotation).toBe(3)
  })
})
