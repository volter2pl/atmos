import { Alert, Button, Center, Group, NumberInput, Stack, Text } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { IconFileUpload } from '@tabler/icons-react'
import { useState } from 'react'
import { importPlan } from '../planImport'
import { useProject } from '../store'

export function ImportPlan() {
  const setPlan = useProject((s) => s.setPlan)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [multi, setMulti] = useState<{ file: File; pages: number } | null>(null)
  const [page, setPage] = useState(1)

  const load = async (file: File, pageNo?: number) => {
    setBusy(true)
    setError(null)
    try {
      const plan = await importPlan(file, pageNo)
      if (plan.pages > 1 && pageNo === undefined) setMulti({ file, pages: plan.pages })
      else setPlan(plan, file.name)
    } catch (e) {
      console.error(e)
      setError('Nie udało się otworzyć tego pliku. Sprawdź, czy nie jest uszkodzony lub zabezpieczony hasłem.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Center h="100%" p="xl">
      <Stack w="100%" maw={560}>
        <Dropzone
          onDrop={(f) => void load(f[0])}
          onReject={() => setError('Obsługiwane są pliki PDF, PNG, JPG i WEBP.')}
          accept={['application/pdf', 'image/png', 'image/jpeg', 'image/webp']}
          multiple={false}
          loading={busy}
          p={48}
        >
          <Stack align="center" gap="xs" style={{ pointerEvents: 'none' }}>
            <IconFileUpload size={48} stroke={1.4} />
            <Text size="lg" fw={600}>Upuść tu plan pomieszczenia</Text>
            <Text c="dimmed" ta="center">albo kliknij i wybierz plik PDF lub obraz. Plan nie opuszcza tej przeglądarki.</Text>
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
