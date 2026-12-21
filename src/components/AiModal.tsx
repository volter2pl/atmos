import { Alert, Anchor, Button, Code, CopyButton, Group, List, Modal, Stack, Tabs, Text, Title } from '@mantine/core'
import { IconCheck, IconCopy, IconDownload } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { MCP_URL, shareProject } from '../share'
import { initial, pxPerM, useProject, type Project } from '../store'

const SERVER_FILE = 'atmos-mcp.mjs'

/** Pola, których zmiana unieważnia wysłany projekt */
const SENT = (Object.keys(initial) as (keyof Project)[]).filter((k) => !['step', 'viewRotation', 'fileName'].includes(k))

const Copy = ({ text, label = 'Kopiuj' }: { text: string; label?: string }) => (
  <CopyButton value={text}>
    {({ copied, copy }) => (
      <Button size="xs" variant="default" onClick={copy} leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />}>
        {copied ? 'Skopiowano' : label}
      </Button>
    )}
  </CopyButton>
)
const CopyBlock = ({ text, label }: { text: string; label?: string }) => (
  <Stack gap={6} align="flex-start">
    <Code block className="ai-code">{text}</Code>
    <Copy text={text} label={label} />
  </Stack>
)

/** „Zaplanuj z AI”: kod projektu dla czatu albo serwer MCP dla agenta w terminalu. */
export const AiModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => (
  <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Zaplanuj z AI</Text>} size="lg">
    {MCP_URL ? (
      <Tabs defaultValue="chat">
        <Tabs.List mb="md">
          <Tabs.Tab value="chat">ChatGPT</Tabs.Tab>
          <Tabs.Tab value="cli">Agent w terminalu</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="chat"><Chat /></Tabs.Panel>
        <Tabs.Panel value="cli"><Cli /></Tabs.Panel>
      </Tabs>
    ) : <Cli />}
  </Modal>
)

function Chat() {
  const ready = useProject((s) => s.plan !== null && pxPerM(s) !== null)
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Kod opisuje projekt z chwili wysłania, więc po każdej zmianie potrzebny jest nowy.
  useEffect(() => useProject.subscribe((s, prev) => {
    if (s.plan !== prev.plan || SENT.some((k) => s[k] !== prev[k])) setCode(null)
  }), [])
  const share = async () => {
    setBusy(true)
    setError(null)
    try {
      setCode((await shareProject(useProject.getState())).code)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Stack gap="lg">
      <div>
        <Title order={5}>1. Podłącz planer do ChatGPT (tylko raz)</Title>
        <List type="ordered" size="sm" my={6}>
          <List.Item>Otwórz w przeglądarce <Anchor href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer" size="sm">chatgpt.com/plugins</Anchor>.</List.Item>
          <List.Item>Kliknij plus i wybierz „Dodaj niestandardowy serwer MCP”.</List.Item>
          <List.Item>Wpisz nazwę „Atmos Planer”, wklej adres poniżej i ustaw brak uwierzytelniania.</List.Item>
          <List.Item>Utwórz wtyczkę i ją zainstaluj.</List.Item>
        </List>
        <CopyBlock text={`${MCP_URL}/mcp`} label="Kopiuj adres" />
        <Text size="xs" c="dimmed" mt={6}>Nie widzisz tej opcji? Może nie być dostępna w Twoim planie ChatGPT. Ten sam adres działa w innych czatach, które obsługują MCP.</Text>
      </div>
      <div>
        <Title order={5}>2. Wyślij projekt</Title>
        <Text size="sm" my={6}>
          Wysyłamy wymiary, ściany, meble, głośniki i osoby razem z wpisanymi imionami. Obraz rzutu i nazwa pliku zostają w tej przeglądarce.
          Każdy, kto zna kod, może odczytać projekt. Kod wygasa automatycznie, zwykle po dobie.
        </Text>
        {!ready && <Alert color="yellow">Najpierw wczytaj rzut i ustaw skalę albo zacznij bez rzutu. Możesz też od razu opisać pokój w czacie.</Alert>}
        {error && <Alert color="red" mb="sm">{error}</Alert>}
        {ready && !code && <Button loading={busy} onClick={() => void share()}>Wyślij i utwórz kod</Button>}
      </div>
      {code && (
        <div>
          <Title order={5} mb={6}>3. Wklej to do czatu i dopisz, na czym Ci zależy</Title>
          <CopyBlock
            label="Kopiuj wiadomość"
            text={`Zaplanuj głośniki w moim pokoju narzędziem Atmos Planer. Kod projektu: ${code}\nZależy mi na dobrym dźwięku na wszystkich miejscach. Pokaż rysunek i daj link do planera.`}
          />
          <Text size="sm" mt={8}>Gdy ustawienie Ci się spodoba, kliknij w czacie „Otwórz w planerze”.</Text>
        </div>
      )}
    </Stack>
  )
}

function Cli() {
  const url = new URL(`${import.meta.env.BASE_URL}${SERVER_FILE}`, location.origin).href
  return (
    <Stack gap="lg">
      <Text size="sm">
        Dla Claude Code, Codex i innych agentów z obsługą MCP. Serwer to jeden plik: działa na Twoim komputerze, bez internetu, i czyta projekty z dysku.
        Potrzebujesz Node.js 22 lub nowszego.
      </Text>
      <div>
        <Title order={5} mb={6}>1. Pobierz serwer</Title>
        <Button component="a" href={url} download={SERVER_FILE} variant="default" leftSection={<IconDownload size={16} />}>{SERVER_FILE}</Button>
      </div>
      <div>
        <Title order={5} mb={6}>2. Dodaj go do agenta</Title>
        <Text size="sm" mb={6}>Zmień ścieżkę na tę, pod którą zapisano plik.</Text>
        <Stack gap="sm">
          <CopyBlock text={`claude mcp add atmos -- node /ścieżka/${SERVER_FILE}`} />
          <CopyBlock text={`codex mcp add atmos -- node /ścieżka/${SERVER_FILE}`} />
        </Stack>
      </div>
      <div>
        <Title order={5} mb={6}>3. Wyeksportuj projekt i poproś o pomoc</Title>
        <Group gap="xs"><Text size="sm">Na przykład: „Zaplanuj głośniki w projekcie salon.atmos.json”. Agent zapisze wynik w nowym pliku, który otworzysz tutaj.</Text></Group>
      </div>
    </Stack>
  )
}
