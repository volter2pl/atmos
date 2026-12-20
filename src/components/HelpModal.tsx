import { Anchor, List, Modal, Stack, Text, Title } from '@mantine/core'

const Src = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Anchor href={href} target="_blank" rel="noreferrer" size="sm">{children}</Anchor>
)

export const HelpModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => (
  <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Jak to liczymy</Text>} size="lg">
    <Stack gap="sm">
      <div>
        <Title order={5}>Obszar poprawnego odsłuchu</Title>
        <Text size="sm">W każdym punkcie wewnątrz linii wszystkie trzy warunki są spełnione:</Text>
        <List size="sm">
          <List.Item>dźwięk z C i z L/R dociera z różnicą poniżej 1 ms, więc głosy i instrumenty nie „uciekają” do bliższego głośnika,</List.Item>
          <List.Item>żaden głośnik nie odstaje od średniego poziomu o więcej niż 3 dB,</List.Item>
          <List.Item>kąty mieszczą się w zakresach Dolby z zapasem na dokładność słuchu: 10° w poziomie i 20° dla sufitu.</List.Item>
        </List>
      </div>
      <div>
        <Title order={5}>Mapa cieplna</Title>
        <Text size="sm">
          Ocena łączy obraz przedni (40%), wyrównanie poziomów (25%), kąty (20%) oraz spójność surroundów i sufitu (15%).
          Te wagi są naszym założeniem, a nie normą. Używaj mapy do porównywania ustawień, nie jako pomiaru.
        </Text>
      </div>
      <div>
        <Title order={5}>Czego model nie obejmuje</Title>
        <Text size="sm">
          Odbić od ścian i mebli, pogłosu, rezonansów basu ani charakterystyki konkretnych głośników. Zaznaczone ściany
          służą do ostrzeżeń, wymiarów i przycięcia mapy, ale nie zmieniają oceny dźwięku. Okna, drzwi i przejścia sprawdź na planie.
        </Text>
      </div>
      <div>
        <Title order={5}>Źródła</Title>
        <List size="sm">
          <List.Item><Src href="https://www.dolby.com/about/support/guide/dolby-atmos-speaker-setup">Dolby: karty układów 5.1.2 i 5.1.4</Src></List.Item>
          <List.Item><Src href="https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf">Dolby Atmos Home Theater Installation Guidelines</Src></List.Item>
          <List.Item><Src href="https://tech.ebu.ch/docs/tech/tech3276.pdf">EBU Tech 3276: warunki odsłuchu</Src></List.Item>
          <List.Item><Src href="https://arxiv.org/pdf/1907.11425">IEEE/ACM TASLP 2020: lokalizacja a różnice czasu i poziomu</Src></List.Item>
        </List>
      </div>
    </Stack>
  </Modal>
)
