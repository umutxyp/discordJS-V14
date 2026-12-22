# Przewodnik po aplikacji Beatra

Ten przewodnik opisuje instalację aplikacji Beatra, logowanie i ustawienia, których najczęściej się szuka. Teksty **pogrubione** to dokładnie te same napisy, które widać w aplikacji.

## Czym jest Beatra

Beatra to aplikacja na komputer, w której masz swoją bibliotekę z [Beatra](https://beatra.app). Playlisty, polubione utwory, historia słuchania i radio są te same, z których korzystasz w przeglądarce i na Discordzie.

Najważniejsza różnica w porównaniu z odtwarzaczem w przeglądarce: utwory, których słuchasz, są zapisywane na komputerze. Dzięki temu jakość jest wyższa, odtwarzanie rusza od razu, a utwory słuchane wcześniej grają także bez internetu.

Beatra działa na:

- Windows 10 i 11
- macOS 10.14.6 (Mojave) lub nowszym
- Linuksie: Ubuntu 22.04, Debian 12, Fedora 36 lub nowsze (każda dystrybucja z WebKitGTK 4.1)

![Ekran główny aplikacji Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Instalacja

Pobierz Beatra z [beatra.app/desktop](https://beatra.app/desktop): przycisk na tej stronie sam wybierze plik odpowiedni dla Twojego komputera. Jeśli wolisz wybrać plik samodzielnie, wszystkie znajdziesz na [stronie Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| System | Plik |
|---|---|
| Windows | instalator `.exe` (albo `.msi`, jeśli wolisz) |
| macOS, Apple silicon (M1 i nowsze) | `.dmg` z `arm64` w nazwie |
| macOS, Intel | `.dmg` z `x64` w nazwie |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) lub `.rpm` (Fedora) |

**macOS.** Aplikacja jest podpisana i notaryzowana przez Apple: otwórz plik `.dmg`, przeciągnij Beatra do folderu Aplikacje i uruchamiaj ją jak każdą inną aplikację.

**Windows.** Jeśli SmartScreen wyświetli komunikat „System Windows ochronił Twój komputer”, kliknij **Więcej informacji**, a potem **Uruchom mimo to**.

**AppImage w Linuksie.** Przed uruchomieniem nadaj plikowi prawo wykonywania:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Logowanie

1. Kliknij **Zaloguj się przez Discorda**. W przeglądarce otworzy się beatra.app.
2. Zatwierdź logowanie na stronie.
3. Wróć do aplikacji. Sama wykryje, że logowanie się udało.

Logowanie odbywa się na beatra.app w przeglądarce, więc hasło do Discorda nigdy nie trafia do aplikacji.

Jeśli zamkniesz kartę przeglądarki albo klikniesz Anuluj na stronie, aplikacja przestanie czekać i powie, co się stało. Nie będzie czekać w nieskończoność. Jeśli karta zamknęła się przez przypadek, kliknij w aplikacji **Otwórz przeglądarkę ponownie**. W każdej chwili możesz też kliknąć **Anuluj** w samej aplikacji.

Aby się wylogować, otwórz **Ustawienia → Konto** i kliknij **Wyloguj się**. Jeśli na stronie wylogujesz się ze wszystkich urządzeń, aplikacja na komputerze również zostanie wylogowana.

![Ekran powitalny z przyciskiem Zaloguj się przez Discorda](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Słuchanie muzyki

- **Szukaj** znajduje utwory i wykonawców. Możesz też wpisać nastrój, np. „nocna jazda w deszczu”.
- **Playlisty**, **Polubione utwory** i **Ostatnio odtwarzane** są w sekcji **Biblioteka**. Playlistę utworzysz przyciskiem **+** obok **Twoje playlisty** na pasku bocznym (albo na beatra.app i na Discordzie — to te same playlisty). W playliście możesz sortować utwory, klikając nagłówek kolumny, wpisywać tekst w polu **Filtruj**, zaznaczać kilka utworów (Shift+klik lub Ctrl/⌘+klik) i przeciągać utwory we własnych playlistach, żeby zmienić ich kolejność. Aby dodać utwory do playlisty, przeciągnij je na nią na pasku bocznym.
- **Kolejka**: przy każdym utworze jest **Odtwórz jako następny** i **Dodaj do kolejki**. Kolejkę otwierasz z paska odtwarzacza: widać w niej **Następne w kolejce** (to, co dodałeś), **Następne z** (lista, którą włączyłeś), **Autoodtwarzanie** i **Historia** bieżącej sesji. Utwory możesz przeciągać, żeby zmienić ich kolejność. **Odtwarzaj losowo** i **Powtarzaj** znajdziesz na pasku odtwarzacza.
- **Odtwarzane z**: kolejka i widok Teraz odtwarzane pokazują, skąd pochodzi muzyka (playlista, wykonawca, mix albo wyszukiwanie); kliknij źródło, żeby do niego wrócić.
- **Radio**: gdy kolejka się skończy, radio gra dalej polecane utwory. Możesz je też włączyć od konkretnego utworu przez **Włącz radio**. Radio wybiera chętniej utwory, których tempo i tonacja płynnie nawiązują do poprzedniego.
- **Tekst** jest wyświetlany dla utworów, które go mają, a tam, gdzie to możliwe, jest zsynchronizowany z muzyką. Kliknij wers, żeby do niego przeskoczyć. Jeśli tekst wyprzedza muzykę albo się spóźnia, użyj opcji **Synchronizacja** (−0,5 s / +0,5 s albo klawisze **[** i **]**), żeby przesunąć go dla tego utworu.
- **Teraz odtwarzane**: widok na całe okno otwierasz z paska odtwarzacza.
- **Miniodtwarzacz**: małe okno, gdy muzyka ma nie zajmować miejsca; pokazuje też aktualnie śpiewany wers. Włącz **Miniodtwarzacz zawsze na wierzchu** w **Ustawienia → Ogólne**, żeby był nad innymi oknami.
- **Wyłącznik czasowy**: przycisk z księżycem na pasku odtwarzacza zatrzymuje muzykę po 15–90 minutach albo na końcu utworu, łagodnie ją wyciszając.
- **Skróty klawiszowe**: naciśnij ⌘/ (macOS) albo Ctrl+/ (Windows, Linux), żeby zobaczyć wszystkie. Włącz **Skróty globalne** w **Ustawienia → Ogólne**, żeby odtwarzać, wstrzymywać i przełączać utwory, nawet gdy na wierzchu jest inna aplikacja.
- **Obserwowanie wykonawców**: naciśnij **Obserwuj** na stronie wykonawcy. **Obserwowani** na pasku bocznym pokazuje ich razem z nowymi albumami, singlami i EP-kami, na stronie głównej pojawia się **Nowości od obserwowanych wykonawców**, a gdy wyjdzie coś nowego, Beatra pokazuje jedno powiadomienie (możesz je wyłączyć w **Ustawienia → Ogólne**: **Pokazuj powiadomienie, gdy obserwowani wykonawcy wydadzą coś nowego**).
- **Linki ze strony**: na beatra.app przycisk **Otwórz w Beatra Desktop** na stronie utworu, wykonawcy lub playlisty otwiera to samo w aplikacji.
- Działają **klawisze multimedialne** na klawiaturze i systemowe sterowanie odtwarzaniem (np. Centrum sterowania w macOS albo panel multimediów w Windows).
- **Ikona w zasobniku / na pasku menu**: przy włączonym **Odtwarzaj dalej po zamknięciu okna** zamknięcie okna nie zatrzymuje muzyki, a Beatra zostaje w zasobniku systemowym lub na pasku menu. Z ikony możesz wybrać **Pokaż Beatra** albo **Zakończ Beatra**.
- **Powiadomienia**: włącz **Pokazuj powiadomienie przy zmianie utworu**, jeśli chcesz dostawać powiadomienie przy każdym nowym utworze.
- **Otwieraj Beatra po zalogowaniu** uruchamia aplikację razem z komputerem.

![Playlista w aplikacji Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Twoje podsumowanie słuchania

Otwórz **Twoje podsumowanie słuchania** na pasku bocznym, żeby zobaczyć swoje słuchanie z okresu **Ostatnie 30 dni** albo **Ostatnie 12 miesięcy**: minuty słuchania, odtworzenia, różne utwory, ulubioną godzinę (według strefy czasowej komputera), najczęściej słuchanych wykonawców i najczęściej słuchane utwory. Kliknij wykonawcę, żeby otworzyć jego stronę, odtwórz utwór albo użyj **Odtwórz**, żeby włączyć wszystkie. Beatra przechowuje rok historii słuchania, więc w przypadku nowszego konta liczby zaczynają się od jego pierwszego dnia — strona o tym informuje.

W sekcji **Podsumowania do udostępnienia** możesz utworzyć podsumowanie: historię Twoich ostatnich 90 dni z kilkoma zdaniami o Twoim guście napisanymi przez AI, takie samo jak na beatra.app. **Otwórz** pokazuje je na stronie, a **Kopiuj link** kopiuje jego adres do udostępnienia. Podsumowania są publicznymi linkami: każdy, kto ma link, może je zobaczyć. Z Premium możesz ustawić je jako prywatne (**Ustaw jako prywatne** albo **Prywatne** przed utworzeniem). **Usuń** kasuje podsumowanie, a jego link przestaje działać. To, ile możesz ich utworzyć, zależy od Twojego planu.

## Zaproś znajomych

W **Ustawienia → Konto → Zaproś znajomych** znajdziesz swój własny link z zaproszeniem (beatra.app/desktop?invite=…). Użyj **Kopiuj link** i wyślij go znajomemu. Gdy ktoś po otwarciu Twojego linku po raz pierwszy zaloguje się do Beatry na swoim komputerze, zostanie policzony w **Dołączyli znajomi**; **Nadal słuchają** liczy tych, którzy tydzień później wciąż korzystają z aplikacji. Widać tylko te liczby: nie wiesz, kto dołączył, a za zapraszanie nie ma żadnej nagrody.

## Import playlist z innych aplikacji

Kliknij **Importuj playlistę** (obok **+** pod **Twoje playlisty**, na stronie **Playlisty** albo w **Szukaj**), a potem wklej link albo wybierz plik:

- **YouTube i YouTube Music**: wklej link do playlisty. Działają playlisty publiczne i niepubliczne.
- **Spotify, Deezer i Apple Music**: wklej link do playlisty lub albumu („Udostępnij → Kopiuj link”). Playlista musi być publiczna. Przez link Spotify udostępnia tylko pierwsze 100 utworów playlisty: przy dłuższej użyj pliku (poniżej).
- **Spotify**: wyeksportuj playlistę do CSV za pomocą **Exportify** albo użyj plików `Playlist1.json` / `YourLibrary.json` z danych Twojego konta Spotify. W oknie importu są oba linki.
- **Apple Music i iTunes**: wyeksportuj playlistę (jako tekst lub XML) z aplikacji Muzyka na komputerze i wybierz ten plik.
- **Inne aplikacje**: pliki M3U/M3U8 i zwykły tekst z jednym „Wykonawca - Tytuł” w każdym wierszu.

Beatra wyszukuje każdy utwór bezpośrednio z Twojego komputera i pokazuje wynik. Sprawdź utwory w sekcji **Do sprawdzenia**, wybierz właściwą wersję albo usuń utwór, a potem zapisz wszystko jako nową playlistę, dodaj do jednej ze swoich albo po prostu wybierz **Odtwórz teraz**. Nic nie zostanie zapisane, dopóki sam o tym nie zdecydujesz.

## Własne pliki muzyczne

Otwórz **Pliki lokalne** na pasku bocznym i wybierz **Dodaj folder** albo przejdź do **Ustawienia → Pliki lokalne**. Beatra odtwarza pliki MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV i AIFF tym samym odtwarzaczem, z tym samym korektorem i płynnymi przejściami, i pokazuje je według utworów, albumów lub wykonawców. Plików Opus nie da się jeszcze odtwarzać.

Twoje pliki zostają na Twoim komputerze: ich nazwy, tagi i okładki nigdy nie są nigdzie wysyłane. Nie można ich dodawać do playlist Beatra ani polubić, bo playlisty i polubienia są zapisane na Twoim koncie.

## Dźwięk

Wszystko to znajdziesz w **Ustawienia → Dźwięk**.

- **Normalizuj głośność** sprawia, że każdy utwór gra z podobną głośnością, więc nie trzeba poprawiać głośności między utworami.
- **Płynne przejścia** łączą koniec jednego utworu z początkiem następnego, od 0 do 12 sekund. Przy 0 widać **Wył. (bez przerw)**: utwory następują po sobie bez przerwy i bez nakładania się.
- **Korektor** ma 10 pasm. Wybierz **Ustawienie** (**Płaski**, **Wzmocnienie basów**, **Wzmocnienie sopranów**, **Wokal**, **Elektroniczny**, **Akustyczny**) albo przesuń pasma samodzielnie, co zmieni ustawienie na **Własny**. Gdy podbijasz pasma, aplikacja automatycznie obniża ogólny poziom, żeby dźwięk nie przesterowywał. Domyślnie jest włączony (w trybie płaskim, więc nie zmienia brzmienia), a przycisk **Korektor** na pasku odtwarzacza otwiera ten sam przełącznik, gotowe ustawienia i pasma od razu na miejscu, bez wchodzenia do Ustawień.

**Tempo (BPM) i tonacja.** Podczas odtwarzania Beatra mierzy tempo i tonację utworu na Twoim komputerze. Analizuje około 30 sekund dźwięku, zaczynając po pierwszych 20 sekundach. Wynik widać w widoku Teraz odtwarzane (np. „120 BPM · A-moll”). Do Beatra wysyłane są tylko te liczby, nigdy dźwięk. Pomagają radiu i rekomendacjom dobierać utwory, które do siebie pasują.

Również w **Ustawienia → Dźwięk**: **Urządzenie wyjściowe** określa, gdzie trafia dźwięk (głośniki, słuchawki, interfejs audio). Jeśli to urządzenie zostanie odłączone, Beatra gra przez domyślne urządzenie systemu i wraca do niego, gdy znów zostanie podłączone.

## Wygląd

W **Ustawienia → Wygląd**:

- **Motyw**: **Ciemny**, **Jasny** albo **Systemowy** (zgodny z ustawieniem komputera; to ustawienie domyślne).
- **Kolor akcentu**: osiem kolorów albo **Z okładki**, czyli kolor okładki odtwarzanego utworu.
- **Kompaktowe listy**: niższe wiersze utworów, więc na ekranie mieści się ich więcej.
- **Ruch okładki**: jak porusza się duża okładka w widoku Teraz odtwarzane: **Bez ruchu**, **Puls** lub **Poświata** (oba podążają za rytmem muzyki) albo **Winyl** (okładka kręci się jak płyta, gdy gra muzyka). Przyciskiem z iskrą obok okładki przełączasz się między nimi.

## Integracje

W **Ustawienia → Integracje**:

- **ListenBrainz**: wklej swój token użytkownika z listenbrainz.org, żeby zapisywać historię słuchania. Token jest przechowywany tylko w bezpiecznym magazynie danych logowania systemu. W każdej chwili możesz wyłączyć **Wysyłaj moje odsłuchania** albo rozłączyć konto.
- **Last.fm** (jeśli jest dostępny): naciśnij **Połącz**, zezwól Beatrze na dostęp w last.fm w przeglądarce, a Beatra będzie scrobblować to, czego słuchasz (utwory dłuższe niż 30 sekund, gdy przesłuchasz połowę lub cztery minuty). Hasło do Last.fm nigdy nie jest potrzebne; serwer Beatry przechowuje tylko Twoją nazwę użytkownika i zaszyfrowany klucz sesji. W każdej chwili możesz wyłączyć **Scrobbluj moje odsłuchania** albo rozłączyć konto.
- **Plik „Teraz odtwarzane”**: dla OBS i innych aplikacji do streamowania. Wybierz folder, a Beatra będzie na bieżąco aktualizować w nim `now-playing.txt` (w ustalonym przez Ciebie formacie, np. `{artist} - {title}`), `now-playing.json` i okładkę.
- **Discord**: po włączeniu **Pokazuj na Discordzie** w **Ustawienia → Ogólne** utwór pojawia się na Twoim profilu Discord, z przyciskiem, dzięki któremu inni też mogą posłuchać go w Beatra. Gdy słuchasz własnych plików muzycznych, widać tylko, że słuchasz własnej muzyki, bez nazw plików, chyba że włączysz opcję **Pokazuj też moje pliki** tuż pod spodem. Gdy muzyka jest wstrzymana, utwór jest tam pokazany jako wstrzymany.

## Pamięć offline

Utwory, których słuchasz, są zapisywane na komputerze, żeby startowały od razu i grały bez internetu. W **Ustawienia → Pamięć → Pamięć offline** wybierasz, ile miejsca mogą zająć: 1, 2, 5, 10, 20 lub 50 GB (największe rozmiary zależą od Twojego planu). Gdy limit się zapełni, najpierw usuwane są utwory słuchane najdawniej. Niezależnie od wybranego rozmiaru aplikacja zawsze zostawia na dysku co najmniej 2 GB wolnego miejsca.

Bez połączenia z internetem aplikacja i tak się uruchamia z zalogowanym kontem i wyświetla u góry **Jesteś offline**. Wcześniej odtwarzane utwory i Twoje własne pliki grają; utwory, których nie ma na komputerze, są pomijane. Biblioteka, playlisty i odwiedzone strony wyglądają tak jak ostatnio, a wyszukiwanie obejmuje je oraz Twoje pliki. To, czego słuchasz offline, jest zapisywane razem z godziną odtworzenia i trafia do historii oraz do Last.fm lub ListenBrainz po powrocie połączenia (do tygodnia wstecz). Polubienia utworów i zmiany w playlistach wymagają połączenia.

W tej samej sekcji widać, ile miejsca jest zajęte i ile utworów zapisano. **Wyczyść pamięć offline** usuwa od razu wszystkie zapisane utwory. Nic innego się nie zmienia; przy następnym odtworzeniu utwory po prostu pobiorą się ponownie.

## Aktualizacje

**Aktualizuj automatycznie** jest domyślnie włączone. Nowe wersje pobierają się w tle, przed instalacją są sprawdzane pod kątem podpisu projektu i zaczynają działać przy następnym uruchomieniu aplikacji. Gdy aktualizacja jest gotowa, możesz kliknąć **Uruchom ponownie**, żeby użyć jej od razu, albo **Później**.

- Aby to wyłączyć, przejdź do **Ustawienia → Aktualizacje** i wyłącz **Aktualizuj automatycznie**.
- Gdy **Aktualizuj automatycznie** jest wyłączone, aplikacja i tak da znać, że wyszła nowa wersja: **Aktualizuj teraz** ją pobiera, a **Później** ukrywa powiadomienie do następnej wersji.
- Jeśli Beatra jest zainstalowana przez Flatpak, Scoop albo pakiet Twojej dystrybucji Linuksa, aktualizacje przychodzą stamtąd, o czym informuje też **Ustawienia → Aktualizacje**.
- **Sprawdź aktualizacje** sprawdza od razu.
- Jeśli aktualizacja się nie powiedzie, aplikacja pokaże **Spróbuj ponownie** i link **Strona pobierania**, gdzie najnowszą wersję pobierzesz ręcznie.

## Ogłoszenia

Jeśli wystąpi awaria albo jest ważna informacja, Beatra pokazuje krótki komunikat u góry okna. Czasem wysyła też powiadomienie systemowe. Po przeczytaniu komunikat można zamknąć.

## Język

Beatra uruchamia się w języku Twojego komputera, jeśli jest on jednym z 30 obsługiwanych; w przeciwnym razie po angielsku. Aby go zmienić, otwórz **Ustawienia → Ogólne → Język**. **Systemowy** oznacza „tak jak w systemie”.

## Prywatność w skrócie

Co opuszcza Twój komputer:

- Logowanie, które przechodzi przez beatra.app.
- Działania w bibliotece i odtworzenia (polubienia, zmiany w playlistach, historia słuchania) — tak samo jak w odtwarzaczu w przeglądarce.
- Liczby tempa i tonacji odtwarzanych utworów.
- Gdy otwierasz **Twoje podsumowanie słuchania**: przesunięcie Twojej strefy czasowej względem UTC, żeby ulubiona godzina była podana w Twoim czasie.
- Raz na minutę: anonimowy identyfikator instalacji (losowa wartość, niepowiązana z kontem), wersja aplikacji i rodzina systemu (Windows, macOS lub Linux). Służy to wyłącznie do liczenia instalacji i tego, ile aplikacji jest online.
- Sprawdzanie aktualizacji na GitHubie.
- Sprawdzanie ogłoszeń, z wersją aplikacji, systemem i językiem, żeby pokazać właściwy komunikat.

- Tylko jeśli to włączysz: utwory, których słuchasz, do ListenBrainz.
- Gdy obserwujesz wykonawców: których, do beatra.app, żeby pokazać ich nowe wydania.
- Tylko jeśli połączysz Last.fm: utwory, których słuchasz, przez beatra.app do Last.fm.
- Gdy importujesz playlistę: tytuły i wykonawcy jej utworów, do YouTube, żeby je znaleźć. Gdy importujesz z linku Spotify, Deezera lub Apple Music, aplikacja odczytuje listę bezpośrednio z tego serwisu, bez konta.

Twoje własne pliki muzyczne nigdy nie opuszczają komputera. Nie ma zewnętrznych narzędzi analitycznych. Na darmowych kontach między utworami może pojawić się krótki komunikat głosowy; w Premium go nie ma. Pełna treść: [Polityka prywatności](https://beatra.app/privacy) i [Warunki korzystania](https://beatra.app/terms).

## Premium

Premium kupuje się na stronie, nie w aplikacji. **Ustawienia → Konto → Kup Premium** otwiera beatra.app. Twój plan widać w **Ustawienia → Konto** obok nazwy użytkownika.

## Rozwiązywanie problemów i najczęstsze pytania

### Utwór się nie odtwarza albo urywa w połowie

Spróbuj innego utworu i sprawdź połączenie. Utwory pochodzą z zewnętrznego źródła, więc konkretny utwór może przestać być dostępny. Jeśli problem powtarza się z tym samym utworem, zgłoś go (zob. niżej).

### Wyszukiwanie nic nie znajduje

Beatra szuka w YouTube bez logowania, a przy niektórych słowach YouTube wymaga weryfikacji wieku, zanim pokaże wyniki. Gdy to może być przyczyna, aplikacja o tym informuje. Spróbuj innych słów albo wklej link do utworu na YouTube w pole wyszukiwania, żeby go odtworzyć.

### „Logowanie nie powiodło się”

Spróbuj jeszcze raz. Upewnij się, że masz ustawioną domyślną przeglądarkę i że otwiera się po kliknięciu **Zaloguj się przez Discorda**. Jeśli karta została zamknięta, użyj **Otwórz przeglądarkę ponownie**.

### Aplikacja nie uruchamia się w Linuksie

Beatra potrzebuje WebKitGTK 4.1, który jest w Ubuntu 22.04, Debianie 12, Fedorze 36 i nowszych. Jeśli aplikacja się otwiera, ale utwory nie grają, zainstaluj wtyczki GStreamera, np. w Ubuntu lub Debianie:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Gdzie są przechowywane moje dane?

Ustawienia i pamięć utworów są w systemowych folderach danych aplikacji, pod nazwą `app.beatra.desktop`:

| System | Ustawienia | Pamięć utworów |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` i `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Dane logowania są w bezpiecznym magazynie poświadczeń systemu: Pęku kluczy w macOS, Menedżerze poświadczeń w Windows i Secret Service (GNOME Keyring lub KWallet) w Linuksie.

### Jak usunąć wszystko?

1. **Ustawienia → Konto → Wyloguj się**.
2. **Ustawienia → Pamięć → Wyczyść pamięć**.
3. Odinstaluj aplikację w zwykły dla swojego systemu sposób.
4. Usuń foldery `app.beatra.desktop` wymienione powyżej.

### Jak zgłosić błąd?

Użyj **Ustawienia → Rozwiązywanie problemów → Zgłoś problem**: otworzy się zgłoszenie na GitHubie z już uzupełnionym systemem i wersją Beatra. Możesz też otworzyć zgłoszenie w [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Podaj system, wersję aplikacji (widoczną w **Ustawienia → Informacje**) i co robiłeś przed pojawieniem się problemu.

Problemów z bezpieczeństwem nie zgłaszaj publicznie. Zgłoś je prywatnie, tak jak opisano w [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
