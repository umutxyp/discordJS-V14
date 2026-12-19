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

Baixe o arquivo do seu sistema na [página de Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| Sistema | Arquivo |
|---|---|
| Windows | Instalador `.exe` (ou `.msi`, se preferir) |
| macOS, Apple silicon (M1 em diante) | `.dmg` com `aarch64` no nome |
| macOS, Intel | `.dmg` com `x64` no nome |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) ou `.rpm` (Fedora) |

**macOS.** As versões podem ainda não ter sido notarizadas pela Apple. Se o macOS disser que não é possível abrir o app, clique com o botão direito (ou Control + clique) no Beatra, na pasta Aplicativos, escolha **Abrir** e confirme. Outra opção é ir em **Ajustes do Sistema → Privacidade e Segurança** e clicar em **Abrir Mesmo Assim**. Isso só precisa ser feito uma vez.

**Windows.** Se o SmartScreen mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo**.

**AppImage no Linux.** Torne o arquivo executável antes de rodá-lo:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlists**, **Músicas curtidas** e **Tocadas recentemente** ficam na sua **Biblioteca**. As playlists são criadas no beatra.app ou no Discord.
- **Fila**: use **Tocar a seguir** ou **Adicionar à fila** em qualquer música. **Aleatório** e **Repetir** ficam na barra do player.
- **Rádio**: quando a fila acaba, o rádio continua com recomendações. Você também pode começar a partir de uma música com **Iniciar rádio**. Ele dá preferência a músicas cujo andamento e tom combinam bem com a anterior.
- **Letra**: aparece nas músicas que têm letra, sincronizada com o tempo quando disponível.
- **Tocando agora**: abra a visualização em tela cheia pela barra do player.
- **Miniplayer**: uma janela pequena para quando você quer a música fora do caminho. Ative **Manter o miniplayer sempre visível** em **Configurações → Geral** para que ele fique acima das outras janelas.
- As **teclas de mídia** do teclado funcionam, assim como os controles de reprodução do sistema (por exemplo, a Central de Controle no macOS ou o painel de mídia no Windows).
- **Ícone na bandeja / barra de menus**: com **Continuar tocando ao fechar a janela** ativado, fechar a janela não interrompe a música, e o Beatra fica na bandeja do sistema ou na barra de menus. Pelo ícone, use **Mostrar o Beatra** ou **Sair do Beatra**.
- **Notificações**: ative **Mostrar uma notificação quando a música mudar** se quiser um aviso a cada nova música.
- **Abrir o Beatra ao iniciar a sessão** abre o app junto com o computador.

![Uma playlist no Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Som

Tudo isto fica em **Configurações → Áudio**.

- **Normalizar volume** toca todas as músicas com um volume parecido, para você não precisar mexer no volume entre uma faixa e outra.
- **Crossfade** mistura o fim de uma música com o começo da próxima, de 0 a 12 segundos. No 0 aparece **Desativado (sem pausas)**: as músicas se seguem sem intervalo e sem sobreposição.
- O **Equalizador** tem 10 bandas. Escolha uma **Predefinição** (**Plano**, **Reforço de graves**, **Reforço de agudos**, **Vocal**, **Eletrônica**, **Acústica**) ou ajuste as bandas você mesmo, o que muda a predefinição para **Personalizado**. Quando você aumenta bandas, o Beatra reduz o nível geral automaticamente para que o som não distorça.

**Andamento (BPM) e tom.** Enquanto uma música toca, o Beatra mede o andamento e o tom musical no seu computador. Ele analisa cerca de 30 segundos de áudio, a partir dos primeiros 20 segundos. O resultado aparece na tela Tocando agora (por exemplo, "120 BPM · A menor"). Só esses números são enviados ao Beatra, nunca o áudio, e eles ajudam o rádio e as recomendações a escolher músicas que combinam entre si.

## Cache offline

As músicas que você ouve ficam guardadas no computador, para começar na hora e tocar offline. Em **Configurações → Armazenamento → Cache offline** você escolhe quanto espaço isso pode ocupar: 1, 2, 5 ou 10 GB. Quando o limite é atingido, as músicas ouvidas há mais tempo são removidas primeiro.

A mesma seção mostra quanto espaço está sendo usado e quantas músicas estão guardadas. **Limpar cache** remove todas as músicas guardadas de uma vez. Nada mais é afetado; as músicas são baixadas de novo na próxima vez que você tocá-las.

## Atualizações

**Atualizar automaticamente** vem ativado. As versões novas são baixadas em segundo plano, conferidas com a assinatura do projeto antes da instalação e passam a valer na próxima vez que o Beatra abrir. Quando uma atualização está pronta, você pode clicar em **Reiniciar** para usá-la agora, ou em **Depois**.

- Para desativar, vá em **Configurações → Atualizações** e desligue **Atualizar automaticamente**.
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
- Uma vez por minuto: um ID de instalação anônimo (um valor aleatório, sem ligação com a sua conta), a versão do app e a família do sistema operacional (Windows, macOS ou Linux). Isso serve só para contar instalações e quantos apps estão online.
- Verificações de atualização no GitHub.
- Verificações de avisos, que incluem a versão do app, o sistema operacional e o idioma, para mostrar o aviso certo.

Não há anúncios nem ferramentas de análise de terceiros. Leia a [Política de Privacidade](https://beatra.app/privacy) completa e os [Termos de Uso](https://beatra.app/terms).

## Premium

O Premium é comprado no site, não no app. **Configurações → Conta → Assinar Premium** abre o beatra.app. O seu plano aparece em **Configurações → Conta**, ao lado do seu nome.

## Solução de problemas e perguntas frequentes

### Uma música não toca ou para no meio

Tente outra música e confira sua conexão. As músicas vêm de uma fonte de terceiros, então uma música específica pode ficar indisponível. Se isso continuar acontecendo com a mesma música, avise a gente (veja abaixo).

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

Abra uma issue no [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Informe seu sistema, a versão do Beatra (que aparece em **Configurações → Sobre**) e o que você fez antes de o problema aparecer.

Problemas de segurança não devem ir para issues públicas. Relate-os de forma privada, como descrito no [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
