# Användarguide för Beatra

Den här guiden går igenom hur du installerar Beatra, loggar in och hittar de inställningar du troligen letar efter. Text i **fetstil** är exakt de ord du ser i appen.

## Vad Beatra är

Beatra är skrivbordsappen för ditt bibliotek på [Beatra](https://beatra.app). Dina spellistor, gillade låtar, lyssningshistorik och radio är desamma som du använder på webben och i Discord.

Den stora skillnaden mot webbspelaren: låtar du spelar sparas på datorn. Det ger högre kvalitet, uppspelning som startar direkt, och låtar du redan har lyssnat på fungerar även när du är offline.

Beatra fungerar på:

- Windows 10 och 11
- macOS 10.14.6 (Mojave) eller senare
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 eller senare (allt som har WebKitGTK 4.1)

![Beatras startsida](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installation

Ladda ner Beatra från [beatra.app/desktop](https://beatra.app/desktop): knappen där väljer rätt fil för din dator. Vill du hellre välja en fil själv finns alla på [sidan Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| System | Fil |
|---|---|
| Windows | `.exe`-installerare (eller `.msi` om du föredrar det) |
| macOS, Apple silicon (M1 och senare) | `.dmg` med `arm64` i namnet |
| macOS, Intel | `.dmg` med `x64` i namnet |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) eller `.rpm` (Fedora) |

**macOS.** Beatra är signerad och notariserad av Apple: öppna `.dmg`-filen, dra Beatra till Program och starta den som vilken app som helst.

**Windows.** Om SmartScreen varnar att Windows har skyddat datorn klickar du på ”Mer information” och sedan ”Kör ändå”.

**Linux AppImage.** Gör filen körbar innan du startar den:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Logga in

1. Klicka på **Fortsätt med Discord**. Webbläsaren öppnas på beatra.app.
2. Godkänn inloggningen där.
3. Gå tillbaka till Beatra. Appen känner av inloggningen av sig själv.

Inloggningen sker på beatra.app i webbläsaren, så ditt Discord-lösenord når aldrig appen.

Om du stänger fliken i webbläsaren eller trycker på Avbryt på webbplatsen slutar Beatra vänta och talar om vad som hände. Appen blir inte stående och väntar i all evighet. Om fliken stängdes av misstag använder du **Öppna webbläsaren igen** i appen. Du kan också trycka på **Avbryt** i appen när som helst.

För att logga ut öppnar du **Inställningar → Konto** och klickar på **Logga ut**. Om du loggar ut från alla enheter på webbplatsen loggas även skrivbordsappen ut.

![Välkomstskärmen med knappen Fortsätt med Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Spela musik

- **Sök** hittar låtar och artister. Du kan också skriva en stämning, till exempel ”nattlig bilfärd i regnet”.
- **Spellistor**, **Gillade låtar** och **Nyligen spelat** finns i ditt **Bibliotek**. Skapa en spellista med **+** bredvid **Dina spellistor** i sidofältet (eller på beatra.app och i Discord – det är samma spellistor). I en spellista kan du sortera genom att klicka på en kolumnrubrik, skriva i **Filtrera**, markera flera låtar (Skift-klicka eller Ctrl/⌘-klicka) och dra låtarna i dina egna spellistor till en ny ordning. Dra låtar till en spellista i sidofältet för att lägga till dem där.
- **Kö**: använd **Spela härnäst** eller **Lägg till i kön** på valfri låt. Öppna kön från spelarfältet: där ser du **Näst på tur i kön** (det du har lagt till), **Näst på tur från** listan du startade, **Autouppspelning** och **Historik** för den här sessionen. Dra i låtarna för att ändra ordningen. **Blanda** och **Upprepa** finns i spelarfältet.
- **Spelas från**: kön och Spelas nu visar var musiken kommer ifrån (en spellista, en artist, en mix eller en sökning); klicka på det för att gå tillbaka dit.
- **Radio**: när kön tar slut fortsätter radion med rekommendationer. Du kan också starta den från en låt med **Starta radio**. Den föredrar låtar vars tempo och tonart följer naturligt på den föregående.
- **Låttext**: visas för låtar som har det, tidssynkad där det finns. Klicka på en rad för att hoppa dit i låten. Om texten ligger före eller efter kan du flytta den för just den låten med **Synk** (−0,5 s / +0,5 s, eller tangenterna **[** och **]**).
- **Spelas nu**: öppna helfönstervyn från spelarfältet.
- **Minispelare**: ett litet fönster för när du vill ha musiken ur vägen; den visar också raden som sjungs just nu. Slå på **Håll minispelaren överst** under **Inställningar → Allmänt** så ligger den ovanför andra fönster.
- **Insomningstimer**: månknappen i spelarfältet stoppar musiken efter 15 till 90 minuter eller när låten är slut, och tonar ut den mjukt.
- **Kortkommandon**: tryck på ⌘/ (macOS) eller Ctrl+/ (Windows, Linux) för att se alla. Med **Globala kortkommandon** under **Inställningar → Allmänt** kan du spela, pausa och hoppa mellan låtar medan en annan app ligger överst.
- **Följ artister**: tryck på **Följ** på en artists sida. **Följer** i sidofältet listar dem med deras nya album, singlar och EP-skivor, **Nytt från artister du följer** visas på Hem, och Beatra visar en samlad notis när något nytt kommer ut (stäng av den under **Inställningar → Allmänt**: **Visa en notis när artister du följer släpper något nytt**).
- **Länkar från webbplatsen**: på beatra.app öppnar **Öppna i Beatra Desktop** på en låt-, artist- eller spellistesida den i appen.
- **Medieknapparna** på tangentbordet fungerar, liksom systemets egna uppspelningskontroller (till exempel Kontrollcenter på macOS eller mediepanelen i Windows).
- **Ikon i systemfältet / menyraden**: när **Fortsätt spela när fönstret stängs** är på fortsätter musiken när du stänger fönstret, och Beatra ligger kvar i systemfältet eller menyraden. Använd **Visa Beatra** eller **Avsluta Beatra** från ikonen.
- **Notiser**: slå på **Visa en notis när låten byts** om du vill få en för varje ny låt.
- **Öppna Beatra vid inloggning** startar appen tillsammans med datorn.

![En spellista i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Din sammanställning

Öppna **Din sammanställning** i sidofältet och välj **Senaste 30 dagarna** eller **Senaste 12 månaderna** för att se vad du har lyssnat på: minuter lyssnat, uppspelningar, olika låtar, din favorittimme (i datorns tidszon), dina toppartister och dina topplåtar. Klicka på en artist för att öppna artistens sida, spela en låt eller spela alla med **Spela**. Beatra sparar ett års lyssningshistorik, så för ett nyare konto börjar siffrorna på kontots första dag, vilket sidan också talar om.

Under **Sammanfattningar** kan du skapa en sammanfattning: en story om dina senaste 90 dagar med några rader om din smak skrivna av AI, precis som på beatra.app. **Öppna** visar den på webbplatsen och **Kopiera länk** kopierar adressen så att du kan dela den. Sammanfattningar är offentliga länkar: alla som har länken kan se dem. Med Premium kan du göra dem privata (**Gör privat**, eller **Privat** innan du skapar en). **Ta bort** raderar en, och länken slutar fungera. Hur många du kan skapa beror på din plan.

## Bjud in vänner

Under **Inställningar → Konto → Bjud in vänner** hittar du din egen inbjudningslänk (beatra.app/desktop?invite=…). Välj **Kopiera länk** och skicka den till en vän. När någon loggar in i Beatra på sin dator för första gången efter att ha öppnat din länk räknas personen under **Vänner som gått med**; **Lyssnar fortfarande** räknar dem som fortfarande använder appen en vecka senare. Bara de här siffrorna visas: du ser inte vem som har gått med, och det finns ingen belöning för att bjuda in.

## Importera spellistor från andra appar

Klicka på **Importera spellista** (bredvid **+** under **Dina spellistor**, på sidan **Spellistor** eller i **Sök**) och klistra sedan in en länk eller välj en fil:

- **YouTube och YouTube Music**: klistra in spellistans länk. Offentliga och olistade spellistor fungerar.
- **Spotify, Deezer och Apple Music**: klistra in länken till en spellista eller ett album (**Dela → Kopiera länk**). Spellistan måste vara offentlig. Via en länk visar Spotify bara de första 100 låtarna i en spellista; använd en fil för en längre (se nedan).
- **Spotify**: exportera en spellista som CSV med **Exportify**, eller använd filerna `Playlist1.json` / `YourLibrary.json` från dina Spotify-kontodata. Båda länkarna finns i dialogrutan.
- **Apple Music och iTunes**: exportera en spellista (som text eller XML) från Musik-appen på en dator och välj den filen.
- **Andra appar**: M3U/M3U8-filer och vanlig text med en ”Artist - Titel” per rad.

Beatra letar upp varje låt på din dator och visar resultatet. Gå igenom låtarna under **Att granska**, välj rätt version eller ta bort låten, och spara sedan allt som en ny spellista, lägg till det i en av dina egna eller välj bara **Spela nu**. Ingenting sparas förrän du väljer det.

## Dina egna musikfiler

Öppna **Lokala filer** i sidofältet och välj **Lägg till mapp**, eller gå till **Inställningar → Lokala filer**. Beatra spelar MP3-, AAC/ALAC- (M4A), FLAC-, Ogg Vorbis-, WAV- och AIFF-filer med samma spelare, equalizer och crossfade, och visar dem per låt, album eller artist. Opus-filer kan inte spelas än.

Dina filer stannar på din dator: deras namn, taggar och omslag skickas aldrig någonstans. De kan inte läggas till i Beatra-spellistor eller gillas, eftersom spellistor och gillamarkeringar sparas på ditt konto.

## Ljud

Allt detta finns under **Inställningar → Ljud**.

- **Normalisera volymen** spelar alla låtar med ungefär samma ljudstyrka, så att du slipper ändra volymen mellan spåren.
- **Crossfade** tonar över från en låt till nästa, mellan 0 och 12 sekunder. På 0 står det **Av (sömlöst)**: låtarna följer direkt på varandra utan paus och utan överlapp.
- **Equalizer** har 10 band. Välj en **Förinställning** (**Platt**, **Mer bas**, **Mer diskant**, **Sång**, **Elektroniskt**, **Akustiskt**) eller dra i banden själv, så byts förinställningen till **Anpassad**. När du höjer band sänker Beatra den totala nivån automatiskt så att ljudet inte förvrängs. Den är på som standard (platt, så ljudet lämnas som det är), och knappen **Equalizer** i spelarfältet öppnar samma reglage, förinställningar och band direkt där, utan att du behöver gå till Inställningar.

**Tempo (BPM) och tonart.** Medan en låt spelas mäter Beatra dess tempo och tonart på din dator. Analysen använder ungefär 30 sekunder ljud, med start efter de första 20 sekunderna. Resultatet visas i vyn Spelas nu (till exempel ”120 BPM · A-moll”). Bara dessa siffror skickas till Beatra, aldrig något ljud, och de hjälper radion och rekommendationerna att välja låtar som passar ihop.

Också under **Inställningar → Ljud**: **Ljudutgång** väljer vart ljudet ska (högtalare, hörlurar, ett ljudkort). Om enheten kopplas från spelar Beatra via systemets standardenhet och byter tillbaka när den är ansluten igen.

## Utseende

Under **Inställningar → Utseende**:

- **Tema**: **Mörkt**, **Ljust** eller **System** (följer datorn; det är standard).
- **Accentfärg**: åtta färger, eller **Från omslaget**, som tar färgen från omslaget till låten som spelas.
- **Kompakta listor**: lägre låtrader, så att fler får plats på skärmen.
- **Omslagsrörelse**: hur det stora omslaget rör sig i vyn Spelas nu: **Stilla**, **Puls** eller **Glöd** (båda följer musikens takt) eller **Skiva** (det snurrar som en vinylskiva medan musiken spelas). Med gnistknappen bredvid omslaget växlar du mellan dem.

## Integrationer

Under **Inställningar → Integrationer**:

- **ListenBrainz**: klistra in din användartoken från listenbrainz.org för att spara en logg över det du lyssnar på. Token sparas bara i systemets säkra lagring för inloggningsuppgifter. Du kan när som helst stänga av **Skicka mina lyssningar** eller koppla från.
- **Last.fm** (när det erbjuds): tryck på **Anslut** och godkänn Beatra på last.fm i webbläsaren, så scrobblar Beatra det du lyssnar på (spår längre än 30 sekunder, när du har hört hälften eller fyra minuter). Du blir aldrig ombedd att ange ditt Last.fm-lösenord; Beatras server sparar bara ditt användarnamn och en krypterad sessionsnyckel. Du kan när som helst stänga av **Scrobbla mina lyssningar** eller koppla från.
- **Fil för Spelas nu**: för OBS och andra streamingappar. Välj en mapp, så håller Beatra `now-playing.txt` (i ett format du bestämmer, till exempel `{artist} - {title}`), `now-playing.json` och omslaget uppdaterade där.
- **Discord**: **Visa på Discord** under **Inställningar → Allmänt** visar låten på din Discord-profil, med en knapp så att andra också kan lyssna på Beatra. Dina egna musikfiler visas där bara som att du lyssnar på din egen musik, utan filnamn, om du inte slår på **Visa även mina egna filer** precis nedanför. När musiken är pausad visas låten som pausad.

## Offlinecache

Låtar du spelar sparas på datorn så att de startar direkt och kan spelas offline. Under **Inställningar → Lagring → Offlinecache** väljer du hur mycket utrymme som får användas: 1, 2, 5, 10, 20 eller 50 GB (de största storlekarna beror på ditt abonnemang). När gränsen är nådd tas de låtar som spelades för längst tid sedan bort först. Oavsett vilken storlek du väljer lämnar Beatra alltid minst 2 GB ledigt på disken.

Utan internetanslutning startar Beatra ändå, fortfarande inloggad, och visar **Du är offline** högst upp. Låtar du har spelat tidigare och dina egna filer spelas; låtar som inte är sparade hoppas över. Ditt bibliotek, dina spellistor och sidorna du har besökt visas som när du såg dem senast, och sökningen letar i dem och i dina egna filer. Det du spelar offline sparas med tidpunkten och läggs till i din historik och på Last.fm eller ListenBrainz när anslutningen är tillbaka (upp till en vecka). För att gilla låtar och ändra spellistor behövs anslutning.

Samma avsnitt visar hur mycket som används och hur många låtar som är sparade. **Rensa cache** tar bort alla sparade låtar på en gång. Inget annat påverkas; låtarna laddas helt enkelt ner igen nästa gång du spelar dem.

## Uppdateringar

**Uppdatera automatiskt** är på som standard. Nya versioner laddas ner i bakgrunden, kontrolleras mot projektets signatur innan de installeras och börjar användas nästa gång Beatra startar. När en uppdatering är klar kan du trycka på **Starta om** för att använda den direkt, eller **Senare**.

- För att stänga av detta går du till **Inställningar → Uppdateringar** och slår av **Uppdatera automatiskt**.
- Med **Uppdatera automatiskt** avstängt säger Beatra ändå till när en ny version finns: **Uppdatera nu** hämtar den, **Senare** döljer meddelandet till nästa version.
- Har du installerat Beatra via Flatpak, Scoop eller din Linuxdistributions paket kommer uppdateringarna därifrån, och det står under **Inställningar → Uppdateringar**.
- **Sök efter uppdateringar** kontrollerar direkt.
- Om en uppdatering misslyckas visar Beatra **Försök igen** och en länk till **Nedladdningssida**, där du kan hämta den senaste versionen manuellt.

## Meddelanden

Vid ett avbrott eller viktiga nyheter visar Beatra ett kort meddelande högst upp i fönstret. Ibland kommer även en systemnotis. Du kan stänga meddelandet när du har läst det.

## Språk

Beatra startar på datorns språk om det är något av de 30 språk som stöds, annars på engelska. För att byta öppnar du **Inställningar → Allmänt → Språk**. **System** betyder ”följ datorns språk”.

## Integritet i korthet

Det här lämnar din dator:

- Inloggningen, som går via beatra.app.
- Det du gör i biblioteket och det du spelar (gillamarkeringar, ändringar i spellistor, lyssningshistorik), precis som i webbspelaren.
- Tempo- och tonartsvärden för låtar du spelar.
- När du öppnar **Din sammanställning**: din tidszons skillnad mot UTC, så att din favorittimme visas i din egen tid.
- En gång i minuten: ett anonymt installations-ID (ett slumpmässigt värde som inte är kopplat till ditt konto), appens version och typ av operativsystem (Windows, macOS eller Linux). Det används bara för att räkna installationer och hur många appar som är online.
- Uppdateringskontroller mot GitHub.
- Kontroller av meddelanden, som innehåller appversion, operativsystem och språk så att rätt meddelande visas.

- Bara om du slår på det: låtarna du lyssnar på, till ListenBrainz.
- När du följer artister: vilka, till beatra.app, för att visa deras nya släpp.
- Bara om du ansluter Last.fm: låtarna du lyssnar på, via beatra.app till Last.fm.
- När du importerar en spellista: dess låttitlar och artister, till YouTube, för att hitta låtarna. När du importerar från en länk från Spotify, Deezer eller Apple Music läser appen listan direkt från tjänsten, utan konto.

Dina egna musikfiler lämnar aldrig din dator. Det finns ingen analys från tredje part. Med ett gratiskonto kan du höra ett kort röstmeddelande mellan låtarna; med Premium hörs inga. Läs hela [integritetspolicyn](https://beatra.app/privacy) och [användarvillkoren](https://beatra.app/terms).

## Premium

Premium köps på webbplatsen, inte i appen. **Inställningar → Konto → Skaffa Premium** öppnar beatra.app. Din plan visas under **Inställningar → Konto** bredvid ditt namn.

## Felsökning och vanliga frågor

### En låt spelas inte eller stannar halvvägs

Prova en annan låt och kontrollera anslutningen. Låtarna kommer från en tredjepartskälla, så en viss låt kan bli otillgänglig. Om det händer om och om igen med samma låt får du gärna rapportera det (se nedan).

### En sökning hittar ingenting

Beatra söker på YouTube utan inloggning, och för vissa ord kräver YouTube en ålderskontroll innan resultaten visas. När det kan vara orsaken säger Beatra det. Testa andra ord, eller klistra in låtens YouTube-länk i sökfältet för att spela den.

### ”Inloggningen slutfördes inte”

Försök igen. Kontrollera att du har en standardwebbläsare inställd och att den öppnas när du klickar på **Fortsätt med Discord**. Om fliken stängdes använder du **Öppna webbläsaren igen**.

### Appen startar inte på Linux

Beatra behöver WebKitGTK 4.1, som ingår i Ubuntu 22.04, Debian 12, Fedora 36 och senare. Om appen öppnas men låtarna inte spelas installerar du GStreamer-pluginen, till exempel på Ubuntu eller Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Var sparas mina data?

Inställningar och låtcache sparas i systemets mappar för appdata, under namnet `app.beatra.desktop`:

| System | Inställningar | Låtcache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` och `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Inloggningen sparas i systemets säkra lagring för inloggningsuppgifter: Nyckelringen på macOS, Autentiseringshanteraren på Windows och Secret Service (GNOME Keyring eller KWallet) på Linux.

### Hur tar jag bort allt?

1. **Inställningar → Konto → Logga ut**.
2. **Inställningar → Lagring → Rensa cache**.
3. Avinstallera Beatra på det sätt som gäller för ditt system.
4. Radera mapparna `app.beatra.desktop` som listas ovan.

### Hur rapporterar jag en bugg?

Använd **Inställningar → Felsökning → Rapportera ett problem**: då öppnas ett GitHub-ärende där ditt system och din Beatra-version redan är ifyllda. Eller skapa ett ärende själv på [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Ange ditt system, Beatra-versionen (visas under **Inställningar → Om**) och vad du gjorde innan problemet uppstod.

Säkerhetsproblem ska inte rapporteras i offentliga ärenden. Rapportera dem privat enligt [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
