# Beatra – Benutzerhandbuch

Dieses Handbuch erklärt, wie du Beatra installierst, dich anmeldest und die Einstellungen findest, nach denen am häufigsten gesucht wird. **Fett** gesetzte Begriffe stehen genau so in der App.

## Was ist Beatra?

Beatra ist die Desktop-App für deine [Beatra](https://beatra.app)-Bibliothek. Deine Playlists, Gefällt mir-Songs, dein Verlauf und das Radio sind dieselben wie im Web und auf Discord.

Der wichtigste Unterschied zum Webplayer: Songs, die du abspielst, werden auf deinem Computer gespeichert. Dadurch klingen sie besser, starten sofort, und alles, was du schon einmal gehört hast, läuft auch ohne Internetverbindung weiter.

Beatra läuft auf:

- Windows 10 und 11
- macOS 10.14.6 (Mojave) oder neuer
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 oder neuer (jede Distribution mit WebKitGTK 4.1)

![Der Startbildschirm von Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installation

Lade Beatra von [beatra.app/desktop](https://beatra.app/desktop) herunter: Die Schaltfläche dort wählt automatisch die passende Datei für deinen Computer. Wenn du lieber selbst eine Datei auswählst, findest du alle auf der [Releases-Seite](https://github.com/umutxyp/beatra-player/releases/latest):

| System | Datei |
|---|---|
| Windows | `.exe`-Installer (oder `.msi`, wenn dir das lieber ist) |
| macOS, Apple Silicon (M1 und neuer) | `.dmg` mit `arm64` im Namen |
| macOS, Intel | `.dmg` mit `x64` im Namen |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) oder `.rpm` (Fedora) |

**macOS.** Beatra ist von Apple signiert und notarisiert: Öffne die `.dmg`, zieh Beatra in den Ordner „Programme“ und starte es wie jede andere App.

**Windows.** Zeigt SmartScreen „Der Computer wurde durch Windows geschützt“, klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.

**Linux-AppImage.** Mach die Datei vor dem Start ausführbar:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Anmelden

1. Klicke auf **Weiter mit Discord**. Dein Browser öffnet sich auf beatra.app.
2. Bestätige dort die Anmeldung.
3. Wechsle zurück zu Beatra. Die App übernimmt die Anmeldung von selbst.

Die Anmeldung läuft in deinem Browser auf beatra.app ab. Dein Discord-Passwort gelangt also nie in die App.

Schließt du den Browser-Tab oder klickst auf der Website auf „Abbrechen“, hört Beatra auf zu warten und sagt dir, was passiert ist – die App hängt nicht endlos fest. Wenn der Tab versehentlich zugegangen ist, nutze in der App **Browser erneut öffnen**. Du kannst in der App auch jederzeit auf **Abbrechen** klicken.

Zum Abmelden öffnest du **Einstellungen → Konto** und klickst auf **Abmelden**. Wenn du dich auf der Website von allen Geräten abmeldest, wird auch die Desktop-App abgemeldet.

![Der Willkommensbildschirm mit der Schaltfläche „Weiter mit Discord“](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Musik hören

- **Suchen** findet Songs und Künstler. Du kannst auch eine Stimmung eingeben, etwa „nachts im Regen unterwegs“.
- **Playlists**, **Lieblingssongs** und **Zuletzt gehört** findest du in deiner **Bibliothek**. Eine neue Playlist legst du mit **+** neben **Deine Playlists** in der Seitenleiste an (oder auf beatra.app und in Discord – es sind dieselben Playlists). In einer Playlist kannst du per Klick auf eine Spaltenüberschrift sortieren, unter **Filtern** einen Suchbegriff eingeben, mehrere Songs auswählen (Umschalt-Klick oder Strg/⌘-Klick) und die Songs deiner eigenen Playlists per Drag & Drop neu anordnen. Ziehst du Songs auf eine Playlist in der Seitenleiste, werden sie ihr hinzugefügt.
- **Warteschlange**: Bei jedem Song gibt es **Als Nächstes abspielen** und **Zur Warteschlange hinzufügen**. Die Warteschlange öffnest du über die Wiedergabeleiste: Sie zeigt **Als Nächstes in der Warteschlange** (was du hinzugefügt hast), **Als Nächstes aus** der Liste, die du gestartet hast, **Autoplay** und den **Verlauf** dieser Sitzung. Songs lassen sich per Drag & Drop umsortieren. **Zufallswiedergabe** und **Wiederholen** sitzen in der Wiedergabeleiste.
- **Wiedergabe aus**: Die Warteschlange und „Läuft gerade“ zeigen, woher die Musik kommt (eine Playlist, ein Künstler, ein Mix oder eine Suche). Ein Klick darauf bringt dich dorthin zurück.
- **Radio**: Ist die Warteschlange leer, spielt das Radio mit Empfehlungen weiter. Du kannst es auch bei einem Song über **Radio starten** beginnen. Es bevorzugt Songs, deren Tempo und Tonart gut an den vorherigen anschließen.
- **Liedtext**: wird angezeigt, wenn es einen gibt, und läuft synchron mit, wo das möglich ist. Klickst du auf eine Zeile, springt der Song an diese Stelle. Ist der Text zu früh oder zu spät, verschiebst du ihn mit **Timing** (−0,5 s / +0,5 s oder die Tasten **[** und **]**) für diesen Song.
- **Läuft gerade**: die Vollbildansicht öffnest du über die Wiedergabeleiste.
- **Miniplayer**: ein kleines Fenster, wenn die Musik nicht im Weg sein soll; er zeigt auch die Textzeile, die gerade gesungen wird. Schalte in **Einstellungen → Allgemein** **Miniplayer immer im Vordergrund** ein, damit er über anderen Fenstern bleibt.
- **Sleep-Timer**: Über die Mond-Taste in der Wiedergabeleiste hört die Musik nach 15 bis 90 Minuten oder am Ende des Songs auf und wird dabei sanft ausgeblendet.
- **Tastenkürzel**: Drück ⌘/ (macOS) bzw. Strg+/ (Windows, Linux), um alle zu sehen. Mit **Globale Tastenkürzel** in **Einstellungen → Allgemein** kannst du abspielen, pausieren und Songs überspringen, während eine andere App im Vordergrund ist.
- **Künstlern folgen**: Drück auf der Seite eines Künstlers auf **Folgen**. **Gefolgte Künstler** in der Seitenleiste listet sie mit ihren neuen Alben, Singles und EPs auf, auf der Startseite erscheint **Neu von Künstlern, denen du folgst**, und Beatra zeigt eine einzige Benachrichtigung, wenn etwas Neues herauskommt (ausschalten kannst du das in **Einstellungen → Allgemein**: **Benachrichtigung anzeigen, wenn Künstler, denen du folgst, etwas Neues veröffentlichen**).
- **Links von der Website**: Auf beatra.app öffnet **In Beatra Desktop öffnen** auf der Seite eines Songs, Künstlers oder einer Playlist diese direkt in der App.
- Die **Medientasten** deiner Tastatur funktionieren, ebenso die Wiedergabesteuerung deines Systems (zum Beispiel das Kontrollzentrum unter macOS oder das Medien-Overlay unter Windows).
- **Symbol in Taskleiste / Menüleiste**: Ist **Weiterspielen, wenn das Fenster geschlossen ist** aktiv, läuft die Musik nach dem Schließen des Fensters weiter und Beatra bleibt im Infobereich bzw. in der Menüleiste. Über das Symbol erreichst du **Beatra anzeigen** und **Beatra beenden**.
- **Mitteilungen**: Schalte **Bei Songwechsel eine Mitteilung anzeigen** ein, wenn du bei jedem neuen Song eine sehen möchtest.
- **Beatra bei der Anmeldung öffnen** startet die App zusammen mit deinem Computer.

![Eine Playlist in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Dein Rückblick

Öffne **Dein Rückblick** in der Seitenleiste und wähle **Letzte 30 Tage** oder **Letzte 12 Monate**, um zu sehen, was du gehört hast: gehörte Minuten, Wiedergaben, verschiedene Songs, deine Lieblingsstunde (in der Zeitzone deines Computers), deine Top-Künstler und deine Top-Songs. Klick auf einen Künstler, um seine Seite zu öffnen, spiel einen Song ab oder spiel mit **Abspielen** alle ab. Beatra speichert ein Jahr Hörverlauf; bei einem neueren Konto beginnen die Zahlen deshalb mit seinem ersten Tag, und die Seite weist darauf hin.

Unter **Zusammenfassungen** kannst du eine Zusammenfassung erstellen: eine Story über deine letzten 90 Tage mit ein paar Zeilen über deinen Geschmack, geschrieben von einer KI – genau wie auf beatra.app. **Öffnen** zeigt sie auf der Website, und **Link kopieren** kopiert ihre Adresse zum Teilen. Zusammenfassungen sind öffentliche Links: Wer den Link hat, kann sie sehen. Mit Premium kannst du sie privat machen (**Privat machen** oder vor dem Erstellen **Privat**). **Löschen** entfernt eine Zusammenfassung, und ihr Link funktioniert dann nicht mehr. Wie viele du erstellen kannst, hängt von deinem Plan ab.

## Freunde einladen

Unter **Einstellungen → Konto → Freunde einladen** findest du deinen persönlichen Einladungslink (beatra.app/desktop?invite=…). Klick auf **Link kopieren** und schick ihn einem Freund. Wenn sich jemand, nachdem er deinen Link geöffnet hat, zum ersten Mal auf seinem Computer bei Beatra anmeldet, wird er unter **Beigetretene Freunde** gezählt; **Noch dabei** zählt alle, die die App eine Woche später noch nutzen. Angezeigt werden nur diese Zahlen: Du siehst nicht, wer beigetreten ist, und für Einladungen gibt es keine Belohnung.

## Playlists aus anderen Apps importieren

Klicke auf **Playlist importieren** (neben dem **+** unter **Deine Playlists**, auf der Seite **Playlists** oder in **Suchen**) und füge dann einen Link ein oder wähle eine Datei:

- **YouTube und YouTube Music**: Füge den Link der Playlist ein. Öffentliche und nicht gelistete Playlists funktionieren.
- **Spotify, Deezer und Apple Music**: Füge den Link einer Playlist oder eines Albums ein (**Teilen → Link kopieren**). Die Playlist muss öffentlich sein. Über einen Link zeigt Spotify nur die ersten 100 Songs einer Playlist; für längere nimm eine Datei (siehe unten).
- **Spotify**: Exportiere eine Playlist mit **Exportify** als CSV oder nimm die Dateien `Playlist1.json` / `YourLibrary.json` aus deinen Spotify-Kontodaten. Beide Links findest du im Dialog.
- **Apple Music und iTunes**: Exportiere eine Playlist (als Text oder XML) aus der Musik-App auf einem Computer und wähle diese Datei.
- **Andere Apps**: M3U-/M3U8-Dateien und reiner Text mit einem „Künstler - Titel“ pro Zeile.

Beatra sucht jeden Song auf deinem Computer heraus und zeigt dir das Ergebnis. Sieh dir die Songs unter **Zu prüfen** an, wähle die richtige Version oder entferne den Song, und speichere dann alles als neue Playlist, füge es einer deiner Playlists hinzu oder klicke einfach auf **Jetzt abspielen**. Gespeichert wird erst, wenn du es so wählst.

## Deine eigenen Musikdateien

Öffne **Lokale Dateien** in der Seitenleiste und wähle **Ordner hinzufügen**, oder geh zu **Einstellungen → Lokale Dateien**. Beatra spielt MP3-, AAC/ALAC- (M4A), FLAC-, Ogg-Vorbis-, WAV- und AIFF-Dateien mit demselben Player, Equalizer und derselben Überblendung ab und zeigt sie nach Song, Album oder Künstler. Opus-Dateien können noch nicht abgespielt werden.

Deine Dateien bleiben auf deinem Computer: Dateinamen, Tags und Cover werden nirgendwohin gesendet. Zu Beatra-Playlists hinzufügen oder liken kannst du sie nicht, denn Playlists und Likes liegen in deinem Konto.

## Klang

All das findest du unter **Einstellungen → Audio**.

- **Lautstärke normalisieren** spielt jeden Song ungefähr gleich laut ab, sodass du zwischen den Titeln nicht nachregeln musst.
- **Überblenden** lässt einen Song in den nächsten übergehen, von 0 bis 12 Sekunden. Bei 0 steht dort **Aus (lückenlos)**: Die Songs folgen ohne Pause und ohne Überlappung aufeinander.
- Der **Equalizer** hat 10 Bänder. Wähle eine **Voreinstellung** (**Neutral**, **Bass-Boost**, **Höhen-Boost**, **Gesang**, **Elektronisch**, **Akustisch**) oder stell die Bänder selbst ein – dann springt die Voreinstellung auf **Benutzerdefiniert**. Wenn du Bänder anhebst, senkt Beatra den Gesamtpegel automatisch ab, damit nichts verzerrt. Er ist standardmäßig eingeschaltet (neutral, der Klang bleibt also unverändert), und die Schaltfläche **Equalizer** in der Wiedergabeleiste öffnet denselben Schalter, die Voreinstellungen und die Bänder direkt dort, ohne Umweg über die Einstellungen.

**Tempo (BPM) und Tonart.** Während ein Song läuft, misst Beatra auf deinem Computer sein Tempo und seine Tonart. Dafür werden etwa 30 Sekunden Audio ausgewertet, beginnend nach den ersten 20 Sekunden. Das Ergebnis siehst du in der Ansicht „Läuft gerade“ (zum Beispiel „120 BPM · A-Moll“). An Beatra gehen nur diese Zahlen, niemals Audio. Sie helfen dem Radio und den Empfehlungen, Songs zu finden, die zueinander passen.

Ebenfalls unter **Einstellungen → Audio**: Mit **Ausgabegerät** wählst du, wo der Ton herauskommt (Lautsprecher, Kopfhörer, ein Audio-Interface). Wird das Gerät getrennt, spielt Beatra über den Systemstandard und wechselt zurück, sobald es wieder da ist.

## Aussehen

Unter **Einstellungen → Erscheinungsbild**:

- **Design**: **Dunkel**, **Hell** oder **System** (folgt deinem Computer; das ist die Voreinstellung).
- **Akzentfarbe**: acht Farben oder **Aus dem Cover**, das die Farbe vom Cover des laufenden Songs übernimmt.
- **Kompakte Listen**: niedrigere Songzeilen, damit mehr auf den Bildschirm passen.
- **Cover-Bewegung**: wie sich das große Cover in der Ansicht „Läuft gerade“ bewegt: **Statisch**, **Puls** oder **Leuchten** (beide folgen dem Beat der Musik) oder **Schallplatte** (es dreht sich wie eine Platte, solange Musik läuft). Mit der Funkel-Schaltfläche neben dem Cover wechselst du direkt zwischen ihnen.

## Integrationen

Unter **Einstellungen → Integrationen**:

- **ListenBrainz**: Füge dein Benutzer-Token von listenbrainz.org ein, um festzuhalten, was du hörst. Das Token wird nur im sicheren Anmeldedatenspeicher deines Systems aufbewahrt. **Meine Hörvorgänge senden** kannst du jederzeit ausschalten oder die Verbindung trennen.
- **Last.fm** (sofern angeboten): Klick auf **Verbinden**, erlaube Beatra im Browser auf last.fm, und Beatra scrobbelt, was du hörst (Titel, die länger als 30 Sekunden sind, sobald du die Hälfte oder vier Minuten gehört hast). Nach deinem Last.fm-Passwort wird nie gefragt; der Beatra-Server speichert nur deinen Benutzernamen und einen verschlüsselten Sitzungsschlüssel. **Meine Hörvorgänge scrobbeln** kannst du jederzeit ausschalten oder die Verbindung trennen.
- **Datei „Läuft gerade“**: für OBS und andere Streaming-Apps. Wähle einen Ordner, und Beatra hält dort `now-playing.txt` (in einem Format deiner Wahl, etwa `{artist} - {title}`), `now-playing.json` und das Cover aktuell.
- **Discord**: **Auf Discord anzeigen** in **Einstellungen → Allgemein** zeigt den Song in deinem Discord-Profil, mit einem Button, über den andere ebenfalls auf Beatra mithören können. Bei deinen eigenen Musikdateien steht dort nur, dass du eigene Musik hörst, ohne Dateinamen, außer du schaltest direkt darunter **Auch meine eigenen Dateien anzeigen** ein. Ist die Musik pausiert, wird der Song dort als pausiert angezeigt.

## Offline-Cache

Songs, die du abspielst, werden auf deinem Computer gespeichert, damit sie sofort starten und offline laufen. Unter **Einstellungen → Speicher → Offline-Cache** legst du fest, wie viel Platz dafür verwendet werden darf: 1, 2, 5, 10, 20 oder 50 GB (die größten Stufen hängen von deinem Plan ab). Ist die Grenze erreicht, werden zuerst die Songs entfernt, die du am längsten nicht mehr gehört hast. Egal, welche Größe du wählst: Beatra lässt auf dem Laufwerk immer mindestens 2 GB frei.

Ohne Internetverbindung startet Beatra trotzdem angemeldet und zeigt oben **Du bist offline** an. Songs, die du schon abgespielt hast, und deine eigenen Dateien laufen; Songs, die nicht gespeichert sind, werden übersprungen. Deine Bibliothek, deine Playlists und die Seiten, die du besucht hast, erscheinen so, wie du sie zuletzt gesehen hast, und die Suche durchsucht sie und deine eigenen Dateien. Was du offline hörst, wird mit dem Zeitpunkt gespeichert und deinem Verlauf sowie Last.fm oder ListenBrainz hinzugefügt, sobald die Verbindung wieder da ist (bis zu einer Woche). Für „Gefällt mir“ und Änderungen an Playlists brauchst du eine Verbindung.

Derselbe Bereich zeigt, wie viel belegt ist und wie viele Songs gespeichert sind. **Cache leeren** entfernt alle gespeicherten Songs auf einmal. Sonst ändert sich nichts; die Songs werden beim nächsten Abspielen einfach erneut heruntergeladen.

## Updates

**Automatisch aktualisieren** ist standardmäßig eingeschaltet. Neue Versionen werden im Hintergrund heruntergeladen, vor der Installation anhand der Signatur des Projekts geprüft und beim nächsten Start von Beatra verwendet. Liegt ein Update bereit, kannst du mit **Neu starten** sofort wechseln oder **Später** wählen.

- Zum Ausschalten gehst du zu **Einstellungen → Updates** und deaktivierst **Automatisch aktualisieren**.
- Ist **Automatisch aktualisieren** aus, sagt dir Beatra trotzdem, wenn eine neue Version erschienen ist: **Jetzt aktualisieren** holt sie, **Später** blendet den Hinweis bis zur nächsten Version aus.
- Hast du Beatra über Flatpak, Scoop oder ein Paket deiner Linux-Distribution installiert, kommen die Updates von dort; das steht auch unter **Einstellungen → Updates**.
- **Nach Updates suchen** prüft sofort.
- Schlägt ein Update fehl, zeigt Beatra **Erneut versuchen** und einen Link zur **Downloadseite**, über die du die neueste Version von Hand holen kannst.

## Ankündigungen

Bei einer Störung oder wichtigen Neuigkeiten zeigt Beatra oben im Fenster einen kurzen Hinweis an, manchmal zusätzlich eine Systemmitteilung. Wenn du ihn gelesen hast, kannst du den Hinweis schließen.

## Sprache

Beatra startet in der Sprache deines Computers, sofern sie zu den 30 unterstützten gehört, sonst auf Englisch. Ändern kannst du das unter **Einstellungen → Allgemein → Sprache**. **System** bedeutet: der Sprache des Computers folgen.

## Datenschutz in Kürze

Was deinen Computer verlässt:

- Die Anmeldung, die über beatra.app läuft.
- Deine Aktionen in der Bibliothek und deine Wiedergaben (Likes, Änderungen an Playlists, Hörverlauf) – genau wie beim Webplayer.
- Tempo- und Tonartwerte der Songs, die du hörst.
- Wenn du **Dein Rückblick** öffnest: der Abstand deiner Zeitzone zu UTC, damit deine Lieblingsstunde in deiner Ortszeit angezeigt wird.
- Einmal pro Minute: eine anonyme Installations-ID (ein Zufallswert, nicht mit deinem Konto verknüpft), die App-Version und die Betriebssystemfamilie (Windows, macOS oder Linux). Das dient nur dazu, Installationen zu zählen und zu sehen, wie viele Apps gerade online sind.
- Update-Prüfungen bei GitHub.
- Abfragen nach Ankündigungen, mit App-Version, Betriebssystem und Sprache, damit der passende Hinweis erscheint.

- Nur wenn du es einschaltest: die Songs, die du hörst, an ListenBrainz.
- Wenn du Künstlern folgst: welchen, an beatra.app, um ihre Neuerscheinungen anzuzeigen.
- Nur wenn du Last.fm verbindest: die Songs, die du hörst, über beatra.app an Last.fm.
- Wenn du eine Playlist importierst: ihre Songtitel und Künstler an YouTube, um die Songs zu finden. Beim Import über einen Spotify-, Deezer- oder Apple-Music-Link liest die App die Liste direkt bei diesem Dienst, ganz ohne Konto.

Deine eigenen Musikdateien verlassen nie deinen Computer. Es gibt keine Analyse-Tools von Drittanbietern. Bei kostenlosen Konten kann zwischen den Songs eine kurze Sprachansage kommen; mit Premium gibt es keine. Die vollständige [Datenschutzerklärung](https://beatra.app/privacy) und die [Nutzungsbedingungen](https://beatra.app/terms) findest du auf der Website.

## Premium

Premium kaufst du auf der Website, nicht in der App. **Einstellungen → Konto → Premium holen** öffnet beatra.app. Dein Tarif steht unter **Einstellungen → Konto** neben deinem Namen.

## Fehlerbehebung und häufige Fragen

### Ein Song startet nicht oder bricht ab

Probier einen anderen Song und prüf deine Verbindung. Die Songs stammen aus einer Drittquelle, daher kann ein bestimmter Titel irgendwann nicht mehr verfügbar sein. Passiert es bei demselben Song immer wieder, melde es bitte (siehe unten).

### Die Suche findet nichts

Beatra sucht bei YouTube ohne Anmeldung, und bei manchen Wörtern verlangt YouTube eine Altersprüfung, bevor es Ergebnisse zeigt. Wenn das der Grund sein kann, sagt Beatra es dir. Versuch es mit anderen Wörtern, oder füge den YouTube-Link des Songs ins Suchfeld ein, um ihn abzuspielen.

### „Die Anmeldung wurde nicht abgeschlossen“

Versuch es noch einmal. Achte darauf, dass ein Standardbrowser eingerichtet ist und er sich öffnet, wenn du auf **Weiter mit Discord** klickst. Wurde der Tab geschlossen, nutze **Browser erneut öffnen**.

### Die App startet unter Linux nicht

Beatra braucht WebKitGTK 4.1, das in Ubuntu 22.04, Debian 12, Fedora 36 und neuer enthalten ist. Öffnet sich die App, aber Songs werden nicht abgespielt, installiere die GStreamer-Plugins, zum Beispiel unter Ubuntu oder Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Wo werden meine Daten gespeichert?

Einstellungen und Song-Cache liegen in den App-Datenordnern deines Systems unter dem Namen `app.beatra.desktop`:

| System | Einstellungen | Song-Cache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` und `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Deine Anmeldung liegt im sicheren Anmeldedatenspeicher des Systems: im Schlüsselbund unter macOS, in der Anmeldeinformationsverwaltung unter Windows und im Secret Service (GNOME Keyring oder KWallet) unter Linux.

### Wie entferne ich alles?

1. **Einstellungen → Konto → Abmelden**.
2. **Einstellungen → Speicher → Cache leeren**.
3. Beatra so deinstallieren, wie es auf deinem System üblich ist.
4. Die oben genannten Ordner `app.beatra.desktop` löschen.

### Wie melde ich einen Fehler?

Nutze **Einstellungen → Fehlerbehebung → Problem melden**: Damit öffnet sich ein GitHub-Issue, in dem dein System und die Beatra-Version schon eingetragen sind. Oder leg selbst ein Issue auf [GitHub Issues](https://github.com/umutxyp/beatra-player/issues) an. Gib dein System, die Beatra-Version (steht unter **Einstellungen → Über**) und an, was du kurz vor dem Problem gemacht hast.

Sicherheitsprobleme gehören nicht in öffentliche Issues. Melde sie vertraulich, wie in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) beschrieben.
