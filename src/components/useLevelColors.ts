import { coverageOf } from '../acoustics/coverage'
import { getLayout, playing } from '../acoustics/layouts'
import { LEVEL_COLORS } from '../heatmap'
import { useProject } from '../store'

/** Kolory ocen wybranego systemu; zależą od kategorii tego, co gra: muzyka stereo to zawsze „tylko przód”. */
export const useLevelColors = () =>
  useProject((s) => {
    const layout = s.layoutId ? getLayout(s.layoutId) : undefined
    return LEVEL_COLORS[layout ? coverageOf(playing(layout, [], s.mode).layout).category : 'immersive']
  })
