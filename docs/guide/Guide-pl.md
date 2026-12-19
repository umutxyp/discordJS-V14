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

Pobierz plik dla swojego systemu ze [strony Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| System | Plik |
|---|---|
| Windows | instalator `.exe` (albo `.msi`, jeśli wolisz) |
| macOS, Apple silicon (M1 i nowsze) | `.dmg` z `aarch64` w nazwie |
| macOS, Intel | `.dmg` z `x64` w nazwie |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) lub `.rpm` (Fedora) |

**macOS.** Wersje mogą jeszcze nie być notaryzowane przez Apple. Jeśli macOS pokazuje, że nie można otworzyć aplikacji, kliknij Beatra w folderze Aplikacje prawym przyciskiem (albo z wciśniętym Control), wybierz **Otwórz** i potwierdź. Możesz też przejść do **Ustawienia systemowe → Prywatność i ochrona** i kliknąć **Otwórz mimo to**. Wystarczy zrobić to raz.

**Windows.** Jeśli SmartScreen wyświetli komunikat „System Windows ochronił Twój komputer”, kliknij **Więcej informacji**, a potem **Uruchom mimo to**.

**AppImage w Linuksie.** Przed uruchomieniem nadaj plikowi prawo wykonywania:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlisty**, **Polubione utwory** i **Ostatnio odtwarzane** są w **Biblioteka**. Playlisty tworzy się na beatra.app albo na Discordzie.
- **Kolejka**: przy każdym utworze jest **Odtwórz jako następny** i **Dodaj do kolejki**. **Odtwarzaj losowo** i **Powtarzaj** znajdziesz na pasku odtwarzacza.
- **Radio**: gdy kolejka się skończy, radio gra dalej polecane utwory. Możesz je też włączyć od konkretnego utworu przez **Włącz radio**. Radio wybiera chętniej utwory, których tempo i tonacja płynnie nawiązują do poprzedniego.
- **Tekst** jest wyświetlany dla utworów, które go mają, a tam, gdzie to możliwe, jest zsynchronizowany z muzyką.
- **Teraz odtwarzane**: widok na całe okno otwierasz z paska odtwarzacza.
- **Miniodtwarzacz**: małe okno, gdy muzyka ma nie zajmować miejsca. Włącz **Miniodtwarzacz zawsze na wierzchu** w **Ustawienia → Ogólne**, żeby był nad innymi oknami.
- Działają **klawisze multimedialne** na klawiaturze i systemowe sterowanie odtwarzaniem (np. Centrum sterowania w macOS albo panel multimediów w Windows).
- **Ikona w zasobniku / na pasku menu**: przy włączonym **Odtwarzaj dalej po zamknięciu okna** zamknięcie okna nie zatrzymuje muzyki, a Beatra zostaje w zasobniku systemowym lub na pasku menu. Z ikony możesz wybrać **Pokaż Beatra** albo **Zakończ Beatra**.
- **Powiadomienia**: włącz **Pokazuj powiadomienie przy zmianie utworu**, jeśli chcesz dostawać powiadomienie przy każdym nowym utworze.
- **Otwieraj Beatra po zalogowaniu** uruchamia aplikację razem z komputerem.

![Playlista w aplikacji Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Dźwięk

Wszystko to znajdziesz w **Ustawienia → Dźwięk**.

- **Normalizuj głośność** sprawia, że każdy utwór gra z podobną głośnością, więc nie trzeba poprawiać głośności między utworami.
- **Płynne przejścia** łączą koniec jednego utworu z początkiem następnego, od 0 do 12 sekund. Przy 0 widać **Wył. (bez przerw)**: utwory następują po sobie bez przerwy i bez nakładania się.
- **Korektor** ma 10 pasm. Wybierz **Ustawienie** (**Płaski**, **Wzmocnienie basów**, **Wzmocnienie sopranów**, **Wokal**, **Elektroniczny**, **Akustyczny**) albo przesuń pasma samodzielnie, co zmieni ustawienie na **Własny**. Gdy podbijasz pasma, aplikacja automatycznie obniża ogólny poziom, żeby dźwięk nie przesterowywał.

**Tempo (BPM) i tonacja.** Podczas odtwarzania Beatra mierzy tempo i tonację utworu na Twoim komputerze. Analizuje około 30 sekund dźwięku, zaczynając po pierwszych 20 sekundach. Wynik widać w widoku Teraz odtwarzane (np. „120 BPM · A-moll”). Do Beatra wysyłane są tylko te liczby, nigdy dźwięk. Pomagają radiu i rekomendacjom dobierać utwory, które do siebie pasują.

## Pamięć offline

Utwory, których słuchasz, są zapisywane na komputerze, żeby startowały od razu i grały bez internetu. W **Ustawienia → Pamięć → Pamięć offline** wybierasz, ile miejsca mogą zająć: 1, 2, 5 lub 10 GB. Gdy limit się zapełni, najpierw usuwane są utwory słuchane najdawniej.

W tej samej sekcji widać, ile miejsca jest zajęte i ile utworów zapisano. **Wyczyść pamięć** usuwa od razu wszystkie zapisane utwory. Nic innego się nie zmienia; przy następnym odtworzeniu utwory po prostu pobiorą się ponownie.

## Aktualizacje

**Aktualizuj automatycznie** jest domyślnie włączone. Nowe wersje pobierają się w tle, przed instalacją są sprawdzane pod kątem podpisu projektu i zaczynają działać przy następnym uruchomieniu aplikacji. Gdy aktualizacja jest gotowa, możesz kliknąć **Uruchom ponownie**, żeby użyć jej od razu, albo **Później**.

- Aby to wyłączyć, przejdź do **Ustawienia → Aktualizacje** i wyłącz **Aktualizuj automatycznie**.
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
- Raz na minutę: anonimowy identyfikator instalacji (losowa wartość, niepowiązana z kontem), wersja aplikacji i rodzina systemu (Windows, macOS lub Linux). Służy to wyłącznie do liczenia instalacji i tego, ile aplikacji jest online.
- Sprawdzanie aktualizacji na GitHubie.
- Sprawdzanie ogłoszeń, z wersją aplikacji, systemem i językiem, żeby pokazać właściwy komunikat.

Nie ma reklam ani zewnętrznych narzędzi analitycznych. Pełna treść: [Polityka prywatności](https://beatra.app/privacy) i [Warunki korzystania](https://beatra.app/terms).

## Premium

Premium kupuje się na stronie, nie w aplikacji. **Ustawienia → Konto → Kup Premium** otwiera beatra.app. Twój plan widać w **Ustawienia → Konto** obok nazwy użytkownika.

## Rozwiązywanie problemów i najczęstsze pytania

### Utwór się nie odtwarza albo urywa w połowie

Spróbuj innego utworu i sprawdź połączenie. Utwory pochodzą z zewnętrznego źródła, więc konkretny utwór może przestać być dostępny. Jeśli problem powtarza się z tym samym utworem, zgłoś go (zob. niżej).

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

Otwórz zgłoszenie w [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Podaj system, wersję aplikacji (widoczną w **Ustawienia → Informacje**) i co robiłeś przed pojawieniem się problemu.

Problemów z bezpieczeństwem nie zgłaszaj publicznie. Zgłoś je prywatnie, tak jak opisano w [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
