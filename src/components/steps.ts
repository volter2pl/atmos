import { pxPerM, STEPS, useProject, type Step } from '../store'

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
  import: { id: 'import', label: 'Plan', title: 'Plan pomieszczenia', lead: 'Wczytaj rzut z PDF lub obrazu albo zapisany wcześniej projekt.' },
  height: { id: 'height', label: 'Pokój', title: 'Wysokość pokoju', lead: 'Od wysokości sufitu zależą kąty głośników sufitowych i odbicia od sufitu.' },
  scale: {
    id: 'scale', label: 'Skala', title: 'Skala planu',
    lead: 'Zaznacz na planie początek i koniec znanego wymiaru, a potem wpisz jego długość. Im dłuższy odcinek, tym dokładniejsza skala.',
  },
  tv: {
    id: 'tv', label: 'Telewizor', title: 'Telewizor i miejsce',
    lead: 'Kliknij środek telewizora, a potem miejsce, z którego oglądasz. Oś zestawu ułoży się równolegle do ścian, nawet gdy kanapa nie stoi na wprost ekranu.',
  },
  walls: {
    id: 'walls', label: 'Ściany', title: 'Ściany',
    lead: 'Klikaj kolejne narożniki ścian wokół miejsca odsłuchu. W przejściach zostaw przerwę. Ten krok możesz pominąć.',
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
    height: p.plan !== null,
    scale: p.plan !== null,
    tv: scale !== null,
    walls: scale !== null && placed,
    design: scale !== null && placed,
  }
  const done: Record<Step, boolean> = {
    import: p.plan !== null,
    height: p.plan !== null && STEPS.indexOf(p.step) > 1,
    scale: scale !== null,
    tv: placed,
    walls: p.walls.length > 0,
    design: p.layoutId !== null,
  }
  const index = STEPS.indexOf(p.step)
  const go = (step: Step) => ready[step] && p.patch({ step, measuring: false })
  const prev = index > 0 ? STEPS[index - 1] : null
  const next = index < STEPS.length - 1 ? STEPS[index + 1] : null
  return { step: p.step, index, ready, done, go, prev, next }
}
