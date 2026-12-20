import type { QualityGrid } from './acoustics/model'

/** Skala sekwencyjna w jednym odcieniu: jasny = słabo, ciemny = dobrze. */
const RAMP = ['#f1f7fe', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd']
export const RAMP_CSS = `linear-gradient(90deg, ${RAMP.join(', ')})`
const RGB = RAMP.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))

function color(t: number) {
  const v = Math.min(0.9999, Math.max(0, t)) * (RGB.length - 1)
  const i = Math.floor(v)
  return RGB[i].map((c, k) => c + (RGB[i + 1][k] - c) * (v - i))
}

/** Siatka -> mały raster; przeglądarka wygładza go przy skalowaniu. */
export function paintGrid(g: QualityGrid, mode: 'heat' | 'area'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = g.cols
  canvas.height = g.rows
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(g.cols, g.rows)
  for (let k = 0; k < g.inside.length; k++) {
    if (!g.inside[k]) continue
    const [r, gr, b] = mode === 'heat' ? color(g.score[k]) : RGB[3]
    const alpha = mode === 'heat' ? 1 : g.margin[k] > 0 ? 0.6 : 0
    img.data.set([r, gr, b, alpha * 255], k * 4)
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}
