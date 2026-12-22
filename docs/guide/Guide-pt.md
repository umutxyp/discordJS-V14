# Guia do usuário do Beatra

Este guia explica como instalar o Beatra, fazer login e encontrar as configurações que você mais vai procurar. Os textos em **negrito** são exatamente as palavras que aparecem no app.

## O que é o Beatra

O Beatra é o app para computador da sua biblioteca do [Beatra](https://beatra.app). Suas playlists, músicas curtidas, histórico e rádio são os mesmos que você usa na web e no Discord.

A principal diferença em relação ao player da web: as músicas que você ouve ficam guardadas no seu computador. Isso significa qualidade mais alta, reprodução que começa na hora, e as músicas que você já ouviu continuam tocando quando você está offline.

O Beatra funciona em:

- Windows 10 e 11
- macOS 10.14.6 (Mojave) ou mais recente
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 ou mais recentes (qualquer distribuição com WebKitGTK 4.1)

![Tela inicial do Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Instalação

Baixe o Beatra em [beatra.app/desktop](https://beatra.app/desktop): o botão de lá escolhe o arquivo certo para o seu computador. Se preferir escolher um arquivo por conta própria, todos estão na [página de Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistema | Arquivo |
|---|---|
| Windows | Instalador `.exe` (ou `.msi`, se preferir) |
| macOS, Apple silicon (M1 em diante) | `.dmg` com `arm64` no nome |
| macOS, Intel | `.dmg` com `x64` no nome |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) ou `.rpm` (Fedora) |

**macOS.** O Beatra é assinado e notarizado pela Apple: abra o `.dmg`, arraste o Beatra para a pasta Aplicativos e abra-o como qualquer outro app.

**Windows.** Se o SmartScreen mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo**.

**AppImage no Linux.** Torne o arquivo executável antes de rodá-lo:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Login

1. Clique em **Continuar com o Discord**. O navegador abre no beatra.app.
2. Aprove o login lá.
3. Volte para o Beatra. Ele percebe o login sozinho.

O login acontece no beatra.app, dentro do navegador, então a sua senha do Discord nunca chega ao app.

Se você fechar a aba do navegador ou clicar em Cancelar no site, o Beatra para de esperar e avisa o que aconteceu. Ele não fica aguardando para sempre. Se a aba foi fechada sem querer, use **Abrir o navegador de novo** no app. Você também pode clicar em **Cancelar** no app a qualquer momento.

Para sair da conta, abra **Configurações → Conta** e clique em **Sair**. Se você sair de todos os dispositivos pelo site, o app para computador também é desconectado.

![Tela de boas-vindas com o botão Continuar com o Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Ouvindo música

- **Pesquisar** encontra músicas e artistas. Você também pode digitar uma vibe, como "dirigindo numa noite de chuva".
- **Playlists**, **Músicas curtidas** e **Tocadas recentemente** ficam na sua **Biblioteca**. Crie uma playlist com o **+** ao lado de **Suas playlists** na barra lateral (ou no beatra.app e no Discord; são as mesmas playlists). Em uma playlist, você pode ordenar clicando no título de uma coluna, digitar em **Filtrar**, selecionar várias músicas (Shift + clique ou Ctrl/⌘ + clique) e arrastar as músicas das suas próprias playlists para mudar a ordem. Para adicionar músicas a uma playlist, arraste-as até ela na barra lateral.
- **Fila**: use **Tocar a seguir** ou **Adicionar à fila** em qualquer música. Abra a fila pela barra do player: ela mostra **Próximas na fila** (o que você adicionou), **Próximas de** (a lista que você começou a tocar), **Reprodução automática** e o **Histórico** desta sessão. Arraste as músicas para reordená-las. **Aleatório** e **Repetir** ficam na barra do player.
- **Tocando de**: a fila e a tela Tocando agora mostram de onde vem a música (uma playlist, um artista, um mix ou uma pesquisa); clique ali para voltar.
- **Rádio**: quando a fila acaba, o rádio continua com recomendações. Você também pode começar a partir de uma música com **Iniciar rádio**. Ele dá preferência a músicas cujo andamento e tom combinam bem com a anterior.
- **Letra**: aparece nas músicas que têm letra, sincronizada com o tempo quando disponível. Clique em um verso para pular até ele. Se a letra estiver adiantada ou atrasada, use **Sincronia** (−0,5 s / +0,5 s, ou as teclas **[** e **]**) para ajustá-la naquela música.
- **Tocando agora**: abra a visualização em tela cheia pela barra do player.
- **Miniplayer**: uma janela pequena para quando você quer a música fora do caminho; ele também mostra o verso que está sendo cantado. Ative **Manter o miniplayer sempre visível** em **Configurações → Geral** para que ele fique acima das outras janelas.
- **Timer de sono**: o botão de lua na barra do player para a música depois de 15 a 90 minutos ou no fim da música, diminuindo o volume suavemente.
- **Atalhos de teclado**: pressione ⌘/ (macOS) ou Ctrl+/ (Windows, Linux) para ver todos. Com **Atalhos globais**, em **Configurações → Geral**, você pode tocar, pausar e pular músicas mesmo com outro app em primeiro plano.
- **Seguir artistas**: clique em **Seguir** na página de um artista. **Seguindo**, na barra lateral, mostra esses artistas com os novos álbuns, singles e EPs deles, **Lançamentos de quem você segue** aparece no Início e o Beatra mostra uma única notificação quando sai algo novo (desative em **Configurações → Geral**: **Mostrar uma notificação quando artistas que você segue lançarem algo novo**).
- **Links do site**: no beatra.app, o botão **Abrir no Beatra Desktop** na página de uma música, de um artista ou de uma playlist abre esse conteúdo no app.
- As **teclas de mídia** do teclado funcionam, assim como os controles de reprodução do sistema (por exemplo, a Central de Controle no macOS ou o painel de mídia no Windows).
- **Ícone na bandeja / barra de menus**: com **Continuar tocando ao fechar a janela** ativado, fechar a janela não interrompe a música, e o Beatra fica na bandeja do sistema ou na barra de menus. Pelo ícone, use **Mostrar o Beatra** ou **Sair do Beatra**.
- **Notificações**: ative **Mostrar uma notificação quando a música mudar** se quiser um aviso a cada nova música.
- **Abrir o Beatra ao iniciar a sessão** abre o app junto com o computador.

![Uma playlist no Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Sua retrospectiva

Abra **Sua retrospectiva** na barra lateral para ver o que você ouviu nos **Últimos 30 dias** ou nos **Últimos 12 meses**: minutos ouvidos, reproduções, músicas diferentes, seu horário favorito (no fuso horário do seu computador), seus artistas mais ouvidos e suas músicas mais ouvidas. Clique em um artista para abrir a página dele, toque uma música ou use **Tocar** para ouvir todas. O Beatra guarda um ano de histórico, então os números de uma conta mais nova começam no primeiro dia dela, e a página avisa isso.

Em **Resumos** você pode criar um resumo: uma história dos seus últimos 90 dias com algumas linhas sobre o seu gosto escritas por IA, igual ao do beatra.app. **Abrir** mostra o resumo no site e **Copiar link** copia o endereço para compartilhar. Resumos são links públicos: qualquer pessoa com o link pode vê-los. Com o Premium, você pode torná-los privados (**Tornar privado**, ou **Privado** antes de criar). **Excluir** apaga um resumo, e o link dele para de funcionar. Quantos você pode criar depende do seu plano.

## Convidar amigos

Em **Configurações → Conta → Convidar amigos** fica o seu link de convite (beatra.app/desktop?invite=…). Use **Copiar link** e mande para um amigo. Quando alguém entra no Beatra pela primeira vez no computador depois de abrir o seu link, essa pessoa é contada em **Amigos que entraram**; **Ainda ouvindo** conta quem continuou usando o app uma semana depois. Só esses números aparecem: você não vê quem entrou, e não há recompensa por convidar.

## Importar playlists de outros apps

Clique em **Importar playlist** (ao lado do **+** em **Suas playlists**, na página **Playlists** ou em **Pesquisar**) e cole um link ou escolha um arquivo:

- **YouTube e YouTube Music**: cole o link da playlist. Funciona com playlists públicas e não listadas.
- **Spotify, Deezer e Apple Music**: cole o link de uma playlist ou de um álbum ("Compartilhar → Copiar link"). A playlist precisa ser pública. Por link, o Spotify mostra só as 100 primeiras músicas de uma playlist: para uma maior, use um arquivo (veja abaixo).
- **Spotify**: exporte uma playlist como CSV com o **Exportify** ou use os arquivos `Playlist1.json` / `YourLibrary.json` dos dados da sua conta do Spotify. A janela traz os dois links.
- **Apple Music e iTunes**: exporte uma playlist (como texto ou XML) no app Música de um computador e escolha esse arquivo.
- **Outros apps**: arquivos M3U/M3U8 e texto simples com um "Artista - Título" por linha.

O Beatra procura cada música a partir do seu computador e mostra o resultado. Confira as músicas em **Para revisar**, escolha a versão certa ou remova a música e depois salve tudo como uma nova playlist, adicione a uma das suas ou simplesmente clique em **Tocar agora**. Nada é salvo até você decidir.

## Seus próprios arquivos de música

Abra **Arquivos locais** na barra lateral e escolha **Adicionar pasta**, ou vá em **Configurações → Arquivos locais**. O Beatra toca arquivos MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV e AIFF com o mesmo player, o mesmo equalizador e o mesmo crossfade, e organiza tudo por música, álbum ou artista. Arquivos Opus ainda não podem ser tocados.

Seus arquivos ficam no seu computador: nomes, tags e capas nunca são enviados para lugar nenhum. Eles não podem ser adicionados a playlists do Beatra nem curtidos, porque playlists e curtidas ficam na sua conta.

## Som

Tudo isto fica em **Configurações → Áudio**.

- **Normalizar volume** toca todas as músicas com um volume parecido, para você não precisar mexer no volume entre uma faixa e outra.
- **Crossfade** mistura o fim de uma música com o começo da próxima, de 0 a 12 segundos. No 0 aparece **Desativado (sem pausas)**: as músicas se seguem sem intervalo e sem sobreposição.
- O **Equalizador** tem 10 bandas. Escolha uma **Predefinição** (**Plano**, **Reforço de graves**, **Reforço de agudos**, **Vocal**, **Eletrônica**, **Acústica**) ou ajuste as bandas você mesmo, o que muda a predefinição para **Personalizado**. Quando você aumenta bandas, o Beatra reduz o nível geral automaticamente para que o som não distorça. Ele vem ligado por padrão (no plano, ou seja, deixa o som como está), e o botão **Equalizador** na barra do player abre ali mesmo esse interruptor, as predefinições e as bandas, sem precisar ir às Configurações.

**Andamento (BPM) e tom.** Enquanto uma música toca, o Beatra mede o andamento e o tom musical no seu computador. Ele analisa cerca de 30 segundos de áudio, a partir dos primeiros 20 segundos. O resultado aparece na tela Tocando agora (por exemplo, "120 BPM · A menor"). Só esses números são enviados ao Beatra, nunca o áudio, e eles ajudam o rádio e as recomendações a escolher músicas que combinam entre si.

Também em **Configurações → Áudio**: **Dispositivo de saída** escolhe para onde vai o som (alto-falantes, fones de ouvido, uma interface de áudio). Se esse dispositivo for desconectado, o Beatra passa a tocar na saída padrão do sistema e volta para ele quando for reconectado.

## Aparência

Em **Configurações → Aparência**:

- **Tema**: **Escuro**, **Claro** ou **Sistema** (segue o computador; é o padrão).
- **Cor de destaque**: oito cores, ou **Da capa**, que usa a cor da capa da música que está tocando.
- **Listas compactas**: linhas de músicas mais baixas, para caber mais coisa na tela.
- **Movimento da capa**: como a capa grande se move na tela Tocando agora: **Parada**, **Pulso** ou **Brilho** (os dois seguem a batida da música) ou **Vinil** (gira como um disco enquanto a música toca). O botão de brilho ao lado da capa alterna entre eles.

## Integrações

Em **Configurações → Integrações**:

- **ListenBrainz**: cole seu token de usuário do listenbrainz.org para manter um registro do que você ouve. O token fica guardado apenas no armazenamento seguro de credenciais do sistema. Desative **Enviar minhas audições** quando quiser, ou desconecte a conta.
- **Last.fm** (quando disponível): clique em **Conectar**, autorize o Beatra no last.fm pelo navegador e o Beatra faz o scrobble do que você ouve (faixas com mais de 30 segundos, depois que você ouvir metade ou quatro minutos). Sua senha do Last.fm nunca é pedida; o servidor do Beatra guarda só o seu nome de usuário e uma chave de sessão criptografada. Desative **Fazer scrobble das minhas audições** quando quiser, ou desconecte a conta.
- **Arquivo "Tocando agora"**: para o OBS e outros apps de streaming. Escolha uma pasta, e o Beatra mantém atualizados nela o `now-playing.txt` (no formato que você definir, como `{artist} - {title}`), o `now-playing.json` e a capa.
- **Discord**: com **Mostrar no Discord**, em **Configurações → Geral**, a música aparece no seu perfil do Discord, com um botão para que outras pessoas também ouçam no Beatra. Quando você ouve seus próprios arquivos de música, aparece só que está ouvindo sua própria música, sem o nome dos arquivos, a menos que ative **Mostrar também meus arquivos**, logo abaixo. Com a música pausada, a faixa aparece como pausada.

## Cache offline

As músicas que você ouve ficam guardadas no computador, para começar na hora e tocar offline. Em **Configurações → Armazenamento → Cache offline** você escolhe quanto espaço isso pode ocupar: 1, 2, 5, 10, 20 ou 50 GB (os tamanhos maiores dependem do seu plano). Quando o limite é atingido, as músicas ouvidas há mais tempo são removidas primeiro. Seja qual for o tamanho escolhido, o Beatra sempre deixa pelo menos 2 GB livres no disco.

Sem conexão com a internet, o Beatra abre mesmo assim, já conectado à sua conta, e mostra **Você está offline** no topo. As músicas que você já ouviu e seus próprios arquivos tocam; as que não estão guardadas são puladas. Sua biblioteca, suas playlists e as páginas que você visitou aparecem como você as viu da última vez, e a busca procura nelas e nos seus arquivos. O que você ouve offline fica guardado com o horário em que tocou e é adicionado ao seu histórico e ao Last.fm ou ListenBrainz quando a conexão volta (até uma semana). Para curtir músicas e alterar playlists, é preciso estar conectado.

A mesma seção mostra quanto espaço está sendo usado e quantas músicas estão guardadas. **Limpar cache** remove todas as músicas guardadas de uma vez. Nada mais é afetado; as músicas são baixadas de novo na próxima vez que você tocá-las.

## Atualizações

**Atualizar automaticamente** vem ativado. As versões novas são baixadas em segundo plano, conferidas com a assinatura do projeto antes da instalação e passam a valer na próxima vez que o Beatra abrir. Quando uma atualização está pronta, você pode clicar em **Reiniciar** para usá-la agora, ou em **Depois**.

- Para desativar, vá em **Configurações → Atualizações** e desligue **Atualizar automaticamente**.
- Com **Atualizar automaticamente** desligado, o Beatra continua avisando quando sai uma versão nova: **Atualizar agora** baixa a versão e **Depois** esconde o aviso até a próxima.
- Se você instalou o Beatra pelo Flatpak, pelo Scoop ou pelo pacote da sua distribuição Linux, as atualizações vêm de lá, e **Configurações → Atualizações** mostra isso.
- **Verificar atualizações** faz a verificação na hora.
- Se uma atualização falhar, o Beatra mostra **Tentar novamente** e um link para a **Página de download**, onde você pode baixar a versão mais recente manualmente.

## Avisos

Se houver uma instabilidade ou uma novidade importante, o Beatra mostra um aviso curto no topo da janela. Às vezes também envia uma notificação do sistema. Depois de ler, você pode fechar o aviso.

## Idioma

O Beatra abre no idioma do seu computador, se for um dos 30 idiomas disponíveis; caso contrário, usa inglês. Para trocar, abra **Configurações → Geral → Idioma**. **Sistema** significa "seguir o idioma do computador".

## Privacidade, em resumo

O que sai do seu computador:

- O login, que passa pelo beatra.app.
- As ações na sua biblioteca e o que você ouve (curtidas, mudanças em playlists, histórico), igual ao player da web.
- Os números de andamento e tom das músicas que você toca.
- Quando você abre **Sua retrospectiva**: a diferença do seu fuso horário em relação ao UTC, para que o seu horário favorito fique no seu horário local.
- Uma vez por minuto: um ID de instalação anônimo (um valor aleatório, sem ligação com a sua conta), a versão do app e a família do sistema operacional (Windows, macOS ou Linux). Isso serve só para contar instalações e quantos apps estão online.
- Verificações de atualização no GitHub.
- Verificações de avisos, que incluem a versão do app, o sistema operacional e o idioma, para mostrar o aviso certo.

- Só se você ativar: as músicas que você ouve, para o ListenBrainz.
- Quando você segue artistas: quais são, para o beatra.app, para mostrar os lançamentos deles.
- Só se você conectar o Last.fm: as músicas que você ouve, pelo beatra.app, para o Last.fm.
- Quando você importa uma playlist: os títulos e artistas das músicas, para o YouTube, para encontrá-las. Quando você importa de um link do Spotify, Deezer ou Apple Music, o app lê a lista direto desse serviço, sem conta.

Seus próprios arquivos de música nunca saem do seu computador. Não há ferramentas de análise de terceiros. Contas gratuitas podem ouvir um breve anúncio em voz entre as músicas; no Premium não há nenhum. Leia a [Política de Privacidade](https://beatra.app/privacy) completa e os [Termos de Uso](https://beatra.app/terms).

## Premium

O Premium é comprado no site, não no app. **Configurações → Conta → Assinar Premium** abre o beatra.app. O seu plano aparece em **Configurações → Conta**, ao lado do seu nome.

## Solução de problemas e perguntas frequentes

### Uma música não toca ou para no meio

Tente outra música e confira sua conexão. As músicas vêm de uma fonte de terceiros, então uma música específica pode ficar indisponível. Se isso continuar acontecendo com a mesma música, avise a gente (veja abaixo).

### A pesquisa não encontra nada

O Beatra pesquisa no YouTube sem iniciar sessão, e para algumas palavras o YouTube pede verificação de idade antes de mostrar resultados. Quando esse pode ser o motivo, o Beatra avisa. Tente outras palavras ou cole o link do YouTube da música na caixa de pesquisa para tocá-la.

### "O login não foi concluído"

Tente de novo. Confira se há um navegador padrão definido e se ele abre quando você clica em **Continuar com o Discord**. Se a aba foi fechada, use **Abrir o navegador de novo**.

### O app não abre no Linux

O Beatra precisa do WebKitGTK 4.1, que vem no Ubuntu 22.04, Debian 12, Fedora 36 e versões mais recentes. Se o app abre mas as músicas não tocam, instale os plugins do GStreamer, por exemplo no Ubuntu ou Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Onde meus dados ficam guardados?

As configurações e o cache de músicas ficam nas pastas de dados de apps do sistema, com o nome `app.beatra.desktop`:

| Sistema | Configurações | Cache de músicas |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` e `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

O seu login fica no armazenamento seguro de credenciais do sistema: Chaves (Keychain) no macOS, Gerenciador de Credenciais no Windows e Secret Service (GNOME Keyring ou KWallet) no Linux.

### Como apago tudo?

1. **Configurações → Conta → Sair**.
2. **Configurações → Armazenamento → Limpar cache**.
3. Desinstale o Beatra do jeito normal do seu sistema.
4. Apague as pastas `app.beatra.desktop` listadas acima.

### Como relato um bug?

Use **Configurações → Solução de problemas → Relatar um problema**: isso abre uma issue no GitHub com seu sistema e a versão do Beatra já preenchidos. Ou abra uma issue no [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Informe seu sistema, a versão do Beatra (que aparece em **Configurações → Sobre**) e o que você fez antes de o problema aparecer.

Problemas de segurança não devem ir para issues públicas. Relate-os de forma privada, como descrito no [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
