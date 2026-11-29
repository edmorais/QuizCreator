# Quiz Creator: guia para quem desenvolve

Este guia descreve como o projeto está organizado e como se mexe nele. Para saber usar a aplicação, ver o [README](README.md).

O Quiz Creator é uma aplicação web estática, escrita em JavaScript simples, sem compilação e sem dependências para instalar. Não tem servidor nem contas: os quizzes e a base de dados de perguntas ficam no IndexedDB do browser. O Python só é necessário para gerar a base de perguntas e para o servidor local.

## Executar localmente

```bash
python -m http.server 8765
```

Depois, abrir `http://localhost:8765`. Qualquer alojamento estático serve; a versão publicada está no GitHub Pages, em <https://edmorais.github.io/QuizCreator/>.

O service worker só é registado em `https:` ou em `localhost`. Os ficheiros da aplicação vêm primeiro da rede e só depois da cache, por isso as alterações aparecem logo ao recarregar.

## Estrutura do projeto

```text
index.html            Editor do quiz
preview.html          Pré-visualização do quiz
random.html           Quiz aleatório com perguntas da base de dados
style.css             Estilos (tokens BoldKit, modo claro e escuro, 14 paletas)
play.css              Estilos da pré-visualização e do quiz aleatório
manifest.webmanifest  Manifesto da PWA
sw.js                 Service worker (funcionamento sem ligação)
icons/                Ícones da aplicação
js/
  model.js            Modelo do quiz, ordem, numeração, sequência da noite e normalização
  db.js               Armazenamento em IndexedDB
  bank.js             Base de dados de perguntas e pergunta aleatória (editor)
  arrange.js          Preferências, menus, vistas, baralhar, preencher e desfazer
  config.js           Separador «Configurar» e predefinição dos quizzes novos
  templates.js        Templates e geração dos slides (só no editor)
  export.js           Exportações em PowerPoint e Markdown
  app.js              Grelha, editor e arranque
  play.js             Partes comuns da pré-visualização e do quiz aleatório
  preview.js          Pré-visualização
  random.js           Quiz aleatório
  pwa.js              Registo do service worker
banco/
  fontes/             Perguntas em JSON, por tema
  base.js             Base gerada a partir de fontes/ (não editar à mão)
  INSTRUCOES.md       Formato das perguntas e regras de qualidade
tools/build_base.py   Valida as fontes e gera banco/base.js
exemplos/             Quiz de exemplo para importar
```

Os scripts são clássicos (não são módulos) e partilham o âmbito global, pela ordem em que estão em cada página. O `model.js` só tem funções puras e é usado pelas três páginas. O `bank.js`, o `export.js`, o `arrange.js` e o `app.js` ligam-se ao HTML do editor quando carregam, por isso só funcionam no `index.html`.

## Modelo do quiz

Um quiz tem temas, perguntas especiais, configuração e opções de apresentação. A configuração de origem é esta:

| Pergunta | Descrição |
|---|---|
| Aproximação | Lida no início. A resposta é um número e só é revelada no fim, para desempatar. |
| 1 | Pergunta local, sobre a Madeira. |
| 2 a 49 | 6 perguntas de cada um dos 8 temas. |
| 50 | Guilhotina: quatro palavras e a palavra que as liga. |

- Até 12 temas e 100 perguntas no total; até 4 perguntas extra.
- A ordem misturada guarda chaves `"idDoTema:índice"` e respeita a regra de repetição (`config.spread`).
- `readingPlan()`, em `model.js`, dá a sequência da noite: especiais do início, rondas e especiais do fim. O PowerPoint, o guião e a pré-visualização usam todos esta função.
- `normalizeQuiz()` aceita ficheiros de versões anteriores e corrige valores fora dos limites.

## Base de perguntas

A base incluída é uma amostra, gerada por inteligência artificial e marcada como «por verificar»:

| Tema | Perguntas |
|---|---|
| Aproximação, Madeira, Guilhotina | 5 cada |
| História, Ciências Exatas, Desporto e Jogos, Música, Cinema e TV, Arte e Design, Literatura, Filosofia e Ciências Sociais, Locais e Geografia | 25 cada |
| Atualidade | 0 (envelhece depressa) |

Para acrescentar perguntas:

1. Juntar ficheiros JSON a `banco/fontes/`, seguindo o formato de [banco/INSTRUCOES.md](banco/INSTRUCOES.md).
2. Gerar de novo a base:

   ```bash
   python tools/build_base.py
   ```

O script valida as perguntas, remove as repetidas e as quase repetidas e dá a cada uma um identificador estável. Quando a aplicação abre e encontra uma versão nova da base, junta à base de dados do browser as perguntas novas e não toca nas que foram editadas ou usadas.

## Templates de PowerPoint

Os templates estão em `js/templates.js`. Cada um define cores, letras, fundos (desenhados em canvas e guardados em slide masters) e o desenho de cada peça: capa, secção, cabeçalho, opções, palavras da guilhotina, resposta e desempate. As coordenadas são em px num quadro de 1280×720. O tamanho do texto é calculado medindo-o em canvas, por isso a letra tem de existir no browser que exporta.

O PowerPoint não embute as letras no ficheiro. Palatino Linotype, Segoe UI, Bahnschrift, Constantia e Corbel vêm com o Windows; Gill Sans MT, Century Gothic e Cooper Black vêm com o Microsoft Office.

A biblioteca [PptxGenJS](https://github.com/gitbrent/PptxGenJS) 3.12.0 é carregada do jsDelivr só quando é precisa (`loadPptxLib()` em `export.js`): começa a descarregar ao abrir a exportação, para não atrasar o arranque.

## PWA

- `manifest.webmanifest` define o nome, os ícones e atalhos para a pré-visualização e o quiz aleatório.
- `sw.js` guarda os ficheiros da aplicação (rede primeiro, cache sem ligação) e as bibliotecas e letras externas (cache primeiro, atualizada em segundo plano).
- Ao acrescentar ou retirar ficheiros da aplicação, atualizar a lista `APP_FILES` e subir `VERSION` em `sw.js`.

## Licença

MIT. Ver [LICENSE.txt](LICENSE.txt).
