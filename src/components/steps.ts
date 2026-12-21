import { pxPerM, stepsOf, useProject, type Step } from '../store'

export interface StepInfo {
  id: Step
  /** Krótka nazwa w pasku kroków */
  label: string
  /** Nagłówek lewego panelu */
  title: string
  /** Jedno zdanie: co zrobić w tym kroku */
  lead: string
}

export const STEP_INFO: Record<Step, StepInfo> = {
  import: { id: 'import', label: 'Rzut', title: 'Rzut pomieszczenia', lead: 'Wczytaj rzut z PDF lub obrazu albo zapisany wcześniej projekt. Możesz też zacząć bez rzutu.' },
  scale: {
    id: 'scale', label: 'Skala', title: 'Skala rzutu',
    lead: 'Zaznacz na rzucie początek i koniec znanego wymiaru, a potem wpisz jego długość. Im dłuższy odcinek, tym dokładniejsza skala.',
  },
  walls: {
    id: 'walls', label: 'Pokój', title: 'Pokój',
    lead: 'Klikaj kolejne narożniki ścian wokół miejsca odsłuchu. Zamiast drugiego kliknięcia możesz wskazać myszą kierunek, wpisać długość w centymetrach i nacisnąć Enter. Gotową ścianę możesz przeciągnąć.',
  },
  tv: {
    id: 'tv', label: 'Telewizor', title: 'Telewizor i miejsce',
    lead: 'Kliknij środek telewizora, a potem miejsce, z którego oglądasz: tam, gdzie masz głowę. Kto opiera ją o oparcie, klika bliżej oparcia niż środka siedziska, bo kąty Dolby liczy się od uszu. Oś zestawu ułoży się równolegle do ścian, nawet gdy kanapa nie stoi na wprost ekranu. Oba punkty możesz potem przeciągnąć.',
  },
  design: {
    id: 'design', label: 'Głośniki', title: 'Głośniki',
    lead: 'Wybierz system i przeciągaj głośniki na planie. Program nie wypuści ich poza kąty Dolby. Wyjątkiem jest centralny: możesz go przesunąć przed telewizor, który nie wisi na wprost.',
  },
}

/** Które kroki są dostępne i które mają już swoje dane. */
export function useSteps() {
  const p = useProject()
  const scale = pxPerM(p)
  const placed = p.tv !== null && p.listener !== null
  const ready: Record<Step, boolean> = {
    import: true,
    scale: p.plan !== null && !p.plan.blank,
    walls: scale !== null,
    tv: scale !== null,
    design: scale !== null && placed,
  }
  const done: Record<Step, boolean> = {
    import: p.plan !== null,
    scale: scale !== null,
    walls: p.walls.length > 0,
    tv: placed,
    design: p.layoutId !== null,
  }
  const steps = stepsOf(p)
  const index = steps.indexOf(p.step)
  const go = (step: Step) => ready[step] && p.patch({ step, measuring: false })
  const prev = index > 0 ? steps[index - 1] : null
  const next = index < steps.length - 1 ? steps[index + 1] : null
  return { step: p.step, steps, index, ready, done, go, prev, next }
}
