# Guía de uso de Beatra

Esta guía explica cómo instalar Beatra, iniciar sesión y encontrar los ajustes que más se suelen buscar. Lo que aparece en **negrita** es el texto exacto que verás en la aplicación.

## Qué es Beatra

Beatra es la aplicación de escritorio de tu biblioteca de [Beatra](https://beatra.app). Tus playlists, las canciones que te gustan, tu historial y la radio son los mismos que usas en la web y en Discord.

La principal diferencia con el reproductor web: las canciones que escuchas se guardan en tu ordenador. Así suenan con más calidad, empiezan al instante y las que ya has escuchado siguen funcionando cuando no tienes conexión.

Beatra funciona en:

- Windows 10 y 11
- macOS 10.14.6 (Mojave) o posterior
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 o posterior (cualquier distribución con WebKitGTK 4.1)

![Pantalla de inicio de Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Instalación

Descarga Beatra desde [beatra.app/desktop](https://beatra.app/desktop): el botón de esa página elige el archivo adecuado para tu ordenador. Si prefieres elegir un archivo tú mismo, los tienes todos en la [página de versiones](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistema | Archivo |
|---|---|
| Windows | Instalador `.exe` (o `.msi`, si lo prefieres) |
| macOS, Apple silicon (M1 y posteriores) | `.dmg` con `arm64` en el nombre |
| macOS, Intel | `.dmg` con `x64` en el nombre |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) o `.rpm` (Fedora) |

**macOS.** La aplicación está firmada y notarizada por Apple: abre el `.dmg`, arrastra Beatra a Aplicaciones y ábrela como cualquier otra aplicación.

**Windows.** Si SmartScreen muestra «Windows protegió su PC», haz clic en **Más información** y después en **Ejecutar de todas formas**.

**AppImage en Linux.** Dale permisos de ejecución al archivo antes de abrirlo:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Iniciar sesión

1. Haz clic en **Continuar con Discord**. Se abrirá tu navegador en beatra.app.
2. Aprueba el inicio de sesión ahí.
3. Vuelve a Beatra. La aplicación detecta el inicio de sesión por sí sola.

El inicio de sesión se hace en beatra.app, en tu navegador, así que tu contraseña de Discord nunca llega a la aplicación.

Si cierras la pestaña del navegador o pulsas Cancelar en la web, Beatra deja de esperar y te dice qué ha pasado; no se queda colgada. Si cerraste la pestaña sin querer, usa **Abrir el navegador de nuevo** en la aplicación. También puedes pulsar **Cancelar** en la aplicación cuando quieras.

Para cerrar sesión, abre **Ajustes → Cuenta** y haz clic en **Cerrar sesión**. Si cierras la sesión en todos los dispositivos desde la web, la aplicación de escritorio también se cierra.

![Pantalla de bienvenida con el botón Continuar con Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Escuchar música

- **Buscar** encuentra canciones y artistas. También puedes escribir un ambiente, por ejemplo «conducir de noche bajo la lluvia».
- **Playlists**, **Canciones que me gustan** y **Escuchado recientemente** están en tu **Biblioteca**. Para crear una playlist, usa el **+** junto a **Tus playlists** en la barra lateral (o hazlo en beatra.app y en Discord; son las mismas playlists). En una playlist puedes ordenar las canciones haciendo clic en el título de una columna, escribir en **Filtrar**, seleccionar varias canciones (Mayús + clic o Ctrl/⌘ + clic) y arrastrar las canciones de tus propias playlists para cambiar su orden. Para añadir canciones a una playlist, arrástralas sobre ella en la barra lateral.
- **Cola**: en cualquier canción tienes **Reproducir a continuación** y **Añadir a la cola**. Abre la cola desde la barra de reproducción: muestra **A continuación en la cola** (lo que has añadido tú), **Siguiente de** (la lista que pusiste en marcha), **Reproducción automática** y el **Historial** de esta sesión. Arrastra las canciones para cambiar su orden. **Aleatorio** y **Repetir** están en la barra de reproducción.
- **Reproduciendo desde**: la cola y la vista Reproduciendo ahora muestran de dónde viene la música (una playlist, un artista, un mix o una búsqueda); haz clic ahí para volver.
- **Radio**: cuando se acaba la cola, la radio sigue con recomendaciones. También puedes empezarla desde una canción con **Iniciar radio**. Prefiere canciones cuyo tempo y tonalidad encajen bien con la anterior.
- **Letra**: aparece en las canciones que la tienen, sincronizada con la música cuando es posible. Haz clic en un verso para saltar a ese momento. Si la letra va adelantada o atrasada, usa **Sincronización** (−0,5 s / +0,5 s, o las teclas **[** y **]**) para ajustarla en esa canción.
- **Reproduciendo ahora**: abre la vista a pantalla completa desde la barra de reproducción.
- **Minirreproductor**: una ventana pequeña para cuando quieres la música a mano pero sin estorbar; también muestra el verso que se está cantando. Activa **Mantener el minirreproductor siempre visible** en **Ajustes → General** para que quede por encima de las demás ventanas.
- **Temporizador de apagado**: el botón de la luna, en la barra de reproducción, detiene la música al cabo de 15 a 90 minutos o al terminar la canción, bajando el volumen poco a poco.
- **Atajos de teclado**: pulsa ⌘/ (macOS) o Ctrl+/ (Windows, Linux) para verlos todos. Con **Atajos globales**, en **Ajustes → General**, puedes reproducir, pausar y saltar canciones aunque otra aplicación esté en primer plano.
- **Seguir a artistas**: pulsa **Seguir** en la página de un artista. **Siguiendo**, en la barra lateral, los reúne con sus nuevos álbumes, sencillos y EP, **Novedades de artistas que sigues** aparece en Inicio y Beatra muestra una sola notificación cuando sale algo nuevo (puedes desactivarla en **Ajustes → General**: **Mostrar una notificación cuando un artista que sigues publique algo nuevo**).
- **Enlaces desde la web**: en beatra.app, el botón **Abrir en Beatra Desktop** de la página de una canción, un artista o una playlist abre ese contenido en la aplicación.
- Las **teclas multimedia** del teclado funcionan, igual que los controles de reproducción del sistema (por ejemplo, el Centro de control en macOS o el panel multimedia en Windows).
- **Icono en la bandeja del sistema / barra de menús**: con **Seguir reproduciendo al cerrar la ventana** activado, al cerrar la ventana la música sigue sonando y Beatra se queda en la bandeja del sistema o en la barra de menús. Desde el icono puedes elegir **Mostrar Beatra** o **Salir de Beatra**.
- **Notificaciones**: activa **Mostrar una notificación al cambiar de canción** si quieres un aviso con cada canción nueva.
- **Abrir Beatra al iniciar sesión** abre la aplicación al encender el ordenador.

![Una playlist en Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Tus escuchas

Abre **Tus escuchas** en la barra lateral para ver lo que has escuchado en los **Últimos 30 días** o los **Últimos 12 meses**: minutos escuchados, reproducciones, canciones distintas, tu hora favorita (en la zona horaria de tu ordenador), tus artistas más escuchados y tus canciones más escuchadas. Haz clic en un artista para abrir su página, reproduce una canción o pulsa **Reproducir** para oírlas todas. Beatra guarda un año de historial de escucha, así que en una cuenta más reciente las cifras empiezan en su primer día, y la página te lo indica.

En **Resúmenes** puedes crear un resumen: una historia de tus últimos 90 días con unas líneas sobre tus gustos escritas por IA, igual que en beatra.app. **Abrir** lo muestra en la web y **Copiar enlace** copia su dirección para compartirla. Los resúmenes son enlaces públicos: cualquiera que tenga el enlace puede verlos. Con Premium puedes hacerlos privados (**Hacer privado**, o **Privado** antes de crear uno). **Eliminar** borra uno y su enlace deja de funcionar. Cuántos puedes crear depende de tu plan.

## Invitar a amigos

En **Ajustes → Cuenta → Invitar a amigos** encontrarás tu propio enlace de invitación (beatra.app/desktop?invite=…). Usa **Copiar enlace** y envíaselo a un amigo. Cuando alguien inicia sesión en Beatra en su ordenador por primera vez después de abrir tu enlace, cuenta en **Amigos que se unieron**; **Siguen escuchando** cuenta a quienes siguen usando la aplicación una semana después. Solo se muestran estas cifras: no ves quién se ha unido y no hay ninguna recompensa por invitar.

## Importar playlists de otras aplicaciones

Haz clic en **Importar playlist** (junto al **+** de **Tus playlists**, en la página **Playlists** o en **Buscar**) y pega un enlace o elige un archivo:

- **YouTube y YouTube Music**: pega el enlace de la playlist. Funcionan las playlists públicas y las ocultas.
- **Spotify, Deezer y Apple Music**: pega el enlace de una playlist o de un álbum («Compartir → Copiar enlace»). La playlist tiene que ser pública. A través de un enlace, Spotify solo muestra las primeras 100 canciones de una playlist: para una más larga, usa un archivo (ver abajo).
- **Spotify**: exporta una playlist como CSV con **Exportify**, o usa los archivos `Playlist1.json` / `YourLibrary.json` de los datos de tu cuenta de Spotify. En la ventana tienes los dos enlaces.
- **Apple Music y iTunes**: exporta una playlist (como texto o XML) desde la app Música en un ordenador y elige ese archivo.
- **Otras apps**: archivos M3U/M3U8 y texto plano con un «Artista - Título» por línea.

Beatra busca cada canción desde tu propio ordenador y te muestra el resultado. Revisa las canciones de **Por revisar**, elige la versión correcta o quítala, y después guárdalo todo como una playlist nueva, añádelo a una de las tuyas o simplemente pulsa **Reproducir ahora**. No se guarda nada hasta que tú lo decidas.

## Tus propios archivos de música

Abre **Archivos locales** en la barra lateral y elige **Añadir carpeta**, o ve a **Ajustes → Archivos locales**. Beatra reproduce archivos MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV y AIFF con el mismo reproductor, el mismo ecualizador y el mismo fundido, y los muestra por canción, álbum o artista. Los archivos Opus todavía no se pueden reproducir.

Tus archivos se quedan en tu ordenador: sus nombres, etiquetas y portadas nunca se envían a ninguna parte. No se pueden añadir a playlists de Beatra ni marcar con «me gusta», porque eso se guarda en tu cuenta.

## Sonido

Todo esto está en **Ajustes → Audio**.

- **Normalizar volumen** reproduce todas las canciones a un volumen parecido, para que no tengas que tocar el volumen entre una y otra.
- **Fundido** mezcla el final de una canción con el principio de la siguiente, de 0 a 12 segundos. En 0 aparece **Desactivado (sin pausas)**: las canciones se suceden sin silencio y sin solaparse.
- El **Ecualizador** tiene 10 bandas. Elige un **Preajuste** (**Plano**, **Refuerzo de graves**, **Refuerzo de agudos**, **Voces**, **Electrónica**, **Acústica**) o mueve las bandas tú mismo; entonces el preajuste pasa a **Personalizado**. Cuando subes bandas, Beatra baja automáticamente el nivel general para que el sonido no se distorsione. Viene activado de serie (en plano, así que deja el sonido tal cual), y el botón **Ecualizador** de la barra de reproducción abre ahí mismo ese interruptor, los preajustes y las bandas, sin tener que ir a Ajustes.

**Tempo (BPM) y tonalidad.** Mientras suena una canción, Beatra mide su tempo y su tonalidad en tu ordenador. Analiza unos 30 segundos de audio a partir del segundo 20. El resultado se muestra en la vista Reproduciendo ahora (por ejemplo, «120 BPM · A menor»). A Beatra solo se envían esos números, nunca el audio, y sirven para que la radio y las recomendaciones elijan canciones que encajen entre sí.

También en **Ajustes → Audio**: **Dispositivo de salida** elige por dónde sale el sonido (altavoces, auriculares, una interfaz de audio). Si ese dispositivo se desconecta, Beatra pasa a la salida predeterminada del sistema y vuelve a él cuando se conecta de nuevo.

## Apariencia

En **Ajustes → Apariencia**:

- **Tema**: **Oscuro**, **Claro** o **Sistema** (sigue al de tu ordenador; es el predeterminado).
- **Color de énfasis**: ocho colores, o **Según la portada**, que toma el color de la portada de la canción que suena.
- **Listas compactas**: filas de canciones más bajas, para que quepan más en pantalla.
- **Movimiento de la portada**: cómo se mueve la portada grande en la vista Reproduciendo ahora: **Fija**, **Pulso** o **Brillo** (ambos siguen el ritmo de la música) o **Vinilo** (gira como un disco mientras suena la música). Con el botón del destello junto a la portada puedes pasar de uno a otro.

## Integraciones

En **Ajustes → Integraciones**:

- **ListenBrainz**: pega tu token de usuario de listenbrainz.org para llevar un registro de lo que escuchas. El token solo se guarda en el almacén seguro de credenciales del sistema. Puedes desactivar **Enviar mis escuchas** en cualquier momento, o desconectar la cuenta.
- **Last.fm** (cuando esté disponible): pulsa **Conectar**, autoriza a Beatra en last.fm desde tu navegador y Beatra hará scrobbling de lo que escuches (canciones de más de 30 segundos, cuando hayas oído la mitad o cuatro minutos). Nunca se te pide la contraseña de Last.fm; el servidor de Beatra solo guarda tu nombre de usuario y una clave de sesión cifrada. Puedes desactivar **Hacer scrobbling de mis escuchas** en cualquier momento, o desconectar la cuenta.
- **Archivo de reproducción actual**: para OBS y otras aplicaciones de streaming. Elige una carpeta y Beatra mantendrá actualizados en ella `now-playing.txt` (con el formato que tú elijas, por ejemplo `{artist} - {title}`), `now-playing.json` y la portada.
- **Discord**: con **Mostrar en Discord**, en **Ajustes → General**, la canción aparece en tu perfil de Discord, con un botón para que otros también la escuchen en Beatra. Cuando escuchas tus propios archivos de música, solo se ve que estás escuchando tu propia música, sin sus nombres, salvo que actives **Mostrar también mis archivos**, justo debajo. Mientras la música está en pausa, la canción aparece como en pausa.

## Caché sin conexión

Las canciones que escuchas se guardan en tu ordenador para que empiecen al instante y suenen sin conexión. En **Ajustes → Almacenamiento → Caché sin conexión** eliges cuánto espacio pueden ocupar: 1, 2, 5, 10, 20 o 50 GB (los tamaños más grandes dependen de tu plan). Cuando se llega al límite, se borran primero las canciones que escuchaste hace más tiempo. Elijas el tamaño que elijas, Beatra siempre deja al menos 2 GB libres en el disco.

Sin conexión a internet, Beatra se abre igualmente con tu sesión iniciada y muestra **Estás sin conexión** arriba. Suenan las canciones que ya has reproducido y tus propios archivos; las que no están guardadas se saltan. Tu biblioteca, tus playlists y las páginas que visitaste se ven tal como las viste por última vez, y la búsqueda mira en ellas y en tus propios archivos. Lo que escuchas sin conexión se guarda con la hora en que lo pusiste y se añade a tu historial y a Last.fm o ListenBrainz cuando vuelve la conexión (hasta una semana). Para dar Me gusta a canciones y cambiar playlists necesitas conexión.

En esa misma sección ves cuánto espacio se está usando y cuántas canciones hay guardadas. **Borrar caché** elimina de una vez todas las canciones guardadas. No afecta a nada más: las canciones se vuelven a descargar la próxima vez que las pongas.

## Actualizaciones

**Actualizar automáticamente** viene activado. Las versiones nuevas se descargan en segundo plano, se verifican con la firma del proyecto antes de instalarse y se usan la próxima vez que abras Beatra. Cuando hay una actualización lista, puedes pulsar **Reiniciar** para usarla ya, o **Más tarde**.

- Para desactivarlo, ve a **Ajustes → Actualizaciones** y apaga **Actualizar automáticamente**.
- Con **Actualizar automáticamente** desactivado, Beatra te sigue avisando cuando sale una versión nueva: **Actualizar ahora** la descarga y **Más tarde** oculta el aviso hasta la siguiente versión.
- Si instalaste Beatra con Flatpak, Scoop o el paquete de tu distribución de Linux, las actualizaciones llegan por ahí, y **Ajustes → Actualizaciones** lo indica.
- **Buscar actualizaciones** comprueba al momento.
- Si una actualización falla, Beatra muestra **Reintentar** y un enlace a la **Página de descarga**, donde puedes bajar la última versión a mano.

## Avisos

Si hay una caída del servicio o alguna noticia importante, Beatra muestra un aviso breve en la parte superior de la ventana y, a veces, también una notificación del sistema. Puedes cerrarlo cuando lo hayas leído.

## Idioma

Beatra se abre en el idioma de tu ordenador si es uno de los 30 que admite; si no, en inglés. Para cambiarlo, abre **Ajustes → General → Idioma**. **Sistema** significa «usar el idioma del ordenador».

## Privacidad, en pocas palabras

Lo que sale de tu ordenador:

- El inicio de sesión, que pasa por beatra.app.
- Lo que haces en tu biblioteca y lo que escuchas (me gusta, cambios en playlists, historial de escucha), igual que en el reproductor web.
- Los valores de tempo y tonalidad de las canciones que escuchas.
- Cuando abres **Tus escuchas**: la diferencia de tu zona horaria con UTC, para que tu hora favorita esté en tu hora local.
- Una vez por minuto: un identificador de instalación anónimo (un valor aleatorio que no está vinculado a tu cuenta), la versión de la aplicación y la familia de tu sistema operativo (Windows, macOS o Linux). Solo se usa para contar instalaciones y cuántas aplicaciones hay conectadas.
- Las comprobaciones de actualizaciones en GitHub.
- Las consultas de avisos, que incluyen la versión de la aplicación, el sistema operativo y el idioma para mostrar el aviso adecuado.

- Solo si lo activas: las canciones que escuchas, a ListenBrainz.
- Cuando sigues a artistas: a cuáles, a beatra.app, para mostrar sus novedades.
- Solo si conectas Last.fm: las canciones que escuchas, a través de beatra.app, a Last.fm.
- Cuando importas una playlist: los títulos y artistas de sus canciones, a YouTube, para encontrarlas. Cuando importas desde un enlace de Spotify, Deezer o Apple Music, la aplicación lee la lista directamente de ese servicio, sin cuenta.

Tus propios archivos de música nunca salen de tu ordenador. No hay herramientas de análisis de terceros. Las cuentas gratuitas pueden oír un breve anuncio de voz entre canciones; con Premium no hay ninguno. Puedes leer la [Política de privacidad](https://beatra.app/privacy) completa y las [Condiciones de uso](https://beatra.app/terms).

## Premium

Premium se compra en la web, no en la aplicación. **Ajustes → Cuenta → Hazte Premium** abre beatra.app. Tu plan aparece en **Ajustes → Cuenta**, junto a tu nombre.

## Solución de problemas y preguntas frecuentes

### Una canción no se reproduce o se corta a mitad

Prueba con otra canción y revisa tu conexión. Las canciones vienen de una fuente externa, así que una canción concreta puede dejar de estar disponible. Si te pasa siempre con la misma, avísanos (más abajo te explicamos cómo).

### Una búsqueda no encuentra nada

Beatra busca en YouTube sin iniciar sesión, y con algunas palabras YouTube pide verificar la edad antes de mostrar resultados. Cuando puede ser por eso, Beatra te lo dice. Prueba con otras palabras o pega el enlace de YouTube de la canción en el cuadro de búsqueda para reproducirla.

### «No se pudo completar el inicio de sesión»

Vuelve a intentarlo. Asegúrate de tener un navegador predeterminado configurado y de que se abre al pulsar **Continuar con Discord**. Si se cerró la pestaña, usa **Abrir el navegador de nuevo**.

### La aplicación no arranca en Linux

Beatra necesita WebKitGTK 4.1, que viene con Ubuntu 22.04, Debian 12, Fedora 36 y versiones posteriores. Si la aplicación se abre pero las canciones no suenan, instala los plugins de GStreamer; por ejemplo, en Ubuntu o Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### ¿Dónde se guardan mis datos?

Los ajustes y la caché de canciones se guardan en las carpetas de datos de aplicaciones del sistema, con el nombre `app.beatra.desktop`:

| Sistema | Ajustes | Caché de canciones |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` y `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Tu sesión se guarda en el almacén seguro de credenciales del sistema: el Llavero en macOS, el Administrador de credenciales en Windows y Secret Service (GNOME Keyring o KWallet) en Linux.

### ¿Cómo lo borro todo?

1. **Ajustes → Cuenta → Cerrar sesión**.
2. **Ajustes → Almacenamiento → Borrar caché**.
3. Desinstala Beatra como lo harías normalmente en tu sistema.
4. Borra las carpetas `app.beatra.desktop` de la tabla anterior.

### ¿Cómo informo de un error?

Usa **Ajustes → Solución de problemas → Informar de un problema**: se abre una incidencia en GitHub con tu sistema y la versión de Beatra ya rellenados. También puedes abrir una incidencia en [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Indica tu sistema, la versión de Beatra (aparece en **Ajustes → Acerca de**) y qué estabas haciendo antes de que apareciera el problema.

Los problemas de seguridad no deben publicarse en incidencias públicas. Comunícalos de forma privada como se explica en [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
