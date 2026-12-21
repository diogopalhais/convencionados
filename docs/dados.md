# Dados

De onde vêm os dados, como são tratados e o que é publicado. Os números são do snapshot de
2026-12-21; os atuais estão em [convencionados.xyz/qualidade](https://convencionados.xyz/qualidade).

## Fontes

| fonte | uso | frequência |
|---|---|---|
| SDM (SPMS/ACSS) — relatório "Lista nacional de entidades que realizam exames", embutido em iframe na página da ACSS | lista de convenções vigentes, moradas, coordenadas, contactos, valências | mensal (dia 5) |
| ACSS — Tabela MCDT do setor convencionado (xlsx) | código P1 → área, descrição, preço | por circular |
| Transparência SNS — `exames-convencionados-e-area-mcdt` | validação: quem faturou nos últimos meses | mensal |

## Atualizar

`pnpm run ingest:live` faz o pedido real ao SDM (≈25 s, ≈10 MB) e grava também o HTML bruto em
`data/raw/` para diagnóstico. Só atualiza `data/latest.json` se todas as portas de qualidade passarem.
`.github/workflows/ingest.yml` corre este comando no dia 5 de cada mês e abre um PR com o resultado.

`pnpm run ingest:fixture` usa o HTML do SDM guardado em `packages/ingest/fixtures`. Serve para testar
o extrator: **substitui `data/latest.json` por dados de setembro de 2026**. Para voltar aos atuais:
`git restore data`.

`data/latest.json` é versionado (o histórico mensal fica nos commits); `data/snapshot-<data>.json` e
`data/raw/` são ignorados pelo git por duplicarem o conteúdo.

## Enriquecimento

| enriquecimento | fonte | resultado no snapshot |
|---|---|---|
| Faturação ao SNS por entidade × área, últimos 12 meses (último mês, n.º de meses, requisições, atos) | Transparência SNS, export agregado num único pedido | `Convention.activity`; 93% das convenções faturaram nos últimos 3 meses; as convenções antigas sem faturação em 12 meses aparecem como anomalia `no-billing-12m` |
| Nomes de distrito, concelho e freguesia a partir dos códigos DICOFRE | listas auxiliares embutidas no próprio relatório SDM | `Address.municipalityName`, `districtName`, `parishName` a 100% |
| Reclamações e elogios por entidade (período mais recente) | ERS, tabela PDF "Reclamações em números", descoberta na página e lida com `unpdf`; cruzamento por nome canónico, semelhança de tokens com salvaguardas, e dicionário manual `fixtures/ers-name-overrides.json` | `Entity.complaints`; 343 de 813 entidades cruzadas, que representam 77% das requisições ao SNS; `data/ers-suggestions-<período>.json` lista candidatos para curadoria |
| Coordenadas para os locais sem elas | 1) outro local com o mesmo CP7 · 2) GEO API PT com cache em `data/geocode-cache.json` e pausa entre pedidos · 3) centróide do CP4 | `coordsSource` = `geocoded` (exato) ou `approx`; cobertura de 99,9% |

Flags do CLI: `--ers live|off|<tabela.pdf>` (por defeito live, com fallback para a fixture), `--transparencia live|off|<fixture.json>` (por defeito live, com fallback para a fixture)
e `--no-geocode-api` para não tocar na GEO API PT.

Não existe API oficial nem licença publicada para o SDM. Falta pedir à ACSS um
feed oficial ou autorização de reutilização (Lei 26/2016).

## Sinais (tags)

Calculados na ingestão (`packages/ingest/src/signals.ts`) e guardados em `Location.signals`, cada um com
`tone` (positivo, aviso, neutro), `label`, `detail` (o porquê, com números) e `priority`. O cartão mostra
no máximo 3 por prioridade, mais "Exame confirmado" quando a valência refere o que se pesquisou; a ficha
mostra todos com a explicação. Limiares em `THRESHOLDS`; percentis calculados por área entre entidades
(volume no quartil superior, rácio de reclamações vs. mediana e decil superior). Não há pontuação única
nem estrelas, por decisão de produto.

## Privacidade

- **NIF de pessoas singulares** (a começar por 1, 2 ou 3) nunca é publicado: `packages/ingest/src/privacy.ts`
  substitui-o por um pseudónimo estável `P` + 8 hex no fim da ingestão, depois dos cruzamentos por
  NIF. O schema aceita as duas formas (`Nif`), e a ficha omite o NIF quando é pseudónimo.
- **Aviso de não oficialidade** no rodapé e na página `/privacidade`, que lista o que não recolhemos,
  os terceiros que o navegador contacta (OpenFreeMap, GEO API PT, Google Maps ao
  clicar), as fontes e o contacto.
- **Erro de carregamento**: a página inicial e a ficha mostram uma caixa com "Tentar de novo" se o
  snapshot falhar; uma falha não fica em cache (`data.ts`).

## Decisões

- Snapshot estático servido como ficheiro; sem base de dados no caminho do utilizador.
- Pesquisa e ordenação por distância correm no cliente. A relevância multiplica a pontuação textual
  por um fator de atividade (0,35 sem faturação em 12 meses … 1,15 com faturação no último mês e
  volume alto), calculado a partir da Transparência SNS; pesquisas só por área ordenam por esse fator.
- Um local pode ter convenções de entidades diferentes (`Convention.entityNif`).
- Valências em texto livre são classificadas por dicionário de famílias (`packages/ingest/src/valencias.ts`);
  as linhas sem match aparecem no relatório para alimentar o dicionário.

## Validar

1. **Dados**: abrir `/qualidade` na app ou `data/report-<data>.md`. Ver portas, cobertura, valências
   sem família e anomalias (locais sem coordenadas, coordenadas partilhadas).
2. **Pesquisa**: testar termos como aparecem num P1 (`ecografia tiróide`, `TAC`, `análises`,
   `holter`), códigos (`748.0`, `770748`, `40550`) e localidades. Confirmar que o realce da valência
   faz sentido e que os sinónimos não trazem lixo.
3. **UX**: "Perto de mim" ou código postal → ordenação por distância; alternar lista/mapa; ficha do
   prestador com ligar/direções.
