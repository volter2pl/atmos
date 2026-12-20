import { Anchor, List, Modal, Stack, Text, Title } from '@mantine/core'

const Src = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Anchor href={href} target="_blank" rel="noreferrer" size="sm">{children}</Anchor>
)

export const HelpModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => (
  <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Jak to liczymy</Text>} size="lg">
    <Stack gap="sm">
      <div>
        <Title order={5}>Jak słychać na miejscach</Title>
        <Text size="sm">Dla każdego miejsca osobno sprawdzamy:</Text>
        <List size="sm">
          <List.Item><b>dialogi:</b> czy głos z głośnika centralnego słychać przy ekranie,</List.Item>
          <List.Item><b>przód, otoczenie i sufit:</b> czy któryś głośnik grupy nie gra dużo głośniej od pozostałych, bo stoi bliżej,</List.Item>
          <List.Item><b>strony:</b> czy lewe głośniki słychać z lewej, a surroundy nie z przodu.</List.Item>
        </List>
        <Text size="sm" mt={4}>
          Ocenę wyznacza najsłabsza część. Mapa liczy to samo w każdym punkcie. Progi różnic głośności pochodzą ze standardu
          CEDIA/CTA-RP22, ale nazwy poziomów i sposób łączenia ocen są naszym założeniem. „Bardzo dobrze” nie oznacza zgodności z RP22.
        </Text>
        <Text size="sm" mt={4}>Nie podajemy procentów, bo nie znaleźliśmy badań, które pozwalałyby uczciwie je wyliczyć dla Dolby Atmos w domu.</Text>
      </div>
      <div>
        <Title order={5}>Najdokładniejszy obraz dźwięku</Title>
        <Text size="sm">Węższy obszar wewnątrz linii, w którym naraz:</Text>
        <List size="sm">
          <List.Item>dźwięk z C i z L/R dociera z różnicą poniżej 1 ms, więc nie „ucieka” do bliższego głośnika,</List.Item>
          <List.Item>żaden głośnik nie odstaje od średniego poziomu o więcej niż 3 dB,</List.Item>
          <List.Item>kąty mieszczą się w zakresach Dolby z zapasem na dokładność słuchu: 10° w poziomie i 20° dla sufitu.</List.Item>
        </List>
        <Text size="sm" mt={4}>Poza nim nadal słychać dźwięk przestrzenny, tylko mniej precyzyjnie.</Text>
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
          <List.Item><Src href="https://cedia.org/site/assets/files/6057/cedia-cta_rp22_v1_2_sept_2023.pdf">CEDIA/CTA-RP22: projektowanie dźwięku przestrzennego</Src></List.Item>
          <List.Item><Src href="https://nilspeters.info/papers/2013-canacoust.pdf">Peters i in. 2013: jakość dźwięku poza środkiem</Src></List.Item>
          <List.Item><Src href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6538976/">Stenzel i in.: zgodność głosu z obrazem</Src></List.Item>
          <List.Item><Src href="https://tech.ebu.ch/docs/tech/tech3276.pdf">EBU Tech 3276: warunki odsłuchu</Src></List.Item>
          <List.Item><Src href="https://arxiv.org/pdf/1907.11425">IEEE/ACM TASLP 2020: lokalizacja a różnice czasu i poziomu</Src></List.Item>
        </List>
      </div>
    </Stack>
  </Modal>
)
