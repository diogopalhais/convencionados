# Interface

Branco clínico com um só acento azul-petróleo (`#00667f`) e cinzentos com o mesmo tom. Tipografia
Atkinson Hyperlegible Next, desenhada pelo Braille Institute para pessoas com baixa visão, alojada
localmente. Linhas finas em vez de cartões com sombra; só o que flutua (menus, avisos) tem sombra.
Estrutura: pesquisa, resultados e ficha partilham o mesmo esquema de dois painéis (`.shell`), com a
pergunta e a resposta à esquerda e Portugal fixo à direita (mapa de pontos no início, mapa real
depois). Até 900 px há uma só coluna: nos resultados alterna-se lista e mapa, e na ficha as ações
principais ficam numa barra fixa em baixo. Raios: 10 px nos controlos, 16 px nas superfícies, pílula nas tags e filtros. A página inicial tem a
pesquisa e as áreas à esquerda e, à direita, Portugal continental desenhado pelos próprios locais do
snapshot (`DotMap.tsx`): cada ponto cresce com o número de locais, e apontar ou focar uma área acende
os pontos dela. As ilhas não aparecem no desenho, mas contam nos números.
Modo claro por defeito, modo escuro opcional (toggle na barra, persistido em `localStorage`). O mapa
segue o tema (OpenFreeMap `positron` / `dark`). Não há resultados antes de uma intenção explícita
(texto, área ou localização); a página inicial mostra o mapa de pontos e as áreas. A escrita tem debounce de
320 ms e o estado da pesquisa vive no URL (`q`, `area`, `cp`, `sort`, `raio`). A barra de pesquisa
é um controlo composto: campo do exame, campo de localização (código postal ou "usar a minha
localização") e o botão "Pesquisar". Códigos postais resolvem-se primeiro num índice local
construído a partir das moradas do snapshot e só depois na GEO API PT. Tags: positivo azul,
atenção âmbar, neutro cinzento (sem verde nem vermelho, por decisão de produto).

## Human Interface Guidelines

Revisão feita contra o texto das HIG (Accessibility, Layout, Typography, Color, Dark Mode,
Searching, Text fields, Buttons, Feedback, Loading, Lists and tables, Segmented controls, Writing,
Maps). Implementado: escala tipográfica em `rem` com raiz de 17 px e mínimo de 12 px (o texto
escala com a preferência do utilizador, testado a 200%); alvos de toque de 44 px e 10 px entre
controlos em ecrãs de toque (`pointer: coarse`); aparência a seguir o sistema por defeito, com
override claro/escuro no botão da barra (ciclo sistema → claro → escuro); título do documento por
página; explicação do aviso visível no cartão, sem depender de hover; pesquisas recentes e
sugestões (áreas e exames da tabela MCDT) enquanto se escreve; linguagem para utentes nas linhas
de decisão ("vale em todo o país", "exames pedidos pelo SNS"); indicação visível nos links que
abrem noutra janela; mapas como `section` com etiqueta e a lista como alternativa;
`prefers-contrast: more` com hairlines e cinzentos mais escuros. Contrastes verificados: 19 pares
acima de 4,5:1 nos dois modos.

## Ficha do prestador

Baseada em Nielsen Norman Group (progressive disclosure: "tudo o que o utilizador precisa com
frequência fica à vista"; cartões como ponto de entrada, listas mais scannable do que cartões;
57% do tempo acima da dobra), GOV.UK Design System (summary list para factos-chave, tags poucas,
adjetivas, nunca interativas, cor nunca sozinha) e Apple HIG (clareza, deferência, hierarquia por
tipografia e espaço). Estrutura: título e morada → cartão "Marcação e contactos" (telefone, morada, email, SNS 24), que
é o único sítio com ações → quatro destaques → lista de exames, com os que correspondem à pesquisa
primeiro → "Mais sobre este local" com todos os sinais → antes de ir; o mapa fica no painel direito.
A ligação do cartão leva `q`, e a origem segue no estado da navegação, para a ficha responder à
pergunta concreta do utente. Linguagem para utentes: "fez exames pelo SNS" em vez de "faturou".

## Página de dados (`/qualidade`)

Mesma linguagem visual da ficha: 4 tiles de destaque (locais, verificações a passar, no mapa,
ativas no último ano) e painéis em duas colunas. Regras de visualização: barras finas de uma só
cor (o azul de destaque) para grandezas; estado (passou/atenção) apenas com ponto + texto, azul/âmbar,
nunca verde/vermelho; valores sempre em texto (mono, tabular) e nunca só na barra; `title` em cada
barra para tooltip. Nomes técnicos das portas, campos, sinais e anomalias traduzidos para frases
(`GATES`, `COVERAGE`, `SIGNALS`, `ANOMALIES` em `Quality.tsx`). A cobertura agrupa-se por local,
convenção e entidade; as anomalias têm chips com contagem, uma frase de contexto por tipo e
paginação de 25 em 25. As fontes do snapshot (SDM, Transparência, ERS, tabela MCDT, geocodificação)
mostram data, origem e link.
