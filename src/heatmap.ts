import type { Category } from './acoustics/coverage'
import type { Level, QualityGrid } from './acoustics/model'

/**
 * Skala sekwencyjna w jednym odcieniu: jasny = słabo, ciemny = dobrze. Odcień zależy od kategorii systemu, bo ocena
 * mówi, jak dobrze gra TEN system: „bardzo dobrze” w 2.1 to nie to samo co w 5.1.4. Najciemniejsze stopnie trzech skal
 * sprawdzono pod kątem daltonizmu (ΔE ≥ 8 dla protanopii i deuteranopii); kategorię nazywa też legenda, nie tylko kolor.
 */
export const LEVEL_COLORS: Record<Category, Record<Level, string>> = {
  front: { 1: '#f5e6f3', 2: '#e0b4da', 3: '#c07fb7', 4: '#8f4a86' },
  surround: { 1: '#def3e8', 2: '#a4dcc0', 3: '#5cb98c', 4: '#1f8a5b' },
  immersive: { 1: '#e3effc', 2: '#a9cff8', 3: '#6aabf1', 4: '#2370cd' },
}
/** Kolor napisu czytelny na tle poziomu */
export const LEVEL_INK: Record<Level, string> = { 1: '#1a1a19', 2: '#1a1a19', 3: '#1a1a19', 4: '#fff' }
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

/** Siatka -> mały raster; przeglądarka wygładza tylko krawędzie poziomów. */
export function paintGrid(g: QualityGrid, colors: Record<Level, string>): HTMLCanvasElement {
  const palette = { 1: rgb(colors[1]), 2: rgb(colors[2]), 3: rgb(colors[3]), 4: rgb(colors[4]) }
  const canvas = document.createElement('canvas')
  canvas.width = g.cols
  canvas.height = g.rows
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(g.cols, g.rows)
  for (let k = 0; k < g.inside.length; k++) {
    if (!g.inside[k]) continue
    const [r, gr, b] = palette[g.level[k] as Level]
    img.data.set([r, gr, b, 255], k * 4)
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}
