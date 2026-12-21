import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Dłuższy bok rastra planu – kompromis między ostrością przy powiększeniu a pamięcią. */
const TARGET_PX = 4000
const assets = `${import.meta.env.BASE_URL}pdfjs/`

export interface ImportedPlan {
  blob: Blob
  width: number
  height: number
  pages: number
  /** Pusty arkusz bez rzutu (blankPlan.ts) */
  blank?: boolean
}

export async function importPlan(file: File, page = 1): Promise<ImportedPlan> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  return isPdf ? importPdf(file, page) : importImage(file)
}

async function importPdf(file: File, pageNo: number): Promise<ImportedPlan> {
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
  })
  try {
    const doc = await task.promise
    const page = await doc.getPage(pageNo)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: TARGET_PX / Math.max(base.width, base.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, viewport, background: '#ffffff' }).promise
    return { blob: await toBlob(canvas), width: canvas.width, height: canvas.height, pages: doc.numPages }
  } finally {
    await task.destroy()
  }
}

async function importImage(file: File): Promise<ImportedPlan> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, TARGET_PX / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return { blob: await toBlob(canvas), width: canvas.width, height: canvas.height, pages: 1 }
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Nie udało się zapisać obrazu planu'))), 'image/png'),
  )
