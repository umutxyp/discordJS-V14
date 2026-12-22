# Guide d'utilisation de Beatra

Ce guide explique comment installer Beatra, te connecter et trouver les réglages qu'on cherche le plus souvent. Les libellés en **gras** sont exactement ceux affichés dans l'application.

## Qu'est-ce que Beatra ?

Beatra est l'application de bureau de ta bibliothèque [Beatra](https://beatra.app). Tes playlists, tes titres likés, ton historique d'écoute et la radio sont les mêmes que sur le web et sur Discord.

La grande différence avec le lecteur web : les titres que tu écoutes sont conservés sur ton ordinateur. Résultat, une meilleure qualité, une lecture qui démarre tout de suite, et les morceaux déjà écoutés continuent de fonctionner hors ligne.

Beatra fonctionne sur :

- Windows 10 et 11
- macOS 10.14.6 (Mojave) ou plus récent
- Linux : Ubuntu 22.04, Debian 12, Fedora 36 ou plus récent (toute distribution avec WebKitGTK 4.1)

![L'écran d'accueil de Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installation

Télécharge Beatra sur [beatra.app/desktop](https://beatra.app/desktop) : le bouton de cette page choisit le bon fichier pour ton ordinateur. Si tu préfères choisir un fichier toi-même, ils sont tous sur la [page des versions](https://github.com/umutxyp/beatra-player/releases/latest) :

| Système | Fichier |
|---|---|
| Windows | Programme d'installation `.exe` (ou `.msi` si tu préfères) |
| macOS, Apple silicon (M1 et suivants) | `.dmg` avec `arm64` dans le nom |
| macOS, Intel | `.dmg` avec `x64` dans le nom |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) ou `.rpm` (Fedora) |

**macOS.** Beatra est signée et notariée par Apple : ouvre le `.dmg`, fais glisser Beatra dans Applications et lance-la comme n'importe quelle autre application.

**Windows.** Si SmartScreen affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

**AppImage sous Linux.** Rends le fichier exécutable avant de le lancer :

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Connexion

1. Clique sur **Continuer avec Discord**. Ton navigateur s'ouvre sur beatra.app.
2. Valide la connexion sur cette page.
3. Reviens dans Beatra. L'application récupère la connexion d'elle-même.

La connexion se fait sur beatra.app, dans ton navigateur : ton mot de passe Discord n'arrive donc jamais jusqu'à l'application.

Si tu fermes l'onglet du navigateur ou que tu cliques sur Annuler sur le site, Beatra arrête d'attendre et t'indique ce qui s'est passé, au lieu de rester bloquée. Si l'onglet a été fermé par erreur, utilise **Rouvrir le navigateur** dans l'application. Tu peux aussi cliquer sur **Annuler** dans l'application à tout moment.

Pour te déconnecter, ouvre **Paramètres → Compte** et clique sur **Se déconnecter**. Si tu te déconnectes de tous les appareils depuis le site, l'application de bureau est déconnectée aussi.

![L'écran d'accueil avec le bouton Continuer avec Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Écouter de la musique

- **Rechercher** trouve des titres et des artistes. Tu peux aussi taper une ambiance, par exemple « balade nocturne sous la pluie ».
- **Playlists**, **Titres likés** et **Écoutés récemment** se trouvent dans ta **Bibliothèque**. Pour créer une playlist, clique sur **+** à côté de **Tes playlists** dans la barre latérale (tu peux aussi le faire sur beatra.app et dans Discord : ce sont les mêmes playlists). Dans une playlist, tu peux trier en cliquant sur l'en-tête d'une colonne, taper du texte dans **Filtrer**, sélectionner plusieurs titres (Maj-clic ou Ctrl/⌘-clic) et faire glisser les titres de tes propres playlists pour changer leur ordre. Pour ajouter des titres à une playlist, fais-les glisser sur elle dans la barre latérale.
- **File d'attente** : sur n'importe quel titre, utilise **Lire ensuite** ou **Ajouter à la file d'attente**. Ouvre la file d'attente depuis la barre de lecture : elle affiche **À suivre dans la file** (ce que tu as ajouté), **À suivre dans** (la liste que tu as lancée), **Lecture automatique** et l'**Historique** de cette session. Fais glisser les titres pour changer leur ordre. **Lecture aléatoire** et **Répéter** sont dans la barre de lecture.
- **Lecture depuis** : la file d'attente et la vue En cours de lecture indiquent d'où vient la musique (une playlist, un artiste, un mix ou une recherche) ; clique dessus pour y revenir.
- **Radio** : quand la file d'attente est vide, la radio prend le relais avec des recommandations. Tu peux aussi la lancer depuis un titre avec **Lancer la radio**. Elle privilégie les morceaux dont le tempo et la tonalité s'enchaînent bien avec le précédent.
- **Paroles** : affichées pour les titres qui en ont, synchronisées avec la musique quand c'est possible. Clique sur une ligne pour aller directement à ce passage. Si les paroles sont en avance ou en retard, utilise **Synchro** (−0,5 s / +0,5 s, ou les touches **[** et **]**) pour les décaler sur ce titre.
- **En cours de lecture** : ouvre la vue plein écran depuis la barre de lecture.
- **Mini-lecteur** : une petite fenêtre quand tu veux garder la musique discrète ; elle affiche aussi la ligne des paroles en train d'être chantée. Active **Garder le mini-lecteur au premier plan** dans **Paramètres → Général** pour qu'il reste au-dessus des autres fenêtres.
- **Minuteur de mise en veille** : le bouton en forme de lune, dans la barre de lecture, arrête la musique au bout de 15 à 90 minutes ou à la fin du titre, avec un fondu en douceur.
- **Raccourcis clavier** : appuie sur ⌘/ (macOS) ou Ctrl+/ (Windows, Linux) pour les voir tous. Avec **Raccourcis globaux**, dans **Paramètres → Général**, tu peux lancer la lecture, mettre en pause et passer au titre suivant même quand une autre application est au premier plan.
- **Suivre des artistes** : appuie sur **Suivre** sur la page d'un artiste. **Artistes suivis**, dans la barre latérale, les liste avec leurs nouveaux albums, singles et EP, **Nouveautés des artistes que tu suis** apparaît sur l'Accueil, et Beatra affiche une seule notification quand quelque chose de nouveau sort (tu peux la désactiver dans **Paramètres → Général** : **Afficher une notification quand un artiste que tu suis sort quelque chose de nouveau**).
- **Liens depuis le site** : sur beatra.app, le bouton **Ouvrir dans Beatra Desktop** de la page d'un titre, d'un artiste ou d'une playlist l'ouvre directement dans l'application.
- Les **touches multimédias** du clavier fonctionnent, tout comme les commandes de lecture du système (par exemple le Centre de contrôle sur macOS ou l'overlay multimédia sur Windows).
- **Icône dans la zone de notification / barre des menus** : si **Continuer la lecture quand la fenêtre est fermée** est activé, fermer la fenêtre n'arrête pas la musique et Beatra reste dans la zone de notification ou la barre des menus. Depuis l'icône, tu peux choisir **Afficher Beatra** ou **Quitter Beatra**.
- **Notifications** : active **Afficher une notification à chaque changement de titre** si tu en veux une à chaque nouveau morceau.
- **Ouvrir Beatra à l'ouverture de session** lance l'application au démarrage de ton ordinateur.

![Une playlist dans Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Ton bilan d'écoute

Ouvre **Ton bilan d'écoute** dans la barre latérale pour voir tes écoutes sur les **30 derniers jours** ou les **12 derniers mois** : minutes écoutées, lectures, titres différents, ton heure préférée (dans le fuseau horaire de ton ordinateur), tes artistes et tes titres les plus écoutés. Clique sur un artiste pour ouvrir sa page, lance un titre, ou écoute-les tous avec **Lecture**. Beatra conserve un an d'historique d'écoute : pour un compte plus récent, les chiffres commencent à son premier jour, ce que la page t'indique.

Sous **Résumés**, tu peux créer un résumé : une story de tes 90 derniers jours avec quelques lignes sur tes goûts écrites par une IA, comme sur beatra.app. **Ouvrir** l'affiche sur le site et **Copier le lien** copie son adresse pour le partager. Les résumés sont des liens publics : toute personne qui a le lien peut les voir. Avec Premium, tu peux les rendre privés (**Rendre privé**, ou **Privé** avant d'en créer un). **Supprimer** en efface un, et son lien cesse de fonctionner. Le nombre de résumés que tu peux créer dépend de ton abonnement.

## Inviter des amis

Dans **Paramètres → Compte → Inviter des amis**, tu trouves ton propre lien d'invitation (beatra.app/desktop?invite=…). Utilise **Copier le lien** et envoie-le à un ami. Quand quelqu'un se connecte à Beatra sur son ordinateur pour la première fois après avoir ouvert ton lien, il est compté dans **Amis inscrits** ; **Écoutent toujours** compte ceux qui utilisent encore l'application une semaine plus tard. Seuls ces chiffres sont affichés : tu ne vois pas qui s'est inscrit, et inviter ne rapporte aucune récompense.

## Importer des playlists depuis d'autres applications

Clique sur **Importer une playlist** (à côté de **+** sous **Tes playlists**, sur la page **Playlists** ou dans **Rechercher**), puis colle un lien ou choisis un fichier :

- **YouTube et YouTube Music** : colle le lien de la playlist. Les playlists publiques et non répertoriées fonctionnent.
- **Spotify, Deezer et Apple Music** : colle le lien d'une playlist ou d'un album (« Partager → Copier le lien »). La playlist doit être publique. Par lien, Spotify ne donne que les 100 premiers titres d'une playlist : pour une playlist plus longue, utilise un fichier (voir ci-dessous).
- **Spotify** : exporte une playlist en CSV avec **Exportify**, ou utilise les fichiers `Playlist1.json` / `YourLibrary.json` de tes données de compte Spotify. La fenêtre d'import contient les deux liens.
- **Apple Music et iTunes** : exporte une playlist (en texte ou en XML) depuis l'app Musique sur un ordinateur, puis choisis ce fichier.
- **Autres applis** : fichiers M3U/M3U8 et texte brut avec un « Artiste - Titre » par ligne.

Beatra retrouve chaque titre directement depuis ton ordinateur et te montre le résultat. Vérifie les titres de la section **À vérifier**, choisis la bonne version ou retire le titre, puis enregistre le tout comme nouvelle playlist, ajoute-le à l'une des tiennes ou clique simplement sur **Écouter maintenant**. Rien n'est enregistré tant que tu ne l'as pas décidé.

## Tes propres fichiers musicaux

Ouvre **Fichiers locaux** dans la barre latérale et choisis **Ajouter un dossier**, ou va dans **Paramètres → Fichiers locaux**. Beatra lit les fichiers MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV et AIFF avec le même lecteur, le même égaliseur et le même fondu enchaîné, et les classe par titre, album ou artiste. Les fichiers Opus ne peuvent pas encore être lus.

Tes fichiers restent sur ton ordinateur : leurs noms, leurs tags et leurs pochettes ne sont jamais envoyés nulle part. Ils ne peuvent pas être ajoutés aux playlists Beatra ni likés, car playlists et likes sont enregistrés sur ton compte.

## Son

Tout se trouve dans **Paramètres → Audio**.

- **Normaliser le volume** joue chaque titre à un niveau sonore comparable, pour ne pas avoir à toucher au volume entre deux morceaux.
- **Fondu enchaîné** fait passer un titre au suivant en douceur, de 0 à 12 secondes. À 0, l'option affiche **Désactivé (sans blanc)** : les titres s'enchaînent sans silence et sans chevauchement.
- L'**Égaliseur** a 10 bandes. Choisis un **Préréglage** (**Neutre**, **Basses renforcées**, **Aigus renforcés**, **Voix**, **Électronique**, **Acoustique**) ou règle les bandes toi-même, ce qui fait passer le préréglage sur **Personnalisé**. Quand tu montes des bandes, Beatra baisse automatiquement le niveau général pour éviter la distorsion. Il est activé par défaut (en neutre, il laisse donc le son tel quel), et le bouton **Égaliseur** de la barre de lecture ouvre directement le même interrupteur, les préréglages et les bandes, sans passer par les Paramètres.

**Tempo (BPM) et tonalité.** Pendant la lecture d'un titre, Beatra mesure son tempo et sa tonalité sur ton ordinateur. Il analyse environ 30 secondes d'audio, à partir de la 20e seconde. Le résultat s'affiche dans la vue En cours de lecture (par exemple « 120 BPM · A mineur »). Seuls ces chiffres sont envoyés à Beatra, jamais l'audio ; ils aident la radio et les recommandations à choisir des titres qui vont bien ensemble.

Toujours dans **Paramètres → Audio** : **Sortie audio** choisit où va le son (haut-parleurs, casque, interface audio). Si cet appareil est débranché, Beatra passe sur la sortie par défaut du système et y revient dès qu'il est rebranché.

## Apparence

Dans **Paramètres → Apparence** :

- **Thème** : **Sombre**, **Clair** ou **Système** (suit le réglage de ton ordinateur ; c'est le choix par défaut).
- **Couleur d'accentuation** : huit couleurs, ou **Selon la pochette**, qui reprend la couleur de la pochette du titre en cours.
- **Listes compactes** : des lignes de titres moins hautes, pour en afficher davantage à l'écran.
- **Animation de la pochette** : la façon dont la grande pochette bouge dans la vue En cours de lecture : **Fixe**, **Pulsation** ou **Halo** (tous deux suivent le rythme de la musique) ou **Vinyle** (elle tourne comme un disque pendant la lecture). Le bouton étincelle à côté de la pochette permet de passer de l'une à l'autre.

## Intégrations

Dans **Paramètres → Intégrations** :

- **ListenBrainz** : colle ton jeton utilisateur de listenbrainz.org pour garder une trace de ce que tu écoutes. Le jeton est conservé uniquement dans le gestionnaire d'identifiants sécurisé du système. Tu peux désactiver **Envoyer mes écoutes** à tout moment, ou te déconnecter.
- **Last.fm** (quand c'est proposé) : appuie sur **Connecter**, autorise Beatra sur last.fm dans ton navigateur, et Beatra scrobble ce que tu écoutes (les morceaux de plus de 30 secondes, une fois que tu en as écouté la moitié ou quatre minutes). Ton mot de passe Last.fm n'est jamais demandé ; le serveur de Beatra ne garde que ton nom d'utilisateur et une clé de session chiffrée. Tu peux désactiver **Scrobbler mes écoutes** à tout moment, ou te déconnecter.
- **Fichier « En cours de lecture »** : pour OBS et les autres logiciels de streaming. Choisis un dossier et Beatra y tient à jour `now-playing.txt` (dans un format que tu définis, par exemple `{artist} - {title}`), `now-playing.json` et la pochette.
- **Discord** : avec **Afficher sur Discord**, dans **Paramètres → Général**, le titre en cours apparaît sur ton profil Discord, avec un bouton qui permet aux autres de l'écouter aussi sur Beatra. Quand tu écoutes tes propres fichiers audio, on voit seulement que tu écoutes ta propre musique, sans le nom des fichiers, sauf si tu actives **Afficher aussi mes propres fichiers**, juste en dessous. Quand la musique est en pause, le titre y apparaît comme en pause.

## Cache hors ligne

Les titres que tu écoutes sont stockés sur ton ordinateur pour démarrer instantanément et fonctionner hors ligne. Dans **Paramètres → Stockage → Cache hors ligne**, tu choisis l'espace qu'ils peuvent occuper : 1, 2, 5, 10, 20 ou 50 Go (les plus grandes tailles dépendent de ton abonnement). Une fois la limite atteinte, les titres écoutés il y a le plus longtemps sont supprimés en premier. Quelle que soit la taille choisie, Beatra laisse toujours au moins 2 Go libres sur le disque.

Sans connexion internet, Beatra s'ouvre quand même, toujours connecté à ton compte, et affiche **Tu es hors ligne** en haut. Les titres déjà écoutés et tes propres fichiers se lisent ; ceux qui ne sont pas stockés sont passés. Ta bibliothèque, tes playlists et les pages que tu as visitées s'affichent telles que tu les as vues la dernière fois, et la recherche porte sur elles et sur tes propres fichiers. Ce que tu écoutes hors ligne est conservé avec l'heure d'écoute et ajouté à ton historique et à Last.fm ou ListenBrainz au retour de la connexion (jusqu'à une semaine). Pour liker des titres ou modifier des playlists, il faut une connexion.

La même section indique l'espace utilisé et le nombre de titres stockés. **Vider le cache** supprime tous les titres stockés d'un coup. Rien d'autre n'est touché : les titres sont simplement retéléchargés la prochaine fois que tu les écoutes.

## Mises à jour

**Mettre à jour automatiquement** est activé par défaut. Les nouvelles versions se téléchargent en arrière-plan, sont vérifiées à l'aide de la signature du projet avant l'installation, et sont utilisées au prochain démarrage de Beatra. Quand une mise à jour est prête, tu peux cliquer sur **Redémarrer** pour l'utiliser tout de suite, ou sur **Plus tard**.

- Pour désactiver cette option, va dans **Paramètres → Mises à jour** et désactive **Mettre à jour automatiquement**.
- Si **Mettre à jour automatiquement** est désactivé, Beatra te prévient quand même quand une nouvelle version sort : **Mettre à jour** la récupère, **Plus tard** masque l'avis jusqu'à la version suivante.
- Si tu as installé Beatra via Flatpak, Scoop ou le paquet de ta distribution Linux, les mises à jour viennent de là, et **Paramètres → Mises à jour** l'indique.
- **Rechercher des mises à jour** vérifie immédiatement.
- Si une mise à jour échoue, Beatra affiche **Réessayer** et un lien vers la **Page de téléchargement**, où tu peux récupérer la dernière version manuellement.

## Annonces

En cas de panne ou d'information importante, Beatra affiche un court message en haut de la fenêtre, parfois accompagné d'une notification système. Tu peux fermer le message une fois lu.

## Langue

Beatra démarre dans la langue de ton ordinateur si elle fait partie des 30 langues prises en charge, et en anglais sinon. Pour la changer, ouvre **Paramètres → Général → Langue**. **Système** signifie « suivre la langue de l'ordinateur ».

## Confidentialité en bref

Ce qui quitte ton ordinateur :

- La connexion, qui passe par beatra.app.
- Tes actions dans la bibliothèque et tes écoutes (likes, modifications de playlists, historique d'écoute), comme sur le lecteur web.
- Les valeurs de tempo et de tonalité des titres que tu écoutes.
- Quand tu ouvres **Ton bilan d'écoute** : le décalage de ton fuseau horaire par rapport à UTC, pour que ton heure préférée soit à ton heure.
- Une fois par minute : un identifiant d'installation anonyme (une valeur aléatoire, non liée à ton compte), la version de l'application et la famille de ton système (Windows, macOS ou Linux). Cela sert uniquement à compter les installations et le nombre d'applications en ligne.
- Les vérifications de mises à jour auprès de GitHub.
- Les vérifications d'annonces, qui incluent la version de l'application, le système et la langue afin d'afficher le bon message.

- Uniquement si tu l'actives : les titres que tu écoutes, transmis à ListenBrainz.
- Quand tu suis des artistes : lesquels, transmis à beatra.app, pour afficher leurs nouveautés.
- Uniquement si tu connectes Last.fm : les titres que tu écoutes, transmis à Last.fm via beatra.app.
- Quand tu importes une playlist : les titres et les artistes de ses morceaux, transmis à YouTube pour les retrouver. Quand tu importes depuis un lien Spotify, Deezer ou Apple Music, l'application lit la liste directement auprès de ce service, sans compte.

Tes propres fichiers musicaux ne quittent jamais ton ordinateur. Aucun outil d'analyse tiers. Les comptes gratuits peuvent entendre une courte annonce vocale entre deux titres ; avec Premium, il n'y en a aucune. Consulte la [politique de confidentialité](https://beatra.app/privacy) complète et les [conditions d'utilisation](https://beatra.app/terms).

## Premium

Premium s'achète sur le site, pas dans l'application. **Paramètres → Compte → Passer à Premium** ouvre beatra.app. Ton abonnement s'affiche dans **Paramètres → Compte**, à côté de ton nom.

## Dépannage et questions fréquentes

### Un titre ne se lance pas ou s'arrête en cours de route

Essaie un autre titre et vérifie ta connexion. Les titres proviennent d'une source tierce, donc un morceau donné peut devenir indisponible. Si le problème revient toujours avec le même titre, signale-le (voir plus bas).

### Une recherche ne trouve rien

Beatra cherche sur YouTube sans connexion, et pour certains mots, YouTube demande une vérification d'âge avant d'afficher des résultats. Quand c'est peut-être la raison, Beatra te le signale. Essaie d'autres mots, ou colle le lien YouTube du titre dans le champ de recherche pour l'écouter.

### « La connexion n'a pas abouti »

Réessaie. Vérifie qu'un navigateur par défaut est configuré et qu'il s'ouvre bien quand tu cliques sur **Continuer avec Discord**. Si l'onglet a été fermé, utilise **Rouvrir le navigateur**.

### L'application ne démarre pas sous Linux

Beatra a besoin de WebKitGTK 4.1, présent dans Ubuntu 22.04, Debian 12, Fedora 36 et versions plus récentes. Si l'application s'ouvre mais que les titres ne se lisent pas, installe les plugins GStreamer, par exemple sous Ubuntu ou Debian :

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Où sont stockées mes données ?

Les paramètres et le cache des titres sont conservés dans les dossiers de données d'application du système, sous le nom `app.beatra.desktop` :

| Système | Paramètres | Cache des titres |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` et `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Ta connexion est enregistrée dans le gestionnaire d'identifiants sécurisé du système : le Trousseau sous macOS, le Gestionnaire d'identification sous Windows et le Secret Service (GNOME Keyring ou KWallet) sous Linux.

### Comment tout supprimer ?

1. **Paramètres → Compte → Se déconnecter**.
2. **Paramètres → Stockage → Vider le cache**.
3. Désinstalle Beatra comme d'habitude sur ton système.
4. Supprime les dossiers `app.beatra.desktop` listés ci-dessus.

### Comment signaler un bug ?

Utilise **Paramètres → Dépannage → Signaler un problème** : un ticket GitHub s'ouvre avec ton système et ta version de Beatra déjà renseignés. Tu peux aussi ouvrir un ticket sur [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Indique ton système, la version de Beatra (affichée dans **Paramètres → À propos**) et ce que tu faisais juste avant le problème.

Les problèmes de sécurité ne doivent pas être publiés dans les tickets publics. Signale-les en privé, comme expliqué dans [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
