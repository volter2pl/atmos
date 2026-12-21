import { coverageOf } from '../acoustics/coverage'
import { getLayout } from '../acoustics/layouts'
import { LEVEL_COLORS } from '../heatmap'
import { useProject } from '../store'

/** Kolory ocen wybranego systemu; zależą od jego kategorii. */
export const useLevelColors = () =>
  useProject((s) => {
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    return LEVEL_COLORS[layout ? coverageOf(layout).category : 'immersive']
  })
