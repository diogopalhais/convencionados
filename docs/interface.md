# Interface

Uma requisição em cima de um mapa: fundo azul-petróleo escuro (`#0a2a33`), folhas mais claras (`#11404d`)
de cantos retos, traços de 2 px e tipografia muito grande onde está a resposta (a distância do local mais perto, o número de
telefone). Cores com função: azul (`#7fd3e6`) é a ação, coral (`#ff8a63`) é o local encontrado,
âmbar (`#f6bd69`) é aviso. No tema claro: fundo `#c5e2e8`, folhas brancas, `#00667f`, `#c2441f` e `#844a00`. Não há verde nem vermelho a classificar locais, por decisão de produto. Tipografia
Atkinson Hyperlegible Next, desenhada pelo Braille Institute para pessoas com baixa visão, alojada
localmente; texto a 17 px, nada abaixo de 14 px fora do mapa.

Estrutura: um painel à esquerda e um só mapa à direita, que não sai do ecrã entre os resultados e a ficha.
As páginas descrevem a cena (`stage.ts`) e o `MapStage`, no `Layout`, mostra-a: por isso o mapa desliza de
um local para outro em vez de recomeçar. Os números do mapa são as posições na lista; os que estão muito
juntos aparecem num círculo "4 locais"; círculos tracejados marcam 1, 2, 5, 10, 25 e 50 km à volta da
pessoa. Até 900 px, o mapa é uma faixa no topo, que não rouba o deslizar da página e abre em ecrã inteiro
com "Ver mapa".

A página inicial tem a pergunta, a pesquisa e as áreas à esquerda e Portugal continental à direita
(`DotMap.tsx`, contornos em `land.ts`): cada ponto cresce com o número de locais, e apontar ou focar uma
área acende os pontos dela. As ilhas não aparecem no desenho, mas contam nos números. É SVG, para a
página inicial não carregar o mapa real.

O tema escuro é o de origem. O botão da barra muda para claro ou para seguir o sistema, e a escolha fica em
`localStorage`. O mapa usa o estilo
`positron` do OpenFreeMap, pintado com as cores do site nos dois temas (`map-style.ts`). Não há resultados
antes de uma intenção explícita (texto, área ou localização). A escrita tem debounce de 320 ms e o estado
da pesquisa vive no URL (`q`, `area`, `cp`, `sort`, `raio`). A localização do GPS nunca vai no URL: fica em
memória, para a lista ser a mesma ao voltar da ficha. Códigos postais resolvem-se primeiro num índice
local construído a partir das moradas do snapshot e só depois na GEO API PT.

Na lista, cada local mostra nome, morada, o exame encontrado, telefone, distância e no máximo uma
nota: um aviso, ou então um ponto a favor nas reclamações. O primeiro diz "O mais perto", nunca "o melhor". Quando
o exame não está escrito na lista desse local, diz também "confirme se faz o exame".

## Logótipo

Três linhas de resultados em blocos; o círculo com a cruz é o local encontrado. Usa as cores do tema
escuro: fundo `--ground` (`#0a2a33`), linhas `--accent` (`#7fd3e6`) e círculo `--found` (`#ff8a63`), o
mesmo coral que marca na interface o local mais perto ou aberto. É igual nos dois temas; no escuro, o
fundo confunde-se com a página e ficam só os blocos. Ficheiros e fontes em `brand/`; `packages/web/public`
tem as cópias que o site usa.

## Human Interface Guidelines

Revisão feita contra o texto das HIG (Accessibility, Layout, Typography, Color, Dark Mode,
Searching, Text fields, Buttons, Feedback, Loading, Lists and tables, Segmented controls, Writing,
Maps). Implementado: escala tipográfica em `rem` com raiz de 17 px e mínimo de 14 px (o texto
escala com a preferência do utilizador, testado a 200%); alvos de toque de 44 px e 10 px entre
controlos em ecrãs de toque (`pointer: coarse`); aparência escura por defeito, uma
exceção às HIG por decisão de produto, com escolha no botão da barra (ciclo escuro → claro → sistema); título do documento por
página; explicação do aviso visível no cartão, sem depender de hover; pesquisas recentes e
sugestões (áreas e exames da tabela MCDT) enquanto se escreve; linguagem para utentes nas linhas
de decisão ("vale em todo o país", "exames pedidos pelo SNS"); indicação visível nos links que
abrem noutra janela; mapas como `section` com etiqueta e a lista como alternativa;
`prefers-contrast: more` com linhas e textos mais escuros. Contrastes verificados com axe nos dois temas.

## Ficha do prestador

Baseada em Nielsen Norman Group (progressive disclosure: "tudo o que o utilizador precisa com
frequência fica à vista"; cartões como ponto de entrada, listas mais scannable do que cartões;
57% do tempo acima da dobra), GOV.UK Design System (summary list para factos-chave, tags poucas,
adjetivas, nunca interativas, cor nunca sozinha) e Apple HIG (clareza, deferência, hierarquia por
tipografia e espaço). Estrutura: nome, morada e distância → o número de telefone em grande, que é a ação
principal → email, direções e SNS 24 → "Sobre este local", com todos os sinais em frases → lista de
exames, com os que correspondem à pesquisa primeiro → antes de ir.
A ligação do cartão leva `q`, e a origem segue no estado da navegação, para a ficha responder à
pergunta concreta do utente. Linguagem para utentes: "fez exames pelo SNS" em vez de "faturou".

## Página de dados (`/qualidade`)

Mesma linguagem visual da ficha: um resumo em texto e folhas brancas em duas colunas. Regras de
visualização: barras de uma só cor para grandezas, âmbar quando pede atenção e sempre com texto,
nunca verde/vermelho; valores sempre em texto (mono, tabular) e nunca só na barra; `title` em cada
barra para tooltip. Nomes técnicos das portas, campos, sinais e anomalias traduzidos para frases
(`GATES`, `COVERAGE`, `SIGNALS`, `ANOMALIES` em `Quality.tsx`). A cobertura agrupa-se por local,
convenção e entidade; as anomalias têm chips com contagem, uma frase de contexto por tipo e
paginação de 25 em 25. As fontes do snapshot (SDM, Transparência, ERS, tabela MCDT, geocodificação)
mostram data, origem e link.
