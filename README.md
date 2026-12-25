# Quiz Creator

O Quiz Creator serve para preparar quizzes de bar. Com ele escrevem-se ou sorteiam-se as perguntas, organizam-se por tema e por rondas, e exporta-se a apresentação em PowerPoint, pronta a projetar.

Nasceu para as quiz nights da Casa da Madeira, mas serve para qualquer quiz.

**Abrir a aplicação:** <https://edmorais.github.io/QuizCreator/>

Não é preciso instalar nada nem criar conta. Funciona no browser do computador e do telemóvel.

## Os dados ficam no browser

Os quizzes e a base de dados de perguntas ficam gravados **apenas no browser deste dispositivo**. Nada é enviado para um servidor. Isto tem três consequências:

- O que se escreve num computador não aparece noutro computador, nem noutro browser do mesmo computador.
- Limpar os dados de navegação apaga os quizzes e a base de dados.
- Para continuar noutro dispositivo, ou para ter uma cópia de segurança, é preciso exportar os ficheiros e importá-los do outro lado:
  - **Quiz:** menu **Quiz Creator › Exportar JSON**, e depois **Quiz Creator › Importar JSON**.
  - **Base de dados de perguntas** (com o registo das perguntas já usadas): **Base de Dados › Exportar base de dados**, e depois **Importar base de dados**.

Convém exportar o quiz e a base de dados com regularidade, sobretudo antes de uma quiz night.

## Primeiros passos

1. Abrir a aplicação. Na primeira vez aparece uma apresentação rápida, que se pode rever em **Quiz Creator › Sobre…**.
2. Escrever o título, a data e o local do quiz, no topo.
3. Preencher as perguntas: clicar numa célula da grelha para a escrever, ou usar **🎲 Preencher** para sortear perguntas da base de dados.
4. Rever o quiz com o botão **▶ Ver quiz**.
5. Carregar em **Exportar apresentação** e escolher o template do PowerPoint.

## O quiz de origem

Um quiz novo tem esta forma, que se pode mudar no separador **⚙ Configurar**:

| Pergunta | O que é |
|---|---|
| Aproximação | Lida no início. A resposta é um número e só é revelada no fim, para desempatar. |
| 1 | Pergunta local, sobre a Madeira. |
| 2 a 49 | 6 perguntas de cada um dos 8 temas. |
| 50 | Guilhotina: quatro palavras e a palavra que as liga. |

Os 8 temas são: História; Ciências Exatas; Desporto e Jogos; Música, Cinema e TV; Arte e Design; Literatura, Filosofia e Ciências Sociais; Atualidade; e Locais e Geografia.

## Escrever as perguntas

Cada célula da grelha é uma pergunta. Ao clicar, abre-se o editor, onde se escolhe:

- **Tipo:** resposta aberta, escolha múltipla ou correspondência (A-2, B-1…).
- **Pontos** (1 ou 2) e **dificuldade** (fácil, média ou difícil).
- **Notas e fonte:** vão para as notas do apresentador no PowerPoint.
- **Multimédia:** imagem, áudio ou vídeo, a partir de um ficheiro ou de um URL (incluindo YouTube).
- **Imagem por definir:** reserva o espaço da imagem no slide. O PowerPoint leva uma imagem provisória, que depois se troca com o botão direito › **Alterar Imagem**.
- **Etiquetas** (p. ex., «Porto»), usadas pelas regras de verificação.

No editor há ainda **🎲 Pergunta aleatória**, que mostra uma pergunta da base de dados antes de a usar e deixa desfazer a troca. As setas ↑ e ↓ mudam a pergunta de posição dentro do tema.

O quadro no topo mostra o que falta: perguntas vazias, respostas por verificar e regras por cumprir.

## Configurar o quiz

No separador **⚙ Configurar**:

- **Temas:** ligar e desligar temas, criar temas próprios e mudar nomes, cores e ordem (até 12 temas). Um tema desligado guarda as perguntas que tinha.
- **Perguntas especiais:** aproximação, pergunta local, guilhotina e até 4 perguntas extra. Cada uma pode ir para o início ou para o fim, e ser numerada ou lida fora da contagem. A pergunta local pode mudar de nome, para quizzes apresentados noutro sítio.
- **Tamanho e rondas:** perguntas por tema (até 100 perguntas no total), ordem por tema ou misturada, e número de rondas.
- **Repetição de temas:** na ordem misturada, desde «nunca o mesmo tema seguido» até «sem repetir em N seguidas».
- **Verificações:** avisos a mostrar e regras como «pelo menos 1 pergunta de Locais e Geografia com a etiqueta Porto». O **🎲 Preencher** respeita estas regras.
- **Predefinição:** guardar a configuração atual para os quizzes novos.

## Ordem das perguntas

No separador **Ordem do quiz** escolhe-se entre uma ronda por tema ou a ordem misturada. **🔀 Baralhar ordem** sorteia uma ordem nova que respeita a regra de repetição. No computador, as perguntas podem ser arrastadas para outra posição.

## Pré-visualizar

O botão **▶ Ver quiz** mostra o quiz slide a slide, pela ordem da apresentação. No início escolhe-se se a resposta certa aparece depois de cada pergunta ou só no fim, ronda a ronda.

Para avançar e recuar, usar os botões, as setas do teclado ou deslizar o dedo no ecrã. O menu no topo salta para cada ronda, e **⛶** põe a pré-visualização em ecrã inteiro.

## Exportar a apresentação

**Exportar apresentação** abre as opções:

- **PowerPoint (.pptx):** com as respostas depois de cada ronda, todas no fim, ou sem respostas. A resposta, as notas e a fonte ficam nas notas do apresentador.
- **Só respostas (.pptx):** para a correção. Cada pergunta aparece em dois slides, primeiro a pergunta e depois só a resposta, em destaque.
- **Guião (.md):** lista de perguntas e respostas para o apresentador.
- **Slides Marp (.md):** os slides em Markdown, para o [Marp](https://marp.app).

Em **Tamanho da letra no PowerPoint** ajusta-se o tamanho das perguntas e o das respostas e opções, entre 60 % e 140 %. Os textos longos encolhem sempre o necessário para caber no slide.

As imagens ficam o maior possível: ao lado direito da pergunta (sempre, se forem ao alto) ou por baixo, se forem largas. Nos templates com contornos, as fotografias levam o mesmo contorno; os recortes e logótipos não. Nos templates escuros, os logótipos de fundo transparente ficam sobre um cartão branco.

Alguns sites não deixam descarregar as imagens que se indicam por URL. Nesse caso o slide fica com o espaço reservado e a ligação para a original, e a aplicação avisa no fim. Para garantir que a imagem vai no PowerPoint, guardá-la no computador e escolher o ficheiro no editor.

Há 12 templates à escolha:

| Template | Aspeto |
|---|---|
| BoldKit claro | Como a pré-visualização: cartões brancos, contornos grossos e sombras duras |
| BoldKit escuro | O mesmo, em modo escuro |
| Atlântico | Azul-noite e areia, sóbrio e editorial |
| Néon | Letreiro magenta e ciano sobre preto |
| Laurissilva | Verde-floresta com curvas de nível |
| Constelação | Céu violeta com estrelas |
| Vinil | Anos 70, faixas curvas e letra redonda |
| Fado | Preto e carmim, com as cordas da guitarra |
| Madrugada | O céu antes do nascer do sol |
| Vitral | Painel de vitral sobre preto |
| Confetes | Anos 80, rabiscos e sombras duras |
| Aurora | Aurora boreal sobre noite profunda |

O PowerPoint não guarda as letras dentro do ficheiro. Para a apresentação ficar como foi pensada, o computador que projeta deve ter Windows e Microsoft Office, que trazem todas as letras usadas. Noutros computadores, o PowerPoint troca a letra e o aspeto muda.

## Base de dados de perguntas

O botão **Base de Dados** abre a base de dados de perguntas. Aí pode-se:

- Pesquisar por texto, tema e estado (por usar ou já usadas), e usar uma pergunta no quiz.
- **Arquivar quiz atual**, depois da quiz night: as perguntas ficam marcadas como usadas, e a aplicação passa a avisar quando uma pergunta é igual ou parecida com outra já usada.
- **Importar quizzes antigos** (.json), para os registar como já usados.
- **Exportar** e **importar** a base de dados, para cópias de segurança ou para a levar para outro dispositivo.
- **🎯 Jogar quiz aleatório:** um quiz para jogar com perguntas sorteadas da base de dados. Antes de começar escolhem-se os temas, o número de perguntas, a dificuldade e se as respostas aparecem logo ou só no fim. A escolha múltipla corrige-se sozinha; nas outras perguntas marca-se ✓ ou ✗. Jogar aqui não marca as perguntas como usadas.

A base de dados começa com 190 perguntas de exemplo, geradas com inteligência artificial. Estão marcadas como «por verificar» e podem ter erros, por isso convém confirmar as respostas antes de as usar. Atualidade não tem perguntas de exemplo, porque envelhecem depressa.

## Aparência

O menu **Quiz Creator** (o título, no canto) tem o modo claro, escuro ou automático e 14 paletas de cores. A escolha fica guardada no browser.

## No telemóvel e sem ligação

A aplicação adapta-se ao ecrã do telemóvel. No telemóvel, a grelha mostra um tema de cada vez.

Também pode ser instalada como aplicação:

- **Chrome ou Edge** (computador ou Android): menu **Quiz Creator › Instalar a aplicação…**, ou o menu do browser › **Instalar aplicação**. A opção só aparece no menu Quiz Creator quando o browser deixa instalar e a aplicação ainda não está instalada.
- **iPhone ou iPad** (Safari): **Partilhar › Adicionar ao ecrã principal**.

Depois da primeira visita, a aplicação abre sem ligação à internet. Exportar em PowerPoint precisa de ligação na primeira vez, para carregar a biblioteca que cria os ficheiros.

## App para Windows

Também há uma versão para instalar no Windows 10 e 11, que funciona sem browser e sem ligação à internet (incluindo a exportação em PowerPoint).

1. Em [Releases](https://github.com/edmorais/QuizCreator/releases), descarregar o ficheiro `…_x64-setup.exe` da versão mais recente.
2. Abrir o ficheiro e seguir o instalador. Não pede permissões de administrador.
3. Se o Windows mostrar «O Windows protegeu o seu PC», carregar em **Mais informações › Executar mesmo assim**. O aviso aparece porque o instalador não tem assinatura digital.

Na app, exportar abre a janela «Guardar como» do Windows. Os dados da app ficam no computador, separados dos da versão web: para os passar de uma para a outra, exportar e importar o quiz e a base de dados em JSON.

## Problemas comuns

- **O quiz não aparece noutro computador.** Os dados ficam em cada browser. Exportar o JSON no primeiro computador e importá-lo no segundo.
- **A letra do PowerPoint ficou diferente.** O computador que projeta não tem a letra do template. Usar um computador com Windows e Office, ou escolher outro template.
- **Desapareceram os quizzes.** Os dados do browser foram limpos. Importar a última cópia exportada.

## Créditos

Por Eduardo Morais e Claude Opus. Licença MIT.

Para quem quer mexer no código ou acrescentar perguntas à base de exemplo, ver [DEVELOPERS.md](DEVELOPERS.md).
