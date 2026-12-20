import { Alert, Button, Center, Group, NumberInput, Stack, Text } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { IconFileUpload } from '@tabler/icons-react'
import { useState } from 'react'
import { importPlan } from '../planImport'
import { ProjectFileError, readProjectFile } from '../projectFile'
import { useProject } from '../store'

export function ImportPlan() {
  const setPlan = useProject((s) => s.setPlan)
  const openProject = useProject((s) => s.openProject)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [multi, setMulti] = useState<{ file: File; pages: number } | null>(null)
  const [page, setPage] = useState(1)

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
    <Center h="100%" p="xl">
      <Stack w="100%" maw={560}>
        <Dropzone
          onDrop={(f) => void load(f[0])}
          onReject={() => setError('Obsługiwane są pliki PDF, PNG, JPG i WEBP oraz projekty .atmos.json.')}
          accept={{ 'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'application/json': ['.json'] }}
          multiple={false}
          loading={busy}
          p={48}
        >
          <Stack align="center" gap="xs" style={{ pointerEvents: 'none' }}>
            <IconFileUpload size={48} stroke={1.4} />
            <Text size="lg" fw={600}>Upuść tu plan pomieszczenia lub zapisany projekt</Text>
            <Text c="dimmed" ta="center">albo kliknij i wybierz plik PDF, obraz lub projekt .atmos.json. Plik nie opuszcza tej przeglądarki.</Text>
          </Stack>
        </Dropzone>
        {multi && (
          <Group align="end">
            <NumberInput label={`Strona z planem (1–${multi.pages})`} min={1} max={multi.pages} value={page} onChange={(v) => setPage(Number(v) || 1)} />
            <Button onClick={() => void load(multi.file, page)} loading={busy}>Otwórz stronę</Button>
          </Group>
        )}
        {error && <Alert color="red" title="Błąd importu">{error}</Alert>}
      </Stack>
    </Center>
  )
}
