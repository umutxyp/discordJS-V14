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

Lade die passende Datei für dein System von der [Releases-Seite](https://github.com/umutxyp/beatra-player/releases/latest) herunter.

| System | Datei |
|---|---|
| Windows | `.exe`-Installer (oder `.msi`, wenn dir das lieber ist) |
| macOS, Apple Silicon (M1 und neuer) | `.dmg` mit `aarch64` im Namen |
| macOS, Intel | `.dmg` mit `x64` im Namen |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) oder `.rpm` (Fedora) |

**macOS.** Die Builds sind möglicherweise noch nicht von Apple notarisiert. Meldet macOS, dass die App nicht geöffnet werden kann, klicke im Ordner „Programme“ mit der rechten Maustaste (oder bei gedrückter Ctrl-Taste) auf Beatra, wähle **Öffnen** und bestätige. Alternativ gehst du zu **Systemeinstellungen → Datenschutz & Sicherheit** und klickst auf **Dennoch öffnen**. Das ist nur einmal nötig.

**Windows.** Zeigt SmartScreen „Der Computer wurde durch Windows geschützt“, klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.

**Linux-AppImage.** Mach die Datei vor dem Start ausführbar:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlists**, **Gefällt mir-Songs** und **Zuletzt gehört** findest du in deiner **Bibliothek**. Playlists legst du auf beatra.app oder in Discord an.
- **Warteschlange**: Bei jedem Song gibt es **Als Nächstes abspielen** und **Zur Warteschlange hinzufügen**. **Zufallswiedergabe** und **Wiederholen** sitzen in der Wiedergabeleiste.
- **Radio**: Ist die Warteschlange leer, spielt das Radio mit Empfehlungen weiter. Du kannst es auch bei einem Song über **Radio starten** beginnen. Es bevorzugt Songs, deren Tempo und Tonart gut an den vorherigen anschließen.
- **Liedtext**: wird angezeigt, wenn es einen gibt, und läuft synchron mit, wo das möglich ist.
- **Läuft gerade**: die Vollbildansicht öffnest du über die Wiedergabeleiste.
- **Miniplayer**: ein kleines Fenster, wenn die Musik nicht im Weg sein soll. Schalte in **Einstellungen → Allgemein** **Miniplayer immer im Vordergrund** ein, damit er über anderen Fenstern bleibt.
- Die **Medientasten** deiner Tastatur funktionieren, ebenso die Wiedergabesteuerung deines Systems (zum Beispiel das Kontrollzentrum unter macOS oder das Medien-Overlay unter Windows).
- **Symbol in Taskleiste / Menüleiste**: Ist **Weiterspielen, wenn das Fenster geschlossen ist** aktiv, läuft die Musik nach dem Schließen des Fensters weiter und Beatra bleibt im Infobereich bzw. in der Menüleiste. Über das Symbol erreichst du **Beatra anzeigen** und **Beatra beenden**.
- **Mitteilungen**: Schalte **Bei Songwechsel eine Mitteilung anzeigen** ein, wenn du bei jedem neuen Song eine sehen möchtest.
- **Beatra bei der Anmeldung öffnen** startet die App zusammen mit deinem Computer.

![Eine Playlist in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Klang

All das findest du unter **Einstellungen → Audio**.

- **Lautstärke normalisieren** spielt jeden Song ungefähr gleich laut ab, sodass du zwischen den Titeln nicht nachregeln musst.
- **Überblenden** lässt einen Song in den nächsten übergehen, von 0 bis 12 Sekunden. Bei 0 steht dort **Aus (lückenlos)**: Die Songs folgen ohne Pause und ohne Überlappung aufeinander.
- Der **Equalizer** hat 10 Bänder. Wähle eine **Voreinstellung** (**Neutral**, **Bass-Boost**, **Höhen-Boost**, **Gesang**, **Elektronisch**, **Akustisch**) oder stell die Bänder selbst ein – dann springt die Voreinstellung auf **Benutzerdefiniert**. Wenn du Bänder anhebst, senkt Beatra den Gesamtpegel automatisch ab, damit nichts verzerrt.

**Tempo (BPM) und Tonart.** Während ein Song läuft, misst Beatra auf deinem Computer sein Tempo und seine Tonart. Dafür werden etwa 30 Sekunden Audio ausgewertet, beginnend nach den ersten 20 Sekunden. Das Ergebnis siehst du in der Ansicht „Läuft gerade“ (zum Beispiel „120 BPM · A-Moll“). An Beatra gehen nur diese Zahlen, niemals Audio. Sie helfen dem Radio und den Empfehlungen, Songs zu finden, die zueinander passen.

## Offline-Cache

Songs, die du abspielst, werden auf deinem Computer gespeichert, damit sie sofort starten und offline laufen. Unter **Einstellungen → Speicher → Offline-Cache** legst du fest, wie viel Platz dafür verwendet werden darf: 1, 2, 5 oder 10 GB. Ist die Grenze erreicht, werden zuerst die Songs entfernt, die du am längsten nicht mehr gehört hast.

Derselbe Bereich zeigt, wie viel belegt ist und wie viele Songs gespeichert sind. **Cache leeren** entfernt alle gespeicherten Songs auf einmal. Sonst ändert sich nichts; die Songs werden beim nächsten Abspielen einfach erneut heruntergeladen.

## Updates

**Automatisch aktualisieren** ist standardmäßig eingeschaltet. Neue Versionen werden im Hintergrund heruntergeladen, vor der Installation anhand der Signatur des Projekts geprüft und beim nächsten Start von Beatra verwendet. Liegt ein Update bereit, kannst du mit **Neu starten** sofort wechseln oder **Später** wählen.

- Zum Ausschalten gehst du zu **Einstellungen → Updates** und deaktivierst **Automatisch aktualisieren**.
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
- Einmal pro Minute: eine anonyme Installations-ID (ein Zufallswert, nicht mit deinem Konto verknüpft), die App-Version und die Betriebssystemfamilie (Windows, macOS oder Linux). Das dient nur dazu, Installationen zu zählen und zu sehen, wie viele Apps gerade online sind.
- Update-Prüfungen bei GitHub.
- Abfragen nach Ankündigungen, mit App-Version, Betriebssystem und Sprache, damit der passende Hinweis erscheint.

Es gibt keine Werbung und keine Analyse-Tools von Drittanbietern. Die vollständige [Datenschutzerklärung](https://beatra.app/privacy) und die [Nutzungsbedingungen](https://beatra.app/terms) findest du auf der Website.

## Premium

Premium kaufst du auf der Website, nicht in der App. **Einstellungen → Konto → Premium holen** öffnet beatra.app. Dein Tarif steht unter **Einstellungen → Konto** neben deinem Namen.

## Fehlerbehebung und häufige Fragen

### Ein Song startet nicht oder bricht ab

Probier einen anderen Song und prüf deine Verbindung. Die Songs stammen aus einer Drittquelle, daher kann ein bestimmter Titel irgendwann nicht mehr verfügbar sein. Passiert es bei demselben Song immer wieder, melde es bitte (siehe unten).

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

Leg ein Issue auf [GitHub Issues](https://github.com/umutxyp/beatra-player/issues) an. Gib dein System, die Beatra-Version (steht unter **Einstellungen → Über**) und an, was du kurz vor dem Problem gemacht hast.

Sicherheitsprobleme gehören nicht in öffentliche Issues. Melde sie vertraulich, wie in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) beschrieben.
