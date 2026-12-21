import { Alert, Button, Group, Loader, Modal, Stack, Text } from '@mantine/core'
import { useEffect, useMemo, useState } from 'react'
import { drawProject } from '../drawing'
import { applyResult, fetchResult, type AiResult as Result } from '../share'
import { useProject } from '../store'

const codeFromHash = () => /^#ai=([a-z0-9]+)$/.exec(location.hash)?.[1] ?? null

/** Link „Otwórz w planerze” z czatu (#ai=KOD): pokazuje wynik i pyta, zanim cokolwiek zmieni. */
export function AiResult() {
  const [code, setCode] = useState(codeFromHash)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const hasPlan = useProject((s) => s.plan !== null)

  useEffect(() => {
    const onHash = () => setCode(codeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    setResult(null)
    setError(null)
    if (!code) return
    let live = true
    fetchResult(code).then((r) => live && setResult(r), (e: Error) => live && setError(e.message))
    return () => { live = false }
  }, [code])

  const picture = useMemo(() => {
    const svg = result && drawProject(result.project)
    return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null
  }, [result])

  const close = () => {
    history.replaceState(null, '', location.pathname + location.search)
    setCode(null)
  }
  const apply = async () => {
    if (!result) return
    setBusy(true)
    try {
      await applyResult(result)
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal opened={code !== null} onClose={close} title={<Text fw={700}>Ustawienie od AI</Text>} size="lg">
      <Stack gap="md">
        {error && <Alert color="red" title="Nie udało się otworzyć wyniku">{error}</Alert>}
        {!result && !error && <Group><Loader size="sm" /><Text size="sm">Wczytuję wynik…</Text></Group>}
        {picture && <img className="ai-picture" src={picture} alt="Rzut pokoju z proponowanymi głośnikami i ocenami miejsc" />}
        {result && (
          <Text size="sm">
            {result.matches
              ? 'To propozycja dla otwartego projektu. Twój rzut zostanie, zmienią się ustawienia. Możesz to potem cofnąć (Ctrl+Z).'
              : hasPlan
                ? 'Ten wynik nie pochodzi z otwartego projektu. Zastąpi go i otworzy się bez obrazu rzutu. Jeśli chcesz zachować bieżący projekt, najpierw go wyeksportuj.'
                : 'Wynik otworzy się bez obrazu rzutu, bo rzut nie jest wysyłany do AI.'}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={close}>{error ? 'Zamknij' : 'Odrzuć'}</Button>
          {result && (
            <Button color={!result.matches && hasPlan ? 'red' : undefined} loading={busy} onClick={() => void apply()}>
              {result.matches ? 'Zastosuj' : hasPlan ? 'Zastąp mój projekt' : 'Otwórz'}
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  )
}
