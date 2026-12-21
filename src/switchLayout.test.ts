import { beforeEach, describe, expect, it } from 'vitest'
import { getLayout, LAYOUTS } from './acoustics/layouts'
import { withoutTrace } from './history'
import { recommendedPlacements, useProject } from './store'

const S = useProject.getState
const HYBRID = '5.1.4-hybrid-rear-enabled'
const lateral = (id: string) => { const p = S().placements[id]; return p.kind === 'top' ? p.lateral : NaN }

beforeEach(() => {
  S().restart()
  S().startBlank()
  const [x, y] = [S().plan!.width / 2, S().plan!.height / 2]
  const m = S().plan!.width / 20
  S().setView({ x, y: y - 3 * m }, { x, y })
  S().switchLayout('5.1.4')
})

describe('zmiana systemu', () => {
  it('pierwszy wybór daje ustawienie zalecane, a bez ręcznych zmian każde przełączenie też', () => {
    for (const l of [...LAYOUTS, ...LAYOUTS]) {
      S().switchLayout(l.id)
      expect(S().placements, l.id).toEqual(recommendedPlacements(S()))
      expect(Object.keys(S().placements).sort()).toEqual(l.speakers.map((s) => s.id).sort())
    }
  })

  it('zostawia wspólne głośniki na miejscu, a nieobecne wracają tam, gdzie stały', () => {
    S().moveSpeaker('L', 2.4, -1.05)
    S().moveSpeaker('Ls', -0.9, -2)
    S().moveSpeaker('TRL', -1.2, -0.9)
    S().moveSpeaker('SW', 1, 1)
    const before = S().placements
    S().switchLayout('5.1.2')
    for (const id of ['C', 'L', 'R', 'Ls', 'Rs', 'SW']) expect(S().placements[id]).toEqual(before[id])
    S().switchLayout('2.1')
    S().switchLayout(HYBRID)
    expect(S().placements.TFL).toEqual(before.TFL)
    S().switchLayout('5.1.4')
    expect(S().placements).toEqual(before)
  })

  it('surround z innym zakresem: nieruszony bierze wzorzec nowego systemu, przesunięty staje na granicy zakresu', () => {
    const az = (id: string) => { const p = S().placements[id]; return p.kind === 'bed' ? Math.abs(p.azimuth) : NaN }
    S().switchLayout('5.1.2')
    S().switchLayout('7.1.2')
    expect([az('Ls'), az('Rs'), az('SBL')]).toEqual([100, 100, 145])
    S().switchLayout('5.1.2')
    expect(az('Ls')).toBe(115)
    S().moveSpeaker('Ls', -1, -2.4)
    const distance = () => { const p = S().placements.Ls; return p.kind === 'bed' ? p.distance : NaN }
    const before = distance()
    S().switchLayout('7.1.2')
    expect(az('Ls')).toBeCloseTo(110)
    expect(distance()).toBeLessThanOrEqual(before)
    expect(az('SBL')).toBe(145)
  })

  it('zmiana zrobiona w innym systemie wygrywa ze starszą', () => {
    S().moveSpeaker('L', 2.4, -1.05)
    S().switchLayout('2.1')
    S().moveSpeaker('L', 2.8, -1.4)
    const l = S().placements.L
    S().switchLayout('5.1.4')
    expect(S().placements.L).toEqual(l)
  })

  it('nowe sufitowe stają w linii tych, które zostały, a bez nich idą za przesuniętymi L/R', () => {
    S().switchLayout(HYBRID)
    S().moveSpeaker('TFL', 1.4, -0.8)
    S().switchLayout('5.1.4')
    expect([lateral('TRL'), lateral('TRR')]).toEqual([expect.closeTo(-0.8), expect.closeTo(0.8)])
    S().resetSpeakers()
    S().moveSpeaker('L', 2, -1)
    S().switchLayout('5.1.2')
    expect(lateral('TML')).toBeCloseTo(-1, 1)
  })

  it('moduły Atmos Enabled: wysokość i miejsce przy głośniku przetrwają, także gdy głośnik się przesunął', () => {
    S().switchLayout(HYBRID)
    S().setEnabledIntegrated(false)
    S().moveSpeaker('SDL', -1, -2.3)
    S().setModuleHeight(1.3)
    const offset = () => {
      const [m, host] = [S().placements.SDL, S().placements.Ls]
      if (m.kind !== 'reflected' || host.kind !== 'bed') throw new Error()
      const a = (host.azimuth * Math.PI) / 180
      return [m.fwd - host.distance * Math.cos(a), m.right - host.distance * Math.sin(a), m.up]
    }
    const before = offset()
    S().switchLayout('5.1.2')
    S().moveSpeaker('Ls', -1, -2.4)
    S().switchLayout('5.1.4-enabled')
    offset().forEach((v, i) => expect(v).toBeCloseTo(before[i], 6))
    expect(S().placements.FDL).toMatchObject({ up: expect.closeTo(0.1) })
  })

  it('przywrócenie zalecanego zapomina odłożone głośniki, a podgląd wariantu nie zostawia śladu', () => {
    S().moveSpeaker('TRL', -1.2, -0.9)
    withoutTrace(() => S().switchLayout('2.1'))
    expect(S()).toMatchObject({ layoutId: '5.1.4', parked: {} })
    S().switchLayout('2.1')
    S().resetSpeakers()
    S().switchLayout('5.1.4')
    expect(S().placements).toEqual(recommendedPlacements(S()))
    expect(getLayout(S().layoutId!)!.id).toBe('5.1.4')
  })
})
