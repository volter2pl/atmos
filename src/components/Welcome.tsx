import { Alert, Button, Group, NumberInput } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { IconFileUpload, IconPencil } from '@tabler/icons-react'
import { useRef, useState } from 'react'
import { LEVEL_COLORS } from '../heatmap'
import { importPlan } from '../planImport'
import { ProjectFileError, readProjectFile } from '../projectFile'
import { useProject } from '../store'

/** Pierwszy ekran: co to robi i gdzie upuścić plan. */
export function Welcome() {
  const setPlan = useProject((s) => s.setPlan)
  const openProject = useProject((s) => s.openProject)
  const startBlank = useProject((s) => s.startBlank)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [multi, setMulti] = useState<{ file: File; pages: number } | null>(null)
  const [page, setPage] = useState(1)
  const openRef = useRef<() => void>(null)

  const load = async (file: File, pageNo?: number) => {
    setBusy(true)
    setError(null)
    try {
      if (/\.json$/i.test(file.name)) return openProject(await readProjectFile(file))
      const plan = await importPlan(file, pageNo)
      if (plan.pages > 1 && pageNo === undefined) setMulti({ file, pages: plan.pages })
      else setPlan(plan, file.name)
    } catch (e) {
      console.error(e)
      setError(e instanceof ProjectFileError ? e.message : 'Nie udało się otworzyć tego pliku. Sprawdź, czy nie jest uszkodzony lub zabezpieczony hasłem.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="welcome">
      <div className="welcome-copy">
        <h1 className="welcome-title">Rozstaw głośniki Atmos, zanim zaczniesz wiercić w suficie.</h1>
        <p className="welcome-lead">
          Wczytaj plan salonu i wskaż telewizor oraz kanapę. Program rozstawi głośniki według kątów Dolby i pokaże, gdzie będzie dobrze słychać.
        </p>
        <ol className="welcome-steps">
          <li>Wczytaj rzut i zaznacz jeden znany wymiar albo narysuj pokój od zera.</li>
          <li>Wskaż telewizor i miejsce, z którego oglądasz.</li>
          <li>Przesuwaj głośniki i patrz, jak zmienia się mapa odsłuchu.</li>
        </ol>

        <Dropzone
          className="drop"
          openRef={openRef}
          onDrop={(f) => void load(f[0])}
          onReject={() => setError('Obsługiwane są pliki PDF, PNG, JPG i WEBP oraz projekty .atmos.json.')}
          accept={{ 'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'application/json': ['.json'] }}
          multiple={false}
          loading={busy}
          activateOnClick={false}
        >
          <div className="drop-inner">
            <IconFileUpload size={30} stroke={1.5} className="drop-icon" />
            <div className="drop-text">
              <strong>Upuść tu plan albo zapisany projekt</strong>
              <span>PDF, PNG, JPG, WEBP lub .atmos.json</span>
            </div>
            <Button size="md" onClick={() => openRef.current?.()} style={{ pointerEvents: 'all' }}>Wybierz plik</Button>
          </div>
        </Dropzone>

        <div className="no-plan">
          <div className="drop-text">
            <strong>Nie masz rzutu?</strong>
            <span>Narysuj ściany na pustym arkuszu. Z rzutem będzie szybciej i dokładniej.</span>
          </div>
          <Button variant="default" leftSection={<IconPencil size={17} />} disabled={busy} onClick={startBlank}>Zacznij bez rzutu</Button>
        </div>

        {multi && (
          <Group align="end" mt="md">
            <NumberInput label={`Strona z planem (1–${multi.pages})`} min={1} max={multi.pages} value={page} onChange={(v) => setPage(Number(v) || 1)} />
            <Button onClick={() => void load(multi.file, page)} loading={busy}>Otwórz stronę</Button>
          </Group>
        )}
        {error && <Alert color="red" title="Nie udało się otworzyć pliku" mt="md">{error}</Alert>}
        <p className="welcome-note">Bez konta i bez instalacji. Plik nie opuszcza tej przeglądarki, a projekt zapisuje się sam.</p>
      </div>
      <div className="welcome-art" aria-hidden="true"><RoomArt /></div>
    </main>
  )
}

/** Szkic tego, co powstanie: salon z góry, mapa odsłuchu i głośniki 5.1.4. */
function RoomArt() {
  const bed = [
    { x: 200, y: 66, r: 0 }, { x: 128, y: 86, r: -28 }, { x: 272, y: 86, r: 28 }, { x: 96, y: 300, r: 60 }, { x: 304, y: 300, r: -60 },
  ]
  const tops = [{ x: 150, y: 150 }, { x: 250, y: 150 }, { x: 150, y: 318 }, { x: 250, y: 318 }]
  return (
    <svg viewBox="0 0 400 400" className="room-art">
      <defs>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="#c9d3e0" strokeWidth=".6" />
        </pattern>
        <filter id="soft"><feGaussianBlur stdDeviation="3.5" /></filter>
      </defs>
      <rect x="0" y="0" width="400" height="400" fill="url(#grid)" />
      <rect x="40" y="36" width="320" height="330" fill="#fff" />
      <g className="art-map" filter="url(#soft)" style={{ mixBlendMode: 'multiply' }}>
        <path d="M200 80C290 80 330 150 330 230S300 340 200 345 70 310 70 230 110 80 200 80Z" fill={LEVEL_COLORS.immersive[1]} />
        <path d="M200 120C270 120 300 180 300 240S270 330 200 332 100 300 100 240 130 120 200 120Z" fill={LEVEL_COLORS.immersive[2]} />
        <path d="M200 160C250 165 268 205 266 250S245 322 200 324 136 295 134 250 150 158 200 160Z" fill={LEVEL_COLORS.immersive[3]} />
        <path d="M200 200C226 206 236 236 234 262S222 318 200 318 168 290 166 262 176 196 200 200Z" fill={LEVEL_COLORS.immersive[4]} />
      </g>
      <path d="M40 36H360V170M360 222V366H40V36" fill="none" stroke="#13233d" strokeWidth="7" strokeLinejoin="miter" />
      <path d="M360 170a52 52 0 0 1-52 52" fill="none" stroke="#13233d" strokeWidth="1.2" />
      <rect x="140" y="44" width="120" height="16" fill="none" stroke="#13233d" strokeWidth="1.2" />
      <rect x="160" y="47" width="80" height="4" rx="1" fill="#13233d" />
      <rect x="118" y="252" width="164" height="52" rx="6" fill="none" stroke="#13233d" strokeWidth="1.4" />
      <rect x="170" y="176" width="60" height="36" rx="3" fill="none" stroke="#13233d" strokeWidth="1.2" />
      {bed.map((b, i) => <line key={`l${i}`} x1="200" y1="270" x2={b.x} y2={b.y} stroke="#13233d" strokeOpacity=".35" strokeDasharray="4 4" />)}
      {tops.map((t, i) => (
        <g key={`t${i}`}>
          <rect x={t.x - 11} y={t.y - 11} width="22" height="22" rx="3" fill="#fff" stroke="#13233d" strokeDasharray="3 2.5" />
          <circle cx={t.x} cy={t.y} r="7" fill="none" stroke="#13233d" />
        </g>
      ))}
      {bed.map((b, i) => <rect key={`b${i}`} x={b.x - 11} y={b.y - 11} width="22" height="22" rx="3.5" fill="#13233d" transform={`rotate(${b.r} ${b.x} ${b.y})`} />)}
      <circle cx="96" cy="96" r="12" fill="#fff" stroke="#13233d" strokeWidth="2.5" transform="translate(-30 -40)" />
      <g className="art-you">
        <line x1="200" y1="262" x2="200" y2="240" stroke="#c2410c" strokeWidth="2.5" />
        <path d="M200 234l-5 8h10z" fill="#c2410c" />
        <circle cx="200" cy="272" r="9" fill="#fff" stroke="#c2410c" strokeWidth="3" />
        <circle cx="200" cy="272" r="3" fill="#c2410c" />
      </g>
      <circle cx="158" cy="276" r="8" fill={LEVEL_COLORS.immersive[3]} stroke="#c2410c" strokeWidth="2" />
      <circle cx="242" cy="276" r="8" fill={LEVEL_COLORS.immersive[3]} stroke="#c2410c" strokeWidth="2" />
    </svg>
  )
}
