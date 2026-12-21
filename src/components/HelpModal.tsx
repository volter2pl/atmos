import { Anchor, List, Modal, Stack, Text, Title } from '@mantine/core'

const Src = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Anchor href={href} target="_blank" rel="noreferrer" size="sm">{children}</Anchor>
)

export const HelpModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => (
  <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Jak to liczymy</Text>} size="lg">
    <Stack gap="sm">
      <div>
        <Title order={5}>Jak słychać na miejscach</Title>
        <Text size="sm">W trybie „Film i gry” dla każdego miejsca osobno sprawdzamy:</Text>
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
        <Text size="sm" mt={4}>
          Przykład do policzenia, pochodzenie progów i porównanie z testami odsłuchowymi:{' '}
          <Src href="https://github.com/volter2pl/atmos/blob/main/docs/film-i-gry.md">Jak oceniamy „Film i gry”</Src>
        </Text>
      </div>
      <div>
        <Title order={5}>Muzyka stereo</Title>
        <Text size="sm">
          Grają tylko L, R i subwoofer, jak w trybie Stereo amplitunera, także w większym systemie. Ekran się nie liczy. Sprawdzamy,
          czy wokal zostaje pośrodku między głośnikami: do jednej trzeciej drogi do głośnika słychać go pośrodku, do trzech czwartych trochę z boku,
          a dalej przy bliższym głośniku. To nasze założenia, bo nie znaleźliśmy badań o tym, jakie przesunięcie słuchacze akceptują bez obrazu.
        </Text>
        <Text size="sm" mt={4}>
          Dobry pas ma ok. 40 cm szerokości, bo z boku bliższy głośnik słychać wcześniej. Dźwięki nagrane w jednym kanale zostają po swojej stronie;
          ucieka to, co nagrano pośrodku. Nie ma znaczenia, w którą stronę patrzysz. Mapa nie mówi, czy muzyka brzmi dobrze:
          unikaj tylko miejsc, w których dominuje bliski głośnik. Trybów, które rozkładają stereo na wszystkie głośniki, nie oceniamy.
        </Text>
      </div>
      <div>
        <Title order={5}>Dlaczego 2.1 też może mieć „Bardzo dobrze”</Title>
        <Text size="sm">
          „Jak słychać” ocenia wybrany system w jego własnej skali: najwyższa ocena znaczy, że gra tak dobrze, jak potrafi.
          Nie mówi, że 2.1 dorównuje 5.1.4. To pokazuje część „Co daje system”: skąd dźwięk naprawdę dobiega (przód, wokół, góra)
          i ile głośników wymaga standard CEDIA/CTA-RP22. Kolor mapy zależy od rodzaju systemu, więc map w różnych kolorach
          nie porównuj ze sobą.
        </Text>
        <Text size="sm" mt={4}>
          W 2.1 nie ma głośnika centralnego. Głos powstaje między L i R, a już ok. 25 cm od osi ucieka do bliższego głośnika
          (Wittek i Theile 2002). Dlatego dobry obszar to wąski pas. Symulowanych boków i góry nie oceniamy, bo Dolby nie publikuje algorytmu.
        </Text>
      </div>
      <div>
        <Title order={5}>Najdokładniejszy obraz dźwięku (w stereo: najdokładniejsza scena)</Title>
        <Text size="sm">Węższy obszar wewnątrz linii, w którym naraz:</Text>
        <List size="sm">
          <List.Item>dźwięk z C i z L/R dociera z różnicą poniżej 1 ms, więc nie „ucieka” do bliższego głośnika,</List.Item>
          <List.Item>bez głośnika centralnego: głos nie odsuwa się od środka o więcej niż 10° (w trybie stereo: o jedną trzecią drogi do głośnika),</List.Item>
          <List.Item>żaden głośnik nie odstaje od średniego poziomu o więcej niż 3 dB,</List.Item>
          <List.Item>kąty mieszczą się w zakresach Dolby z zapasem na dokładność słuchu: 10° w poziomie i 20° dla sufitu.</List.Item>
        </List>
        <Text size="sm" mt={4}>Poza nim nadal słychać dźwięk przestrzenny, tylko mniej precyzyjnie.</Text>
      </div>
      <div>
        <Title order={5}>Głośniki Dolby Atmos Enabled</Title>
        <Text size="sm">
          Grają w górę, a dźwięk dociera do Ciebie po odbiciu od sufitu. Liczymy to jak odbicie w lustrze: dźwięk przychodzi
          od punktu odbicia (krzyżyk na planie), a droga głośnik → sufit → uszy wyznacza opóźnienie i poziom. Część dźwięku
          trafia też prosto z głośnika. W pionie o kierunku decyduje to, co głośniejsze, więc oceniamy, o ile odbicie przewyższa
          ten dźwięk:
        </Text>
        <List size="sm">
          <List.Item><b>co najmniej 6 dB:</b> dźwięk słychać z sufitu (badania Lee, Uniwersytet w Huddersfield),</List.Item>
          <List.Item><b>3–6 dB:</b> dobrze, ale dźwięk z góry jest trochę ściągnięty w dół,</List.Item>
          <List.Item><b>poniżej 0 dB:</b> efekt sufitu słychać z wysokości głośnika.</List.Item>
        </List>
        <Text size="sm" mt={4}>
          Przyjmujemy najsłabszy głośnik, jaki dopuszcza Dolby: przetwornik pochylony 20° od pionu, w stronę słuchacza o 10 dB
          ciszej. Lepszy model da lepszy wynik. Dlatego zwykle wychodzi „Dobrze”, a nie „Bardzo dobrze”. Pomaga postawienie
          przetwornika trochę wyżej (najwyżej w połowie ściany), co najmniej 1,5 m od miejsc i sufit niższy niż 3,66 m.
        </Text>
        <Text size="sm" mt={4}>
          <b>Układ hybrydowy</b> ma dwa głośniki w suficie z przodu i dwa odbijające z tyłu; Dolby dopuszcza takie połączenie. Głośniki w suficie
          oceniamy po kątach, odbijające po przewadze odbicia, a głośność porównujemy między wszystkimi czterema. Różnicy barwy między parami nie liczymy.
        </Text>
        <Text size="sm" mt={4}>
          <b>Układ 7.1.2</b> ma surroundy z boków (90–110°) i z tyłu (135–150°). Wzorce 90° i 135° to linie przerywane na karcie Dolby.
          Dźwięk z tyłu gra wtedy prawdziwy głośnik, a nie źródło pozorne między surroundami, które z boku i z tyłu słychać niepewnie.
          Głośność porównujemy między wszystkimi czterema surroundami. Tylne muszą stać za wszystkimi miejscami. Przy kanapie pod tylną ścianą
          grają tuż przy uszach i wtedy lepszy jest 5.1.2.
        </Text>
        <Text size="sm" mt={4}>
          <b>Miejsce to głowa.</b> Kąty Dolby liczy się od uszu. Na kartach głowa jest nad środkiem siedziska, bo słuchacz siedzi prosto.
          Jeśli opierasz głowę o oparcie, zaznacz miejsce bliżej oparcia: 25 cm różnicy zmienia kąt surroundu stojącego 1,5 m obok o ok. 10°.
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
          <List.Item><Src href="https://www.dolby.com/about/support/guide/dolby-atmos-speaker-setup">Dolby: karty układów 2.1, 5.1.2, 5.1.4 (także hybrydowego) i 7.1.2</Src></List.Item>
          <List.Item><Src href="https://displaydaily.com/wp-content/uploads/2014/10/dolby-atmos-home-theater-installation-guidelines.pdf">Dolby Atmos Home Theater Installation Guidelines</Src></List.Item>
          <List.Item><Src href="https://cedia.org/site/assets/files/6057/cedia-cta_rp22_v1_2_sept_2023.pdf">CEDIA/CTA-RP22: projektowanie dźwięku przestrzennego</Src></List.Item>
          <List.Item><Src href="https://nilspeters.info/papers/2013-canacoust.pdf">Peters i in. 2013: jakość dźwięku poza środkiem</Src></List.Item>
          <List.Item><Src href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6538976/">Stenzel i in.: zgodność głosu z obrazem</Src></List.Item>
          <List.Item><Src href="https://tech.ebu.ch/docs/tech/tech3276.pdf">EBU Tech 3276: warunki odsłuchu</Src></List.Item>
          <List.Item><Src href="http://www.hauptmikrofon.de/HW/AES112_Wittek_Theile.pdf">Wittek i Theile 2002: przesunięcie źródła pozornego w stereo</Src></List.Item>
          <List.Item><Src href="https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1116-3-201502-I!!PDF-E.pdf">ITU-R BS.1116-3: ustawienie i obszar odsłuchu stereo</Src></List.Item>
          <List.Item><Src href="https://www.jstage.jst.go.jp/article/ast/43/2/43_E2169/_pdf">Eaton i Lee 2022: stereo, surround i dźwięk 3D w testach odsłuchowych</Src></List.Item>
          <List.Item><Src href="https://arxiv.org/pdf/1907.11425">IEEE/ACM TASLP 2020: lokalizacja a różnice czasu i poziomu</Src></List.Item>
          <List.Item><Src href="https://professional.dolby.com/siteassets/tv/home/dolby-atmos/dolby-atmos-enabled-speaker-technology.pdf">Dolby: Dolby Atmos Enabled Speaker Technology</Src></List.Item>
          <List.Item><Src href="https://www.dolby.com/siteassets/technologies/dolby-atmos/atmos-installation-guidelines-121318_r3.1.pdf">Dolby Atmos Home Theater Installation Guidelines (2018)</Src></List.Item>
          <List.Item><Src href="https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.2051-3-202205-I!!PDF-E.pdf">ITU-R BS.2051-3: układy głośników, w tym 7.1</Src></List.Item>
          <List.Item><Src href="https://hauptmikrofon.de/theile/1977-1_Lateral-phantom-sources_JAES-1976.pdf">Theile i Plenge 1977: źródła pozorne z boku</Src></List.Item>
          <List.Item><Src href="https://www.denon.com/on/demandware.static/-/Library-Sites-denon_northamerica_shared/default/dw63870764/downloads/AVR-X3900H_NA_ENG_MANUAL.pdf">Denon AVR-X3900H: wybór głośników górnych w układzie hybrydowym</Src></List.Item>
          <List.Item><Src href="https://patents.google.com/patent/US10728692B2/en">Patent Dolby US 10 728 692: kąt i kierunkowość głośników odbijających</Src></List.Item>
          <List.Item><Src href="https://www.researchgate.net/publication/309470501_Vertical_Stereophonic_Localization_in_the_Presence_of_Interchannel_Crosstalk_the_Analysis_of_Frequency-Dependent_Localization_Thresholds">Wallis i Lee, JAES 2016: lokalizacja w pionie</Src></List.Item>
        </List>
      </div>
    </Stack>
  </Modal>
)
