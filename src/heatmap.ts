import type { Level, QualityGrid } from './acoustics/model'

/** Skala sekwencyjna w jednym odcieniu: jasny = słabo, ciemny = dobrze. */
export const LEVEL_COLOR: Record<Level, string> = { 1: '#e3effc', 2: '#a9cff8', 3: '#6aabf1', 4: '#2370cd' }
/** Kolor napisu czytelny na tle poziomu */
export const LEVEL_INK: Record<Level, string> = { 1: '#1a1a19', 2: '#1a1a19', 3: '#1a1a19', 4: '#fff' }
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const RGB = { 1: rgb(LEVEL_COLOR[1]), 2: rgb(LEVEL_COLOR[2]), 3: rgb(LEVEL_COLOR[3]), 4: rgb(LEVEL_COLOR[4]) }

/** Siatka -> mały raster; przeglądarka wygładza tylko krawędzie poziomów. */
export function paintGrid(g: QualityGrid, mode: 'heat' | 'area'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = g.cols
  canvas.height = g.rows
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(g.cols, g.rows)
  for (let k = 0; k < g.inside.length; k++) {
    if (!g.inside[k]) continue
    const [r, gr, b] = RGB[mode === 'heat' ? (g.level[k] as Level) : 3]
    const alpha = mode === 'heat' ? 1 : g.margin[k] > 0 ? 0.6 : 0
    img.data.set([r, gr, b, alpha * 255], k * 4)
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}
