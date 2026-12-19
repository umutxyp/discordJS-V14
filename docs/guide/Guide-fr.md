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

Télécharge le fichier correspondant à ton système sur la [page des versions](https://github.com/umutxyp/beatra-player/releases/latest).

| Système | Fichier |
|---|---|
| Windows | Programme d'installation `.exe` (ou `.msi` si tu préfères) |
| macOS, Apple silicon (M1 et suivants) | `.dmg` avec `aarch64` dans le nom |
| macOS, Intel | `.dmg` avec `x64` dans le nom |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) ou `.rpm` (Fedora) |

**macOS.** Les versions ne sont peut-être pas encore notariées par Apple. Si macOS indique que l'application ne peut pas être ouverte, fais un clic droit (ou Contrôle-clic) sur Beatra dans Applications, choisis **Ouvrir**, puis confirme. Autre solution : va dans **Réglages Système → Confidentialité et sécurité** et clique sur **Ouvrir quand même**. Il suffit de le faire une fois.

**Windows.** Si SmartScreen affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

**AppImage sous Linux.** Rends le fichier exécutable avant de le lancer :

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlists**, **Titres likés** et **Écoutés récemment** se trouvent dans ta **Bibliothèque**. Les playlists se créent sur beatra.app ou dans Discord.
- **File d'attente** : sur n'importe quel titre, utilise **Lire ensuite** ou **Ajouter à la file d'attente**. **Lecture aléatoire** et **Répéter** sont dans la barre de lecture.
- **Radio** : quand la file d'attente est vide, la radio prend le relais avec des recommandations. Tu peux aussi la lancer depuis un titre avec **Lancer la radio**. Elle privilégie les morceaux dont le tempo et la tonalité s'enchaînent bien avec le précédent.
- **Paroles** : affichées pour les titres qui en ont, synchronisées avec la musique quand c'est possible.
- **En cours de lecture** : ouvre la vue plein écran depuis la barre de lecture.
- **Mini-lecteur** : une petite fenêtre quand tu veux garder la musique discrète. Active **Garder le mini-lecteur au premier plan** dans **Paramètres → Général** pour qu'il reste au-dessus des autres fenêtres.
- Les **touches multimédias** du clavier fonctionnent, tout comme les commandes de lecture du système (par exemple le Centre de contrôle sur macOS ou l'overlay multimédia sur Windows).
- **Icône dans la zone de notification / barre des menus** : si **Continuer la lecture quand la fenêtre est fermée** est activé, fermer la fenêtre n'arrête pas la musique et Beatra reste dans la zone de notification ou la barre des menus. Depuis l'icône, tu peux choisir **Afficher Beatra** ou **Quitter Beatra**.
- **Notifications** : active **Afficher une notification à chaque changement de titre** si tu en veux une à chaque nouveau morceau.
- **Ouvrir Beatra à l'ouverture de session** lance l'application au démarrage de ton ordinateur.

![Une playlist dans Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Son

Tout se trouve dans **Paramètres → Audio**.

- **Normaliser le volume** joue chaque titre à un niveau sonore comparable, pour ne pas avoir à toucher au volume entre deux morceaux.
- **Fondu enchaîné** fait passer un titre au suivant en douceur, de 0 à 12 secondes. À 0, l'option affiche **Désactivé (sans blanc)** : les titres s'enchaînent sans silence et sans chevauchement.
- L'**Égaliseur** a 10 bandes. Choisis un **Préréglage** (**Neutre**, **Basses renforcées**, **Aigus renforcés**, **Voix**, **Électronique**, **Acoustique**) ou règle les bandes toi-même, ce qui fait passer le préréglage sur **Personnalisé**. Quand tu montes des bandes, Beatra baisse automatiquement le niveau général pour éviter la distorsion.

**Tempo (BPM) et tonalité.** Pendant la lecture d'un titre, Beatra mesure son tempo et sa tonalité sur ton ordinateur. Il analyse environ 30 secondes d'audio, à partir de la 20e seconde. Le résultat s'affiche dans la vue En cours de lecture (par exemple « 120 BPM · A mineur »). Seuls ces chiffres sont envoyés à Beatra, jamais l'audio ; ils aident la radio et les recommandations à choisir des titres qui vont bien ensemble.

## Cache hors ligne

Les titres que tu écoutes sont stockés sur ton ordinateur pour démarrer instantanément et fonctionner hors ligne. Dans **Paramètres → Stockage → Cache hors ligne**, tu choisis l'espace qu'ils peuvent occuper : 1, 2, 5 ou 10 Go. Une fois la limite atteinte, les titres écoutés il y a le plus longtemps sont supprimés en premier.

La même section indique l'espace utilisé et le nombre de titres stockés. **Vider le cache** supprime tous les titres stockés d'un coup. Rien d'autre n'est touché : les titres sont simplement retéléchargés la prochaine fois que tu les écoutes.

## Mises à jour

**Mettre à jour automatiquement** est activé par défaut. Les nouvelles versions se téléchargent en arrière-plan, sont vérifiées à l'aide de la signature du projet avant l'installation, et sont utilisées au prochain démarrage de Beatra. Quand une mise à jour est prête, tu peux cliquer sur **Redémarrer** pour l'utiliser tout de suite, ou sur **Plus tard**.

- Pour désactiver cette option, va dans **Paramètres → Mises à jour** et désactive **Mettre à jour automatiquement**.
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
- Une fois par minute : un identifiant d'installation anonyme (une valeur aléatoire, non liée à ton compte), la version de l'application et la famille de ton système (Windows, macOS ou Linux). Cela sert uniquement à compter les installations et le nombre d'applications en ligne.
- Les vérifications de mises à jour auprès de GitHub.
- Les vérifications d'annonces, qui incluent la version de l'application, le système et la langue afin d'afficher le bon message.

Pas de publicité, pas d'outil d'analyse tiers. Consulte la [politique de confidentialité](https://beatra.app/privacy) complète et les [conditions d'utilisation](https://beatra.app/terms).

## Premium

Premium s'achète sur le site, pas dans l'application. **Paramètres → Compte → Passer à Premium** ouvre beatra.app. Ton abonnement s'affiche dans **Paramètres → Compte**, à côté de ton nom.

## Dépannage et questions fréquentes

### Un titre ne se lance pas ou s'arrête en cours de route

Essaie un autre titre et vérifie ta connexion. Les titres proviennent d'une source tierce, donc un morceau donné peut devenir indisponible. Si le problème revient toujours avec le même titre, signale-le (voir plus bas).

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

Ouvre un ticket sur [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Indique ton système, la version de Beatra (affichée dans **Paramètres → À propos**) et ce que tu faisais juste avant le problème.

Les problèmes de sécurité ne doivent pas être publiés dans les tickets publics. Signale-les en privé, comme expliqué dans [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
